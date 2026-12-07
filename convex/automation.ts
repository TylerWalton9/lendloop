import { v } from "convex/values";
import { internalMutation, internalQuery } from "./_generated/server";
import { appTimeZone, appToday } from "./lib/clock";
import { daysBetween, isIsoDate } from "./lib/dates";
import { notificationSummary, parseEventId, reminderSummary } from "./lib/notify";

const channelValidator = v.union(v.literal("mock"), v.literal("email"));

export const recordSystemEvent = internalMutation({
  args: {
    loanId: v.id("loans"),
    idempotencyKey: v.string(),
    kind: v.string(),
    summary: v.string(),
  },
  handler: async (ctx, args) => {
    const existing = await ctx.db
      .query("automationEvents")
      .withIndex("by_key", (q) => q.eq("idempotencyKey", args.idempotencyKey))
      .unique();
    if (existing) return { duplicate: true as const };
    await ctx.db.insert("automationEvents", {
      loanId: args.loanId,
      idempotencyKey: args.idempotencyKey,
      kind: args.kind,
      summary: args.summary.slice(0, 300),
      createdAt: Date.now(),
    });
    return { duplicate: false as const };
  },
});

export const overdueLoans = internalQuery({
  args: { asOf: v.string() },
  handler: async (ctx, args) => {
    if (!isIsoDate(args.asOf)) return { ok: false as const, error: "asOf must be a YYYY-MM-DD date." };
    const today = appToday();
    const [earlier, later] = args.asOf < today ? [args.asOf, today] : [today, args.asOf];
    if (Math.abs(daysBetween(earlier, later)) > 1) {
      return { ok: false as const, error: "asOf is outside the allowed window." };
    }
    const approved = await ctx.db
      .query("loans")
      .withIndex("by_status", (q) => q.eq("status", "approved"))
      .take(500);
    const overdue = [];
    for (const loan of approved) {
      if (loan.endDate >= args.asOf) continue;
      const tool = await ctx.db.get(loan.toolId);
      const borrower = await ctx.db.get(loan.borrowerId);
      if (!tool || !borrower) continue;
      overdue.push({
        loanId: loan._id,
        toolName: tool.name,
        dueDate: loan.endDate,
        daysOverdue: daysBetween(loan.endDate, args.asOf),
        borrowerName: borrower.name,
        borrowerEmail: borrower.email,
      });
    }
    overdue.sort((a, b) => a.dueDate.localeCompare(b.dueDate) || a.loanId.localeCompare(b.loanId));
    return {
      ok: true as const,
      asOf: args.asOf,
      timeZone: appTimeZone(),
      loans: overdue.slice(0, 100),
    };
  },
});

export const recordNotification = internalMutation({
  args: {
    idempotencyKey: v.string(),
    loanId: v.string(),
    eventId: v.string(),
    channel: channelValidator,
  },
  handler: async (ctx, args) => {
    const expectedKey = `notify:${args.eventId}`;
    if (args.idempotencyKey !== expectedKey) {
      return { ok: false as const, error: "idempotencyKey does not match the event." };
    }
    const parsed = parseEventId(args.eventId);
    const loanId = ctx.db.normalizeId("loans", args.loanId);
    if (!parsed || !loanId || parsed.loanId !== loanId) {
      return { ok: false as const, error: "eventId does not match this loan." };
    }
    const existing = await ctx.db
      .query("automationEvents")
      .withIndex("by_key", (q) => q.eq("idempotencyKey", args.idempotencyKey))
      .unique();
    if (existing) return { ok: true as const, duplicate: true as const };
    const loan = await ctx.db.get(loanId);
    if (!loan) return { ok: false as const, error: "Unknown loan." };
    const tool = await ctx.db.get(loan.toolId);
    const borrower = await ctx.db.get(loan.borrowerId);
    const lender = await ctx.db.get(loan.lenderId);
    if (!tool || !borrower || !lender) return { ok: false as const, error: "Loan is missing its people or tool." };
    const recipient = parsed.role === "lender" ? lender : borrower;
    const counterparty = parsed.role === "lender" ? borrower : lender;
    const summary = notificationSummary({
      status: parsed.status,
      recipientName: recipient.name,
      counterpartyName: counterparty.name,
      toolName: tool.name,
      startDate: loan.startDate,
      endDate: loan.endDate,
    });
    await ctx.db.insert("automationEvents", {
      loanId,
      idempotencyKey: args.idempotencyKey,
      kind: "notification",
      summary,
      createdAt: Date.now(),
    });
    return { ok: true as const, duplicate: false as const, channel: args.channel };
  },
});

export const recordReminder = internalMutation({
  args: {
    idempotencyKey: v.string(),
    loanId: v.string(),
    reminderDate: v.string(),
    channel: channelValidator,
  },
  handler: async (ctx, args) => {
    const loanId = ctx.db.normalizeId("loans", args.loanId);
    if (!loanId || !isIsoDate(args.reminderDate)) {
      return { ok: false as const, error: "loanId or reminderDate is invalid." };
    }
    const expectedKey = `overdue:${loanId}:${args.reminderDate}`;
    if (args.idempotencyKey !== expectedKey) {
      return { ok: false as const, error: "idempotencyKey does not match the loan and date." };
    }
    const existing = await ctx.db
      .query("reminders")
      .withIndex("by_key", (q) => q.eq("idempotencyKey", args.idempotencyKey))
      .unique();
    if (existing) return { ok: true as const, duplicate: true as const };
    const loan = await ctx.db.get(loanId);
    if (!loan || loan.status !== "approved" || loan.endDate >= args.reminderDate) {
      return { ok: true as const, skipped: true as const, duplicate: false as const };
    }
    const tool = await ctx.db.get(loan.toolId);
    const borrower = await ctx.db.get(loan.borrowerId);
    if (!tool || !borrower) return { ok: false as const, error: "Loan is missing its borrower or tool." };
    const summary = reminderSummary({
      borrowerName: borrower.name,
      toolName: tool.name,
      dueDate: loan.endDate,
    });
    const now = Date.now();
    await ctx.db.insert("reminders", {
      loanId,
      idempotencyKey: args.idempotencyKey,
      reminderDate: args.reminderDate,
      channel: args.channel,
      summary,
      createdAt: now,
    });
    const eventKey = `event:${args.idempotencyKey}`;
    const existingEvent = await ctx.db
      .query("automationEvents")
      .withIndex("by_key", (q) => q.eq("idempotencyKey", eventKey))
      .unique();
    if (!existingEvent) {
      await ctx.db.insert("automationEvents", {
        loanId,
        idempotencyKey: eventKey,
        kind: "reminder",
        summary,
        createdAt: now,
      });
    }
    return { ok: true as const, duplicate: false as const, skipped: false as const };
  },
});

export const recordWorkflowError = internalMutation({
  args: {
    idempotencyKey: v.string(),
    workflowName: v.string(),
    nodeName: v.string(),
    message: v.string(),
  },
  handler: async (ctx, args) => {
    const idempotencyKey = args.idempotencyKey.trim().slice(0, 200);
    if (!idempotencyKey) return { ok: false as const, error: "idempotencyKey is required." };
    const existing = await ctx.db
      .query("workflowErrors")
      .withIndex("by_key", (q) => q.eq("idempotencyKey", idempotencyKey))
      .unique();
    if (existing) return { ok: true as const, duplicate: true as const };
    await ctx.db.insert("workflowErrors", {
      idempotencyKey,
      workflowName: args.workflowName.replace(/[\u0000-\u001F]/g, "").slice(0, 120) || "unknown",
      nodeName: args.nodeName.replace(/[\u0000-\u001F]/g, "").slice(0, 120) || "unknown",
      message: args.message.replace(/[\u0000-\u001F]/g, " ").trim().slice(0, 500) || "Unknown workflow error",
      createdAt: Date.now(),
    });
    return { ok: true as const, duplicate: false as const };
  },
});
