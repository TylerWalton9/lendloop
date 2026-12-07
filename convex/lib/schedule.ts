import { internal } from "../_generated/api";
import type { Id } from "../_generated/dataModel";
import type { MutationCtx } from "../_generated/server";
import { eventIdFor } from "./notify";
import type { LoanStatus, NotifyRole } from "./validators";

export async function queueLoanNotifications(
  ctx: MutationCtx,
  args: {
    loanId: Id<"loans">;
    status: LoanStatus;
    previousStatus: LoanStatus | null;
    updatedAt: number;
    roles: NotifyRole[];
  },
) {
  const event = args.previousStatus === null ? "loan.requested" : "loan.status_changed";
  for (const notifyRole of args.roles) {
    await ctx.scheduler.runAfter(0, internal.n8n.dispatchLoanEvent, {
      loanId: args.loanId,
      eventId: eventIdFor(args.loanId, args.status, notifyRole, args.updatedAt),
      event,
      status: args.status,
      previousStatus: args.previousStatus,
      notifyRole,
      occurredAt: args.updatedAt,
    });
  }
}
