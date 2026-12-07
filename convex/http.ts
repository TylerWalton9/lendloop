import { httpRouter } from "convex/server";
import { internal } from "./_generated/api";
import { httpAction } from "./_generated/server";
import { env } from "./_generated/server";
import { SignatureError, verifySignature } from "./lib/hmac";

const MAX_BODY = 16_000;

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

async function readVerified(request: Request): Promise<string> {
  const secret = env.LENDLOOP_WEBHOOK_SECRET;
  if (!secret) throw new Error("webhook_not_configured");
  const raw = await request.text();
  if (raw.length > MAX_BODY) throw new Error("payload_too_large");
  const timestamp = request.headers.get("x-lendloop-timestamp") ?? "";
  const signature = request.headers.get("x-lendloop-signature") ?? "";
  await verifySignature({ secret, timestamp, rawBody: raw, signature });
  return raw;
}

function failure(error: unknown) {
  if (error instanceof SignatureError) return json({ error: "unauthorized" }, 401);
  if (error instanceof Error && error.message === "webhook_not_configured") {
    return json({ error: "webhook_not_configured" }, 500);
  }
  if (error instanceof Error && error.message === "payload_too_large") {
    return json({ error: "payload_too_large" }, 413);
  }
  console.error(error);
  return json({ error: "unauthorized" }, 401);
}

const overdueLoans = httpAction(async (ctx, request) => {
  let raw: string;
  try {
    raw = await readVerified(request);
  } catch (error) {
    return failure(error);
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return json({ error: "invalid_json" }, 400);
  }
  if (!isRecord(parsed) || typeof parsed.asOf !== "string") {
    return json({ error: "invalid_body" }, 400);
  }
  const result = await ctx.runQuery(internal.automation.overdueLoans, { asOf: parsed.asOf });
  if (!result.ok) return json({ error: result.error }, 400);
  return json({ asOf: result.asOf, timeZone: result.timeZone, loans: result.loans });
});

const recordNotification = httpAction(async (ctx, request) => {
  let raw: string;
  try {
    raw = await readVerified(request);
  } catch (error) {
    return failure(error);
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return json({ error: "invalid_json" }, 400);
  }
  if (
    !isRecord(parsed) ||
    typeof parsed.idempotencyKey !== "string" ||
    typeof parsed.loanId !== "string" ||
    typeof parsed.eventId !== "string" ||
    (parsed.channel !== "mock" && parsed.channel !== "email")
  ) {
    return json({ error: "invalid_body" }, 400);
  }
  const result = await ctx.runMutation(internal.automation.recordNotification, {
    idempotencyKey: parsed.idempotencyKey,
    loanId: parsed.loanId,
    eventId: parsed.eventId,
    channel: parsed.channel,
  });
  if (!result.ok) return json({ error: result.error }, 400);
  return json(result);
});

const recordReminder = httpAction(async (ctx, request) => {
  let raw: string;
  try {
    raw = await readVerified(request);
  } catch (error) {
    return failure(error);
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return json({ error: "invalid_json" }, 400);
  }
  if (
    !isRecord(parsed) ||
    typeof parsed.idempotencyKey !== "string" ||
    typeof parsed.loanId !== "string" ||
    typeof parsed.reminderDate !== "string" ||
    (parsed.channel !== "mock" && parsed.channel !== "email")
  ) {
    return json({ error: "invalid_body" }, 400);
  }
  const result = await ctx.runMutation(internal.automation.recordReminder, {
    idempotencyKey: parsed.idempotencyKey,
    loanId: parsed.loanId,
    reminderDate: parsed.reminderDate,
    channel: parsed.channel,
  });
  if (!result.ok) return json({ error: result.error }, 400);
  return json(result);
});

const recordError = httpAction(async (ctx, request) => {
  let raw: string;
  try {
    raw = await readVerified(request);
  } catch (error) {
    return failure(error);
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return json({ error: "invalid_json" }, 400);
  }
  if (
    !isRecord(parsed) ||
    typeof parsed.idempotencyKey !== "string" ||
    typeof parsed.workflowName !== "string" ||
    typeof parsed.nodeName !== "string" ||
    typeof parsed.message !== "string"
  ) {
    return json({ error: "invalid_body" }, 400);
  }
  const result = await ctx.runMutation(internal.automation.recordWorkflowError, {
    idempotencyKey: parsed.idempotencyKey,
    workflowName: parsed.workflowName,
    nodeName: parsed.nodeName,
    message: parsed.message,
  });
  if (!result.ok) return json({ error: result.error }, 400);
  return json(result);
});

const http = httpRouter();

http.route({ path: "/n8n/overdue-loans", method: "POST", handler: overdueLoans });
http.route({ path: "/n8n/notifications", method: "POST", handler: recordNotification });
http.route({ path: "/n8n/reminders", method: "POST", handler: recordReminder });
http.route({ path: "/n8n/errors", method: "POST", handler: recordError });

export default http;
