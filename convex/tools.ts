import { v } from "convex/values";
import { mutation, query } from "./_generated/server";
import { availabilityFor } from "./lib/availability";
import { requireUser } from "./lib/auth";
import { appToday } from "./lib/clock";
import { queueLoanNotifications } from "./lib/schedule";
import {
  categoryValidator,
  cleanDescription,
  cleanName,
  conditionValidator,
} from "./lib/validators";

export const listPublic = query({
  args: {},
  handler: async (ctx) => {
    const today = appToday();
    const tools = await ctx.db
      .query("tools")
      .withIndex("by_listed", (q) => q.eq("listed", true))
      .take(200);
    const available = [];
    for (const tool of tools) {
      const loans = await ctx.db
        .query("loans")
        .withIndex("by_tool", (q) => q.eq("toolId", tool._id))
        .collect();
      if (availabilityFor(loans, today) !== "available") continue;
      available.push({ name: tool.name, category: tool.category });
    }
    available.sort((a, b) => a.name.localeCompare(b.name) || a.category.localeCompare(b.category));
    return available;
  },
});

export const listBoard = query({
  args: { category: v.optional(categoryValidator) },
  handler: async (ctx, args) => {
    const { user } = await requireUser(ctx);
    const today = appToday();
    const tools = await ctx.db
      .query("tools")
      .withIndex("by_listed", (q) => q.eq("listed", true))
      .take(200);
    const cards = [];
    for (const tool of tools) {
      if (args.category && tool.category !== args.category) continue;
      const owner = await ctx.db.get(tool.ownerId);
      const loans = await ctx.db
        .query("loans")
        .withIndex("by_tool", (q) => q.eq("toolId", tool._id))
        .collect();
      cards.push({
        id: tool._id,
        name: tool.name,
        category: tool.category,
        condition: tool.condition,
        description: tool.description,
        demo: tool.demo,
        availability: availabilityFor(loans, today),
        ownerName: owner?.name ?? "Neighbor",
        ownerTrusted: owner?.trustedLender ?? false,
        isMine: tool.ownerId === user._id,
      });
    }
    cards.sort((a, b) => a.name.localeCompare(b.name));
    return cards;
  },
});

export const mine = query({
  args: {},
  handler: async (ctx) => {
    const { user } = await requireUser(ctx);
    const today = appToday();
    const tools = await ctx.db
      .query("tools")
      .withIndex("by_owner", (q) => q.eq("ownerId", user._id))
      .collect();
    const listings = [];
    for (const tool of tools) {
      if (!tool.listed) continue;
      const loans = await ctx.db
        .query("loans")
        .withIndex("by_tool", (q) => q.eq("toolId", tool._id))
        .collect();
      listings.push({
        id: tool._id,
        name: tool.name,
        category: tool.category,
        condition: tool.condition,
        description: tool.description,
        demo: tool.demo,
        availability: availabilityFor(loans, today),
        updatedAt: tool.updatedAt,
      });
    }
    listings.sort((a, b) => b.updatedAt - a.updatedAt);
    return listings;
  },
});

export const getMine = query({
  args: { toolId: v.string() },
  handler: async (ctx, args) => {
    const { user } = await requireUser(ctx);
    const toolId = ctx.db.normalizeId("tools", args.toolId);
    if (!toolId) return null;
    const tool = await ctx.db.get(toolId);
    if (!tool || !tool.listed || tool.ownerId !== user._id) return null;
    return {
      id: tool._id,
      name: tool.name,
      category: tool.category,
      condition: tool.condition,
      description: tool.description,
    };
  },
});

export const create = mutation({
  args: {
    name: v.string(),
    category: categoryValidator,
    condition: conditionValidator,
    description: v.string(),
  },
  handler: async (ctx, args) => {
    const { user } = await requireUser(ctx);
    const now = Date.now();
    return await ctx.db.insert("tools", {
      ownerId: user._id,
      name: cleanName(args.name),
      category: args.category,
      condition: args.condition,
      description: cleanDescription(args.description),
      listed: true,
      demo: false,
      createdAt: now,
      updatedAt: now,
    });
  },
});

export const update = mutation({
  args: {
    toolId: v.id("tools"),
    name: v.string(),
    category: categoryValidator,
    condition: conditionValidator,
    description: v.string(),
  },
  handler: async (ctx, args) => {
    const { user } = await requireUser(ctx);
    const tool = await ctx.db.get(args.toolId);
    if (!tool || !tool.listed) throw new Error("Listing not found.");
    if (tool.ownerId !== user._id) throw new Error("You can only edit your own listings.");
    await ctx.db.patch(tool._id, {
      name: cleanName(args.name),
      category: args.category,
      condition: args.condition,
      description: cleanDescription(args.description),
      updatedAt: Date.now(),
    });
    return tool._id;
  },
});

export const remove = mutation({
  args: { toolId: v.id("tools") },
  handler: async (ctx, args) => {
    const { user } = await requireUser(ctx);
    const tool = await ctx.db.get(args.toolId);
    if (!tool || !tool.listed) throw new Error("Listing not found.");
    if (user.role !== "admin" && tool.ownerId !== user._id) {
      throw new Error("You can only remove your own listings.");
    }
    const loans = await ctx.db
      .query("loans")
      .withIndex("by_tool", (q) => q.eq("toolId", tool._id))
      .collect();
    if (loans.some((loan) => loan.status === "approved")) {
      throw new Error("Return the active loan before removing this listing.");
    }
    const now = Date.now();
    await ctx.db.patch(tool._id, { listed: false, updatedAt: now });
    for (const loan of loans) {
      if (loan.status !== "pending") continue;
      await ctx.db.patch(loan._id, { status: "cancelled", updatedAt: now });
      await queueLoanNotifications(ctx, {
        loanId: loan._id,
        status: "cancelled",
        previousStatus: "pending",
        updatedAt: now,
        roles: ["borrower"],
      });
    }
    return tool._id;
  },
});
