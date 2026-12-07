import { internalMutation } from "./_generated/server";
import { env } from "./_generated/server";
import type { Id } from "./_generated/dataModel";
import type { MutationCtx } from "./_generated/server";
import { appTimeZone } from "./lib/clock";
import { addDays, todayInZone } from "./lib/dates";
import { notificationSummary, reminderSummary } from "./lib/notify";
import type { Category, Condition } from "./lib/validators";

function assertSeedEnabled() {
  if (env.SEED_ENABLED !== "true") {
    throw new Error("Set SEED_ENABLED=true on the Convex deployment before seeding.");
  }
}

export const reset = internalMutation({
  args: {},
  handler: async (ctx) => {
    assertSeedEnabled();
    const users = await ctx.db.query("users").collect();
    const seedUsers = users.filter((user) => user.clerkId.startsWith("seed:"));
    const seedUserIds = new Set(seedUsers.map((user) => user._id));
    const tools = await ctx.db.query("tools").collect();
    const seedTools = tools.filter((tool) => tool.demo || seedUserIds.has(tool.ownerId));
    const seedToolIds = new Set(seedTools.map((tool) => tool._id));
    const loans = await ctx.db.query("loans").collect();
    const seedLoans = loans.filter(
      (loan) =>
        seedToolIds.has(loan.toolId) ||
        seedUserIds.has(loan.borrowerId) ||
        seedUserIds.has(loan.lenderId),
    );
    for (const loan of seedLoans) {
      const events = await ctx.db
        .query("automationEvents")
        .withIndex("by_loan", (q) => q.eq("loanId", loan._id))
        .collect();
      for (const event of events) await ctx.db.delete(event._id);
      const reminders = await ctx.db
        .query("reminders")
        .withIndex("by_loan", (q) => q.eq("loanId", loan._id))
        .collect();
      for (const reminder of reminders) await ctx.db.delete(reminder._id);
      await ctx.db.delete(loan._id);
    }
    for (const tool of seedTools) await ctx.db.delete(tool._id);
    for (const user of seedUsers) await ctx.db.delete(user._id);
    return { removedUsers: seedUsers.length, removedTools: seedTools.length, removedLoans: seedLoans.length };
  },
});

export const demo = internalMutation({
  args: {},
  handler: async (ctx) => {
    assertSeedEnabled();
    const existing = await ctx.db
      .query("users")
      .withIndex("by_clerkId", (q) => q.eq("clerkId", "seed:maya"))
      .unique();
    if (existing) return { alreadySeeded: true as const };

    const today = todayInZone(appTimeZone());
    const now = Date.now();
    const maya = await insertUser(ctx, "seed:maya", "Maya Chen", "maya.chen@example.com", true, now);
    const sam = await insertUser(ctx, "seed:sam", "Sam Ortiz", "sam.ortiz@example.com", false, now);
    const priya = await insertUser(ctx, "seed:priya", "Priya Shah", "priya.shah@example.com", true, now);

    const drill = await insertTool(ctx, maya, "Cordless drill", "power_tools", "excellent", "18V drill with two batteries. Chuck key is in the case.", now);
    const trimmer = await insertTool(ctx, maya, "Hedge trimmer", "garden", "good", "Corded trimmer, 18 inch blade. Bring an outdoor extension cord.", now);
    await insertTool(ctx, maya, "Dutch oven", "kitchen", "excellent", "6 quart enamel pot. Fine for stews, not for the dishwasher.", now);
    await insertTool(ctx, maya, "Circular saw", "power_tools", "worn", "Works. The shoe has paint on it. Blade is sharp.", now);
    const stove = await insertTool(ctx, priya, "Camp stove", "camping", "good", "Two-burner propane stove. Fuel canister not included.", now);
    const shears = await insertTool(ctx, priya, "Pruning shears", "garden", "fair", "Bypass shears. Spring is a little soft.", now);
    await insertTool(ctx, priya, "Two-person tent", "camping", "excellent", "Freestanding tent. Footprint is in the stuff sack.", now);
    await insertTool(ctx, sam, "Stand mixer", "kitchen", "good", "Tilt-head mixer with the paddle and whisk.", now);

    const overdueEnd = addDays(today, -6);
    const overdueId = await ctx.db.insert("loans", {
      toolId: trimmer,
      borrowerId: sam,
      lenderId: maya,
      startDate: addDays(today, -12),
      endDate: overdueEnd,
      status: "approved",
      createdAt: now - 12 * 86_400_000,
      updatedAt: now - 6 * 86_400_000,
    });
    const reminderDate = addDays(today, -2);
    const reminderKey = `overdue:${overdueId}:${reminderDate}`;
    const reminderText = reminderSummary({
      borrowerName: "Sam Ortiz",
      toolName: "Hedge trimmer",
      dueDate: overdueEnd,
    });
    await ctx.db.insert("reminders", {
      loanId: overdueId,
      idempotencyKey: reminderKey,
      reminderDate,
      channel: "mock",
      summary: reminderText,
      createdAt: now - 2 * 86_400_000,
    });
    await ctx.db.insert("automationEvents", {
      loanId: overdueId,
      idempotencyKey: `event:${reminderKey}`,
      kind: "reminder",
      summary: reminderText,
      createdAt: now - 2 * 86_400_000,
    });

    await ctx.db.insert("loans", {
      toolId: stove,
      borrowerId: sam,
      lenderId: priya,
      startDate: addDays(today, -1),
      endDate: addDays(today, 3),
      status: "approved",
      createdAt: now - 86_400_000,
      updatedAt: now - 86_400_000,
    });
    await ctx.db.insert("loans", {
      toolId: shears,
      borrowerId: maya,
      lenderId: priya,
      startDate: addDays(today, 7),
      endDate: addDays(today, 9),
      status: "approved",
      createdAt: now - 3_600_000,
      updatedAt: now - 3_600_000,
    });

    const pendingAt = now - 1_800_000;
    const pendingId = await ctx.db.insert("loans", {
      toolId: drill,
      borrowerId: sam,
      lenderId: maya,
      startDate: addDays(today, 10),
      endDate: addDays(today, 12),
      status: "pending",
      createdAt: pendingAt,
      updatedAt: pendingAt,
    });
    await ctx.db.insert("automationEvents", {
      loanId: pendingId,
      idempotencyKey: `notify:loan:${pendingId}:pending:lender:${pendingAt}`,
      kind: "notification",
      summary: notificationSummary({
        status: "pending",
        recipientName: "Maya Chen",
        counterpartyName: "Sam Ortiz",
        toolName: "Cordless drill",
        startDate: addDays(today, 10),
        endDate: addDays(today, 12),
      }),
      createdAt: pendingAt,
    });

    return { alreadySeeded: false as const, today, timeZone: appTimeZone() };
  },
});

async function insertUser(
  ctx: MutationCtx,
  clerkId: string,
  name: string,
  email: string,
  trustedLender: boolean,
  createdAt: number,
): Promise<Id<"users">> {
  return await ctx.db.insert("users", { clerkId, name, email, role: "user", trustedLender, createdAt });
}

async function insertTool(
  ctx: MutationCtx,
  ownerId: Id<"users">,
  name: string,
  category: Category,
  condition: Condition,
  description: string,
  now: number,
): Promise<Id<"tools">> {
  return await ctx.db.insert("tools", {
    ownerId,
    name,
    category,
    condition,
    description,
    listed: true,
    demo: true,
    createdAt: now,
    updatedAt: now,
  });
}
