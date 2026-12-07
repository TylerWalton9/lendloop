import { v } from "convex/values";
import { mutation, query } from "./_generated/server";
import { adminClerkIds, assertAdmin, requireUser, userByClerk } from "./lib/auth";
import { cleanEmail, cleanPersonName } from "./lib/validators";

export const ensureCurrent = mutation({
  args: {},
  handler: async (ctx) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) throw new Error("Not authenticated.");
    const clerkId = identity.subject;
    const existing = await userByClerk(ctx, clerkId);
    const admins = adminClerkIds();
    const role = admins.includes(clerkId)
      ? "admin"
      : existing && admins.length === 0
        ? existing.role
        : "user";
    const email = cleanEmail(identity.email) || existing?.email || "";
    const name = identity.name ? cleanPersonName(identity.name) : existing?.name || "Neighbor";
    if (!existing) {
      return await ctx.db.insert("users", {
        clerkId,
        email,
        name,
        role,
        trustedLender: false,
        createdAt: Date.now(),
      });
    }
    await ctx.db.patch(existing._id, { email, name, role });
    return existing._id;
  },
});

export const me = query({
  args: {},
  handler: async (ctx) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) return null;
    const user = await userByClerk(ctx, identity.subject);
    if (!user) return null;
    return {
      id: user._id,
      name: user.name,
      email: user.email,
      role: user.role,
      trustedLender: user.trustedLender,
    };
  },
});

export const setTrustedLender = mutation({
  args: { userId: v.id("users"), trusted: v.boolean() },
  handler: async (ctx, args) => {
    const { user } = await requireUser(ctx);
    assertAdmin(user);
    const target = await ctx.db.get(args.userId);
    if (!target) throw new Error("That neighbor does not exist.");
    await ctx.db.patch(target._id, { trustedLender: args.trusted });
    return { id: target._id, trustedLender: args.trusted };
  },
});
