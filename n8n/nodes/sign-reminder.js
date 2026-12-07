const secret = $env.LENDLOOP_WEBHOOK_SECRET;
if (!secret) throw new Error("LENDLOOP_WEBHOOK_SECRET is not set on the n8n instance");
const base = String($env.CONVEX_SITE_URL || "").replace(/\/$/, "");
if (!base) throw new Error("CONVEX_SITE_URL is not set on the n8n instance");
const out = [];
for (const item of $input.all()) {
  const { loan, asOf } = item.json;
  const rawBody = JSON.stringify({
    idempotencyKey: `overdue:${loan.loanId}:${asOf}`,
    loanId: loan.loanId,
    reminderDate: asOf,
    channel: "mock",
  });
  const signed = await lendloopSign(secret, rawBody);
  const message = `Overdue reminder for ${loan.borrowerName} <${loan.borrowerEmail || "no email on file"}>: ${loan.toolName} was due ${loan.dueDate} (${loan.daysOverdue} days).`;
  out.push({ json: { ...signed, message, url: `${base}/n8n/reminders` } });
}
return out;
