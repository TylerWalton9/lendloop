import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";
import { categoryValidator, conditionValidator, loanStatusValidator } from "./lib/validators";

export default defineSchema({
  users: defineTable({
    clerkId: v.string(),
    email: v.string(),
    name: v.string(),
    role: v.union(v.literal("admin"), v.literal("user")),
    trustedLender: v.boolean(),
    createdAt: v.number(),
  }).index("by_clerkId", ["clerkId"]),

  tools: defineTable({
    ownerId: v.id("users"),
    name: v.string(),
    category: categoryValidator,
    condition: conditionValidator,
    description: v.string(),
    listed: v.boolean(),
    demo: v.boolean(),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index("by_owner", ["ownerId"])
    .index("by_listed", ["listed"]),

  loans: defineTable({
    toolId: v.id("tools"),
    borrowerId: v.id("users"),
    lenderId: v.id("users"),
    startDate: v.string(),
    endDate: v.string(),
    status: loanStatusValidator,
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index("by_borrower", ["borrowerId"])
    .index("by_lender", ["lenderId"])
    .index("by_tool", ["toolId"])
    .index("by_status", ["status"]),

  reminders: defineTable({
    loanId: v.id("loans"),
    idempotencyKey: v.string(),
    reminderDate: v.string(),
    channel: v.union(v.literal("mock"), v.literal("email")),
    summary: v.string(),
    createdAt: v.number(),
  })
    .index("by_key", ["idempotencyKey"])
    .index("by_loan", ["loanId"]),

  automationEvents: defineTable({
    loanId: v.id("loans"),
    idempotencyKey: v.string(),
    kind: v.string(),
    summary: v.string(),
    createdAt: v.number(),
  })
    .index("by_key", ["idempotencyKey"])
    .index("by_loan", ["loanId"]),

  workflowErrors: defineTable({
    idempotencyKey: v.string(),
    workflowName: v.string(),
    nodeName: v.string(),
    message: v.string(),
    createdAt: v.number(),
  }).index("by_key", ["idempotencyKey"]),
});
