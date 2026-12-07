import { v } from "convex/values";
import { internalQuery, mutation, query } from "./_generated/server";
import { requireUser } from "./lib/auth";
import { appToday } from "./lib/clock";
import { assertDateRange, rangesOverlap } from "./lib/dates";
import { toLoanView } from "./lib/loanView";
import { recipientsFor } from "./lib/notify";
import { queueLoanNotifications } from "./lib/schedule";
import { notifyRoleValidator } from "./lib/validators";

export const request = mutation({
  args: {
    toolId: v.id("tools"),
    startDate: v.string(),
    endDate: v.string(),
  },
  handler: async (ctx, args) => {
    const { user } = await requireUser(ctx);
    const tool = await ctx.db.get(args.toolId);
    if (!tool || !tool.listed) throw new Error("This tool is not available.");
    if (tool.ownerId === user._id) throw new Error("You can't borrow your own tool.");
    const today = appToday();
    assertDateRange(args.startDate, args.endDate, today);
    const loans = await ctx.db
      .query("loans")
      .withIndex("by_tool", (q) => q.eq("toolId", tool._id))
      .collect();
    if (loans.some((loan) => loan.status === "approved" && loan.endDate < today)) {
      throw new Error("This tool is overdue. Ask the lender to mark it returned before requesting it.");
    }
    if (
      loans.some(
        (loan) =>
          loan.status === "approved" &&
          rangesOverlap(loan.startDate, loan.endDate, args.startDate, args.endDate),
      )
    ) {
      throw new Error("Those dates overlap a loan that's already approved.");
    }
    if (loans.some((loan) => loan.status === "pending" && loan.borrowerId === user._id)) {
      throw new Error("You already have a pending request for this tool.");
    }
    const now = Date.now();
    const loanId = await ctx.db.insert("loans", {
      toolId: tool._id,
      borrowerId: user._id,
      lenderId: tool.ownerId,
      startDate: args.startDate,
      endDate: args.endDate,
      status: "pending",
      createdAt: now,
      updatedAt: now,
    });
    await queueLoanNotifications(ctx, {
      loanId,
      status: "pending",
      previousStatus: null,
      updatedAt: now,
      roles: recipientsFor("pending"),
    });
    return loanId;
  },
});

export const decide = mutation({
  args: {
    loanId: v.id("loans"),
    decision: v.union(v.literal("approved"), v.literal("declined")),
  },
  handler: async (ctx, args) => {
    const { user } = await requireUser(ctx);
    const loan = await ctx.db.get(args.loanId);
    if (!loan) throw new Error("Request not found.");
    if (loan.lenderId !== user._id) throw new Error("Only the lender can decide this request.");
    if (loan.status !== "pending") throw new Error("This request has already been decided.");
    if (args.decision === "approved") {
      const today = appToday();
      const loans = await ctx.db
        .query("loans")
        .withIndex("by_tool", (q) => q.eq("toolId", loan.toolId))
        .collect();
      if (loans.some((other) => other.status === "approved" && other.endDate < today)) {
        throw new Error("Mark the overdue loan returned before approving another request.");
      }
      if (
        loans.some(
          (other) =>
            other.status === "approved" &&
            rangesOverlap(other.startDate, other.endDate, loan.startDate, loan.endDate),
        )
      ) {
        throw new Error("Those dates overlap a loan that's already approved.");
      }
    }
    const now = Date.now();
    await ctx.db.patch(loan._id, { status: args.decision, updatedAt: now });
    await queueLoanNotifications(ctx, {
      loanId: loan._id,
      status: args.decision,
      previousStatus: "pending",
      updatedAt: now,
      roles: recipientsFor(args.decision),
    });
    return loan._id;
  },
});

export const cancel = mutation({
  args: { loanId: v.id("loans") },
  handler: async (ctx, args) => {
    const { user } = await requireUser(ctx);
    const loan = await ctx.db.get(args.loanId);
    if (!loan) throw new Error("Request not found.");
    if (loan.borrowerId !== user._id) throw new Error("Only the borrower can cancel this request.");
    if (loan.status !== "pending") throw new Error("Only a pending request can be cancelled.");
    const now = Date.now();
    await ctx.db.patch(loan._id, { status: "cancelled", updatedAt: now });
    await queueLoanNotifications(ctx, {
      loanId: loan._id,
      status: "cancelled",
      previousStatus: "pending",
      updatedAt: now,
      roles: recipientsFor("cancelled"),
    });
    return loan._id;
  },
});

export const markReturned = mutation({
  args: { loanId: v.id("loans") },
  handler: async (ctx, args) => {
    const { user } = await requireUser(ctx);
    const loan = await ctx.db.get(args.loanId);
    if (!loan) throw new Error("Loan not found.");
    if (loan.borrowerId !== user._id && loan.lenderId !== user._id) {
      throw new Error("Only the borrower or lender can mark this loan returned.");
    }
    if (loan.status !== "approved") throw new Error("Only an approved loan can be marked returned.");
    const now = Date.now();
    await ctx.db.patch(loan._id, { status: "returned", updatedAt: now });
    await queueLoanNotifications(ctx, {
      loanId: loan._id,
      status: "returned",
      previousStatus: "approved",
      updatedAt: now,
      roles: recipientsFor("returned"),
    });
    return loan._id;
  },
});

export const mine = query({
  args: {},
  handler: async (ctx) => {
    const { user } = await requireUser(ctx);
    const today = appToday();
    const loans = await ctx.db
      .query("loans")
      .withIndex("by_borrower", (q) => q.eq("borrowerId", user._id))
      .collect();
    loans.sort((a, b) => b.updatedAt - a.updatedAt);
    return await Promise.all(loans.slice(0, 100).map((loan) => toLoanView(ctx, loan, user, today)));
  },
});

export const incoming = query({
  args: {},
  handler: async (ctx) => {
    const { user } = await requireUser(ctx);
    const today = appToday();
    const loans = await ctx.db
      .query("loans")
      .withIndex("by_lender", (q) => q.eq("lenderId", user._id))
      .collect();
    loans.sort((a, b) => b.updatedAt - a.updatedAt);
    return await Promise.all(loans.slice(0, 100).map((loan) => toLoanView(ctx, loan, user, today)));
  },
});

export const dispatchContext = internalQuery({
  args: { loanId: v.id("loans"), notifyRole: notifyRoleValidator },
  handler: async (ctx, args) => {
    const loan = await ctx.db.get(args.loanId);
    if (!loan) return null;
    const tool = await ctx.db.get(loan.toolId);
    const borrower = await ctx.db.get(loan.borrowerId);
    const lender = await ctx.db.get(loan.lenderId);
    if (!tool || !borrower || !lender) return null;
    const recipient = args.notifyRole === "lender" ? lender : borrower;
    const counterparty = args.notifyRole === "lender" ? borrower : lender;
    return {
      toolName: tool.name,
      toolCategory: tool.category,
      startDate: loan.startDate,
      endDate: loan.endDate,
      notifyEmail: recipient.email,
      notifyName: recipient.name,
      counterpartyName: counterparty.name,
    };
  },
});
