import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

function read(relativePath) {
  return fs.readFileSync(path.join(root, relativePath), "utf8").trim();
}

function helpers() {
  return read("n8n/lib/hmac.mjs").replace(/^export\s+\{[^}]+\};\s*$/m, "").trim();
}

function jsCode(relativePath, withHelpers = true) {
  const body = read(relativePath);
  return withHelpers ? `${helpers()}\n\n${body}` : body;
}

function codeNode({ name, id, position, file, withHelpers = true, onError }) {
  const node = {
    id,
    name,
    type: "n8n-nodes-base.code",
    typeVersion: 2,
    position,
    parameters: { language: "javaScript", jsCode: jsCode(file, withHelpers) },
  };
  if (onError) node.onError = onError;
  return node;
}

function httpNode({ name, id, position }) {
  return {
    id,
    name,
    type: "n8n-nodes-base.httpRequest",
    typeVersion: 4.2,
    position,
    retryOnFail: true,
    maxTries: 3,
    waitBetweenTries: 3000,
    parameters: {
      method: "POST",
      url: "={{ $json.url }}",
      sendHeaders: true,
      specifyHeaders: "keypair",
      headerParameters: {
        parameters: [
          { name: "X-Lendloop-Timestamp", value: "={{ $json.timestamp }}" },
          { name: "X-Lendloop-Signature", value: "={{ $json.signature }}" },
        ],
      },
      sendBody: true,
      contentType: "raw",
      rawContentType: "application/json",
      body: "={{ $json.body }}",
      options: {},
    },
  };
}

function respondNode({ name, id, position, status, body }) {
  return {
    id,
    name,
    type: "n8n-nodes-base.respondToWebhook",
    typeVersion: 1.1,
    position,
    parameters: {
      respondWith: "json",
      responseBody: body,
      options: { responseCode: status },
    },
  };
}

function note(id, position, content, width = 460, height = 240) {
  return {
    id,
    name: `Note ${id.slice(0, 8)}`,
    type: "n8n-nodes-base.stickyNote",
    typeVersion: 1,
    position,
    parameters: { content, width, height },
  };
}

function workflow(name, nodes, connections) {
  return {
    name,
    nodes,
    connections,
    pinData: {},
    settings: { executionOrder: "v1", timezone: "America/Los_Angeles" },
  };
}

function connect(map, source, target, output = 0) {
  map[source] ??= { main: [] };
  while (map[source].main.length <= output) map[source].main.push([]);
  map[source].main[output].push({ node: target, type: "main", index: 0 });
}

export function buildWorkflows() {
  const requestConnections = {};
  connect(requestConnections, "Webhook", "Verify signature");
  connect(requestConnections, "Verify signature", "Mock notification", 0);
  connect(requestConnections, "Verify signature", "Reject webhook", 1);
  connect(requestConnections, "Mock notification", "Sign notification write-back");
  connect(requestConnections, "Sign notification write-back", "Record notification");
  connect(requestConnections, "Record notification", "Respond 200");
  connect(requestConnections, "Reject webhook", "Mark rejected");

  const request = workflow(
    "LendLoop — Request notification",
    [
      note(
        "a0b1c2d3-0001-4000-8000-000000000001",
        [-40, -280],
        "## Request notification\n\nConvex signs the raw JSON body with HMAC-SHA256 (`v1=` hex of `timestamp.body`). This workflow checks that signature, logs a mock notification from only the fields in the payload, and writes an idempotent event back to Convex.\n\nThe shared secret is `$env.LENDLOOP_WEBHOOK_SECRET`. It is not stored in this file.\n\nAfter import: open the workflow menu, set **Error workflow** to **LendLoop — Error handler**, then publish this workflow and the error handler.",
      ),
      {
        id: "a0b1c2d3-0001-4000-8000-000000000002",
        name: "Webhook",
        type: "n8n-nodes-base.webhook",
        typeVersion: 2.2,
        position: [0, 80],
        webhookId: "a0b1c2d3-0001-4000-8000-0000000000aa",
        parameters: {
          httpMethod: "POST",
          path: "lendloop-loan-event",
          responseMode: "responseNode",
          options: { rawBody: true },
        },
      },
      codeNode({
        name: "Verify signature",
        id: "a0b1c2d3-0001-4000-8000-000000000003",
        position: [280, 80],
        file: "n8n/nodes/verify.js",
        onError: "continueErrorOutput",
      }),
      codeNode({
        name: "Mock notification",
        id: "a0b1c2d3-0001-4000-8000-000000000004",
        position: [560, 0],
        file: "n8n/nodes/mock-notification.js",
        withHelpers: false,
      }),
      codeNode({
        name: "Sign notification write-back",
        id: "a0b1c2d3-0001-4000-8000-000000000005",
        position: [840, 0],
        file: "n8n/nodes/sign-notification.js",
      }),
      httpNode({
        name: "Record notification",
        id: "a0b1c2d3-0001-4000-8000-000000000006",
        position: [1140, 0],
      }),
      respondNode({
        name: "Respond 200",
        id: "a0b1c2d3-0001-4000-8000-000000000007",
        position: [1420, 0],
        status: 200,
        body: '={"ok":true}',
      }),
      respondNode({
        name: "Reject webhook",
        id: "a0b1c2d3-0001-4000-8000-000000000008",
        position: [560, 240],
        status: 401,
        body: '={"ok":false,"error":"unauthorized"}',
      }),
      codeNode({
        name: "Mark rejected",
        id: "a0b1c2d3-0001-4000-8000-000000000009",
        position: [840, 240],
        file: "n8n/nodes/rethrow.js",
        withHelpers: false,
      }),
    ],
    requestConnections,
  );

  const overdueConnections = {};
  connect(overdueConnections, "Daily 08:00", "Build overdue request");
  connect(overdueConnections, "Run now", "Build overdue request");
  connect(overdueConnections, "Build overdue request", "Fetch overdue loans");
  connect(overdueConnections, "Fetch overdue loans", "Fan out loans");
  connect(overdueConnections, "Fan out loans", "Log mock reminder and sign write-back");
  connect(overdueConnections, "Log mock reminder and sign write-back", "Record reminder");
  connect(overdueConnections, "Record reminder", "Show reminder log");

  const overdue = workflow(
    "LendLoop — Overdue reminders",
    [
      note(
        "b0b1c2d3-0001-4000-8000-000000000001",
        [-40, -280],
        "## Overdue reminders\n\nRuns every day at 08:00 in the workflow timezone, and whenever you press **Test workflow** / **Run now**.\n\nIt signs a request to Convex, reminds each borrower with a mock log (name, email, tool, due date only), and writes the reminder back with idempotency key `overdue:<loanId>:<date>`. A retry the same day does not create a second reminder.\n\nSet **Error workflow** to **LendLoop — Error handler** before publishing.",
      ),
      {
        id: "b0b1c2d3-0001-4000-8000-000000000002",
        name: "Daily 08:00",
        type: "n8n-nodes-base.scheduleTrigger",
        typeVersion: 1.2,
        position: [0, 40],
        parameters: {
          rule: {
            interval: [{ field: "days", daysInterval: 1, triggerAtHour: 8, triggerAtMinute: 0 }],
          },
        },
      },
      {
        id: "b0b1c2d3-0001-4000-8000-000000000003",
        name: "Run now",
        type: "n8n-nodes-base.manualTrigger",
        typeVersion: 1,
        position: [0, 220],
        parameters: {},
      },
      codeNode({
        name: "Build overdue request",
        id: "b0b1c2d3-0001-4000-8000-000000000004",
        position: [280, 120],
        file: "n8n/nodes/overdue-request.js",
      }),
      httpNode({
        name: "Fetch overdue loans",
        id: "b0b1c2d3-0001-4000-8000-000000000005",
        position: [580, 120],
      }),
      codeNode({
        name: "Fan out loans",
        id: "b0b1c2d3-0001-4000-8000-000000000006",
        position: [880, 120],
        file: "n8n/nodes/fan-out-loans.js",
        withHelpers: false,
      }),
      codeNode({
        name: "Log mock reminder and sign write-back",
        id: "b0b1c2d3-0001-4000-8000-000000000007",
        position: [1160, 120],
        file: "n8n/nodes/sign-reminder.js",
      }),
      httpNode({
        name: "Record reminder",
        id: "b0b1c2d3-0001-4000-8000-000000000008",
        position: [1480, 120],
      }),
      codeNode({
        name: "Show reminder log",
        id: "b0b1c2d3-0001-4000-8000-000000000009",
        position: [1760, 120],
        file: "n8n/nodes/log-reminder.js",
        withHelpers: false,
      }),
    ],
    overdueConnections,
  );

  const errorConnections = {};
  connect(errorConnections, "Error trigger", "Format error");
  connect(errorConnections, "Format error", "Record workflow error");

  const errors = workflow(
    "LendLoop — Error handler",
    [
      note(
        "c0b1c2d3-0001-4000-8000-000000000001",
        [-40, -220],
        "## Error handler\n\nAttach this as the Error workflow on the other two LendLoop workflows. Do not set this workflow as its own error workflow.\n\nIt signs a short failure record (workflow name, node, message, execution id) and stores it once per execution. Retries do not duplicate the row. The same failure stays visible in n8n's Executions list.",
      ),
      {
        id: "c0b1c2d3-0001-4000-8000-000000000002",
        name: "Error trigger",
        type: "n8n-nodes-base.errorTrigger",
        typeVersion: 1,
        position: [0, 80],
        parameters: {},
      },
      codeNode({
        name: "Format error",
        id: "c0b1c2d3-0001-4000-8000-000000000003",
        position: [280, 80],
        file: "n8n/nodes/format-error.js",
      }),
      httpNode({
        name: "Record workflow error",
        id: "c0b1c2d3-0001-4000-8000-000000000004",
        position: [580, 80],
      }),
    ],
    errorConnections,
  );

  return [
    { file: "n8n/workflows/request-notification.json", workflow: request },
    { file: "n8n/workflows/overdue-reminders.json", workflow: overdue },
    { file: "n8n/workflows/error-handler.json", workflow: errors },
  ];
}

function writeWorkflows() {
  for (const entry of buildWorkflows()) {
    const destination = path.join(root, entry.file);
    fs.mkdirSync(path.dirname(destination), { recursive: true });
    fs.writeFileSync(destination, `${JSON.stringify(entry.workflow, null, 2)}\n`);
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  writeWorkflows();
}
