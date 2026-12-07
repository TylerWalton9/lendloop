const secret = $env.LENDLOOP_WEBHOOK_SECRET;
if (!secret) throw new Error("LENDLOOP_WEBHOOK_SECRET is not set on the n8n instance");
const base = String($env.CONVEX_SITE_URL || "").replace(/\/$/, "");
if (!base) throw new Error("CONVEX_SITE_URL is not set on the n8n instance");
const timeZone = $env.APP_TIMEZONE || "America/Los_Angeles";
const asOf = new Intl.DateTimeFormat("en-CA", {
  timeZone,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
}).format(new Date());
const signed = await lendloopSign(secret, JSON.stringify({ asOf }));
return [{ json: { ...signed, asOf, url: `${base}/n8n/overdue-loans` } }];
