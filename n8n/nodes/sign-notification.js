const secret = $env.LENDLOOP_WEBHOOK_SECRET;
if (!secret) throw new Error("LENDLOOP_WEBHOOK_SECRET is not set on the n8n instance");
const base = String($env.CONVEX_SITE_URL || "").replace(/\/$/, "");
if (!base) throw new Error("CONVEX_SITE_URL is not set on the n8n instance");
const item = $input.first().json;
const rawBody = JSON.stringify({
  idempotencyKey: `notify:${item.eventId}`,
  loanId: item.loanId,
  eventId: item.eventId,
  channel: "mock",
});
const signed = await lendloopSign(secret, rawBody);
return [{
  json: {
    ...signed,
    url: `${base}/n8n/notifications`,
    message: item.message,
  },
}];
