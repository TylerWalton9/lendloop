import { query } from "./_generated/server";
import { assertAdmin, requireUser } from "./lib/auth";
import { appToday } from "./lib/clock";
import { toLoanView } from "./lib/loanView";

export const overview = query({
  args: {},
  handler: async (ctx) => {
    const { user } = await requireUser(ctx);
    assertAdmin(user);
    const today = appToday();
    const users = await ctx.db.query("users").take(200);
    const tools = await ctx.db
      .query("tools")
      .withIndex("by_listed", (q) => q.eq("listed", true))
      .take(200);
    const loans = await ctx.db.query("loans").order("desc").take(100);
    const errors = await ctx.db.query("workflowErrors").order("desc").take(20);

    const listings = [];
    for (const tool of tools) {
      const owner = await ctx.db.get(tool.ownerId);
      listings.push({
        id: tool._id,
        name: tool.name,
        category: tool.category,
        ownerName: owner?.name ?? "Neighbor",
        demo: tool.demo,
      });
    }
    listings.sort((a, b) => a.name.localeCompare(b.name));

    return {
      users: users
        .map((neighbor) => ({
          id: neighbor._id,
          name: neighbor.name,
          email: neighbor.email,
          role: neighbor.role,
          trustedLender: neighbor.trustedLender,
          demo: neighbor.clerkId.startsWith("seed:"),
        }))
        .sort((a, b) => a.name.localeCompare(b.name)),
      listings,
      loans: await Promise.all(loans.map((loan) => toLoanView(ctx, loan, user, today))),
      errors: errors.map((error) => ({
        id: error._id,
        workflowName: error.workflowName,
        nodeName: error.nodeName,
        message: error.message,
        createdAt: error.createdAt,
      })),
    };
  },
});
