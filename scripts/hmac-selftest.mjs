import { lendloopSign } from "../n8n/lib/hmac.mjs";

const secret = process.env.LENDLOOP_WEBHOOK_SECRET;
if (!secret) {
  console.error("Set LENDLOOP_WEBHOOK_SECRET to print a sample signed request.");
  process.exit(1);
}

const body = JSON.stringify({ asOf: new Date().toISOString().slice(0, 10) });
const signed = await lendloopSign(secret, body);
console.log("Canonical string is timestamp + '.' + raw body.");
console.log(`timestamp=${signed.timestamp}`);
console.log(`signature=${signed.signature}`);
console.log("Sample curl against the local webhook (workflow must be published):");
console.log(
  [
    "curl -sS -D- http://localhost:5678/webhook/lendloop-loan-event",
    "  -H 'content-type: application/json'",
    `  -H 'x-lendloop-timestamp: ${signed.timestamp}'`,
    `  -H 'x-lendloop-signature: ${signed.signature}'`,
    `  --data '${signed.body}'`,
  ].join(" \\\n"),
);
