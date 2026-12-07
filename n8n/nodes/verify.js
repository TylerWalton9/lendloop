const secret = $env.LENDLOOP_WEBHOOK_SECRET;
if (!secret) throw new Error("LENDLOOP_WEBHOOK_SECRET is not set on the n8n instance");

const item = $input.first();
const headers = item.json.headers ?? {};
const timestamp = String(headers["x-lendloop-timestamp"] ?? "");
const signature = String(headers["x-lendloop-signature"] ?? "").trim();
if (!item.binary?.data) {
  throw new Error("Missing raw body. Enable Raw Body on the Webhook node.");
}
const raw = (await this.helpers.getBinaryDataBuffer(0, "data")).toString("utf8");
const now = Math.floor(Date.now() / 1000);
if (!/^\d+$/.test(timestamp) || Math.abs(now - Number(timestamp)) > 300) {
  throw new Error("Rejected webhook: stale or missing timestamp");
}
const expected = "v1=" + (await lendloopHmacHex(secret, `${timestamp}.${raw}`));
if (!lendloopSafeEqual(expected, signature)) {
  throw new Error("Rejected webhook: invalid signature");
}
let payload;
try {
  payload = JSON.parse(raw);
} catch {
  throw new Error("Rejected webhook: body is not JSON");
}
return [{ json: { payload } }];
