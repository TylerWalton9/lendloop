import { v } from "convex/values";
import { internal } from "./_generated/api";
import { internalAction } from "./_generated/server";
import { env } from "./_generated/server";
import { signPayload } from "./lib/hmac";
import { loanEventValidator, loanStatusValidator, notifyRoleValidator } from "./lib/validators";

export const dispatchLoanEvent = internalAction({
  args: {
    loanId: v.id("loans"),
    eventId: v.string(),
    event: loanEventValidator,
    status: loanStatusValidator,
    previousStatus: v.union(loanStatusValidator, v.null()),
    notifyRole: notifyRoleValidator,
    occurredAt: v.number(),
  },
  handler: async (ctx, args) => {
    const context = await ctx.runQuery(internal.loans.dispatchContext, {
      loanId: args.loanId,
      notifyRole: args.notifyRole,
    });
    if (!context) return;

    const raw = JSON.stringify({
      event: args.event,
      eventId: args.eventId,
      occurredAt: new Date(args.occurredAt).toISOString(),
      loanId: args.loanId,
      status: args.status,
      previousStatus: args.previousStatus,
      toolName: context.toolName,
      toolCategory: context.toolCategory,
      startDate: context.startDate,
      endDate: context.endDate,
      notifyRole: args.notifyRole,
      notifyEmail: context.notifyEmail,
      notifyName: context.notifyName,
      counterpartyName: context.counterpartyName,
    });

    const url = env.N8N_REQUEST_WEBHOOK_URL;
    const secret = env.LENDLOOP_WEBHOOK_SECRET;
    if (!url || !secret) {
      await ctx.runMutation(internal.automation.recordSystemEvent, {
        loanId: args.loanId,
        idempotencyKey: `queued:${args.eventId}`,
        kind: "notification_queued",
        summary: "Notification queued locally. Set N8N_REQUEST_WEBHOOK_URL and LENDLOOP_WEBHOOK_SECRET to deliver it.",
      });
      return;
    }

    const timestamp = Math.floor(Date.now() / 1000).toString();
    const signature = await signPayload(secret, timestamp, raw);
    let response: Response;
    try {
      response = await fetch(url, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-lendloop-timestamp": timestamp,
          "x-lendloop-signature": signature,
        },
        body: raw,
        signal: AbortSignal.timeout(15_000),
      });
    } catch (error) {
      const reason = error instanceof Error ? error.message : "network error";
      throw new Error(`n8n webhook request failed: ${reason}`);
    }

    if (!response.ok) {
      const detail = (await response.text()).slice(0, 200);
      if (response.status >= 400 && response.status < 500 && response.status !== 429) {
        await ctx.runMutation(internal.automation.recordSystemEvent, {
          loanId: args.loanId,
          idempotencyKey: `dispatch-rejected:${args.eventId}`,
          kind: "notification_failed",
          summary: `Notification was rejected by the workflow (${response.status}). Check the n8n execution log.`,
        });
        console.error(`n8n rejected ${args.eventId}: ${response.status} ${detail}`);
        return;
      }
      throw new Error(`n8n webhook returned ${response.status}: ${detail}`);
    }
  },
});
