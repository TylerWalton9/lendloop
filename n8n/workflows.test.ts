import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { expect, test } from "vitest";
import { signPayload } from "../convex/lib/hmac";
import { lendloopSign } from "./lib/hmac.mjs";
import { buildWorkflows } from "../scripts/build-n8n-workflows.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

test("n8n and Convex sign the same bytes", async () => {
  const body = JSON.stringify({ eventId: "loan:abc:pending:lender:1", status: "pending" });
  const fromConvex = await signPayload("shared-secret", "1700000000", body);
  const fromN8n = await lendloopSign("shared-secret", body, 1700000000);
  expect(fromN8n.signature).toBe(fromConvex);
  expect(fromN8n.body).toBe(body);
});

test("exported workflows match the builder and keep secrets out", () => {
  const built = buildWorkflows();
  expect(built.map((entry) => path.basename(entry.file)).sort()).toEqual([
    "error-handler.json",
    "overdue-reminders.json",
    "request-notification.json",
  ]);

  const serialized = built.map((entry) => JSON.stringify(entry.workflow)).join("\n");
  expect(serialized).toContain("$env.LENDLOOP_WEBHOOK_SECRET");
  expect(serialized).toContain("$env.CONVEX_SITE_URL");
  expect(serialized).not.toMatch(/sk_live|sk_test|pk_live|pk_test|whsec_|BEGIN PRIVATE|replace-with-openssl/);
  expect(serialized).not.toContain('"credentials"');

  for (const entry of built) {
    const onDisk = fs.readFileSync(path.join(root, entry.file), "utf8");
    expect(onDisk).toBe(`${JSON.stringify(entry.workflow, null, 2)}\n`);
    const names = new Set(entry.workflow.nodes.map((node: { name: string }) => node.name));
    for (const [source, outputs] of Object.entries(entry.workflow.connections) as Array<
      [string, { main: Array<Array<{ node: string }>> }]
    >) {
      expect(names.has(source)).toBe(true);
      for (const branch of outputs.main) {
        for (const link of branch) expect(names.has(link.node)).toBe(true);
      }
    }
  }

  const request = built[0]!.workflow;
  const webhook = request.nodes.find((node: { name: string }) => node.name === "Webhook");
  expect(webhook.parameters.options.rawBody).toBe(true);
  const httpNodes = built.flatMap((entry) =>
    entry.workflow.nodes.filter((node: { type: string }) => node.type === "n8n-nodes-base.httpRequest"),
  );
  expect(httpNodes.length).toBeGreaterThanOrEqual(3);
  for (const node of httpNodes) {
    expect(node.retryOnFail).toBe(true);
    expect(node.maxTries).toBe(3);
    expect(node.parameters.contentType).toBe("raw");
  }
  expect(built[2]!.workflow.nodes.some((node: { type: string }) => node.type === "n8n-nodes-base.errorTrigger")).toBe(true);
  expect(serialized).toContain("overdue:");
  expect(serialized).toContain("notify:");
});
