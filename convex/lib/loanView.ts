import type { Doc } from "../_generated/dataModel";
import type { MutationCtx, QueryCtx } from "../_generated/server";

const visibleKinds = new Set([
  "notification",
  "reminder",
  "notification_queued",
  "notification_failed",
]);

type ReadCtx = QueryCtx | MutationCtx;

export async function toLoanView(ctx: ReadCtx, loan: Doc<"loans">, viewer: Doc<"users">, today: string) {
  const tool = await ctx.db.get(loan.toolId);
  const borrower = await ctx.db.get(loan.borrowerId);
  const lender = await ctx.db.get(loan.lenderId);
  const events = await ctx.db
    .query("automationEvents")
    .withIndex("by_loan", (q) => q.eq("loanId", loan._id))
    .collect();
  const activity = events
    .filter((event) => visibleKinds.has(event.kind))
    .sort((a, b) => b.createdAt - a.createdAt)
    .slice(0, 12)
    .map((event) => ({
      kind: event.kind,
      summary: event.summary,
      createdAt: event.createdAt,
    }));

  const isLender = loan.lenderId === viewer._id;
  const isBorrower = loan.borrowerId === viewer._id;

  return {
    id: loan._id,
    toolName: tool?.name ?? "Removed tool",
    toolCategory: tool?.category ?? "other",
    demo: tool?.demo ?? false,
    borrowerName: borrower?.name ?? "Neighbor",
    lenderName: lender?.name ?? "Neighbor",
    lenderTrusted: lender?.trustedLender ?? false,
    startDate: loan.startDate,
    endDate: loan.endDate,
    status: loan.status,
    overdue: loan.status === "approved" && loan.endDate < today,
    updatedAt: loan.updatedAt,
    canApprove: loan.status === "pending" && isLender,
    canDecline: loan.status === "pending" && isLender,
    canCancel: loan.status === "pending" && isBorrower,
    canReturn: loan.status === "approved" && (isLender || isBorrower),
    activity,
  };
}
