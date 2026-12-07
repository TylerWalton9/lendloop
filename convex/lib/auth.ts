import type { Doc } from "../_generated/dataModel";
import type { MutationCtx, QueryCtx } from "../_generated/server";
import { env } from "../_generated/server";

export type AnyCtx = QueryCtx | MutationCtx;

export function adminClerkIds(): string[] {
  return (env.ADMIN_CLERK_IDS ?? "")
    .split(",")
    .map((part) => part.trim())
    .filter(Boolean);
}

export async function userByClerk(ctx: AnyCtx, clerkId: string) {
  return await ctx.db
    .query("users")
    .withIndex("by_clerkId", (q) => q.eq("clerkId", clerkId))
    .unique();
}

export async function requireUser(ctx: AnyCtx) {
  const identity = await ctx.auth.getUserIdentity();
  if (!identity) throw new Error("Not authenticated.");
  const user = await userByClerk(ctx, identity.subject);
  if (!user) throw new Error("Finish signing in and try again.");
  return { identity, user };
}

export function assertAdmin(user: Doc<"users">) {
  if (user.role !== "admin") throw new Error("Admin only.");
}
