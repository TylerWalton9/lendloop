const secret = $env.LENDLOOP_WEBHOOK_SECRET;
if (!secret) throw new Error("LENDLOOP_WEBHOOK_SECRET is not set on the n8n instance");
const base = String($env.CONVEX_SITE_URL || "").replace(/\/$/, "");
if (!base) throw new Error("CONVEX_SITE_URL is not set on the n8n instance");
const root = $input.first().json;
const execution = root.execution ?? {};
const workflow = root.workflow ?? {};
const workflowName = String(workflow.name ?? "unknown");
const executionId = String(execution.id ?? "unknown");
const nodeName = String(execution.lastNodeExecuted ?? "unknown");
const message = String(execution.error?.message ?? "Unknown workflow error").slice(0, 500);
const rawBody = JSON.stringify({
  idempotencyKey: `error:${workflowName}:${executionId}`,
  workflowName,
  nodeName,
  message,
});
const signed = await lendloopSign(secret, rawBody);
return [{ json: { ...signed, url: `${base}/n8n/errors` } }];
