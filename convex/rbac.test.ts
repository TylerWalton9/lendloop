/// <reference types="vite/client" />
import { convexTest } from "convex-test";
import { afterEach, describe, expect, test, vi } from "vitest";
import { api, internal } from "./_generated/api";
import schema from "./schema";
import { signPayload } from "./lib/hmac";
import { addDays, todayInZone } from "./lib/dates";

const modules = import.meta.glob(["./**/*.ts", "!./**/*.test.ts"]);
const originalEnv = {
  ADMIN_CLERK_IDS: process.env.ADMIN_CLERK_IDS,
  LENDLOOP_WEBHOOK_SECRET: process.env.LENDLOOP_WEBHOOK_SECRET,
  APP_TIMEZONE: process.env.APP_TIMEZONE,
  N8N_REQUEST_WEBHOOK_URL: process.env.N8N_REQUEST_WEBHOOK_URL,
  SEED_ENABLED: process.env.SEED_ENABLED,
};

afterEach(() => {
  process.env.ADMIN_CLERK_IDS = originalEnv.ADMIN_CLERK_IDS;
  process.env.LENDLOOP_WEBHOOK_SECRET = originalEnv.LENDLOOP_WEBHOOK_SECRET;
  process.env.APP_TIMEZONE = originalEnv.APP_TIMEZONE;
  process.env.N8N_REQUEST_WEBHOOK_URL = originalEnv.N8N_REQUEST_WEBHOOK_URL;
  process.env.SEED_ENABLED = originalEnv.SEED_ENABLED;
  vi.useRealTimers();
});

function setupEnv() {
  process.env.APP_TIMEZONE = "UTC";
  process.env.LENDLOOP_WEBHOOK_SECRET = "test-secret";
  delete process.env.N8N_REQUEST_WEBHOOK_URL;
  delete process.env.ADMIN_CLERK_IDS;
  delete process.env.SEED_ENABLED;
}

function tester() {
  setupEnv();
  return convexTest(schema, modules);
}

async function flush(t: ReturnType<typeof convexTest>) {
  vi.useFakeTimers();
  await t.finishAllScheduledFunctions(() => {
    vi.runAllTimers();
  });
  vi.useRealTimers();
}

async function signIn(
  t: ReturnType<typeof convexTest>,
  person: { subject: string; name: string; email: string; admin?: boolean },
) {
  if (person.admin) process.env.ADMIN_CLERK_IDS = person.subject;
  const client = t.withIdentity({ subject: person.subject, name: person.name, email: person.email });
  await client.mutation(api.users.ensureCurrent, {});
  return client;
}

async function signedFetch(t: ReturnType<typeof convexTest>, path: string, body: unknown, signature?: string) {
  const raw = JSON.stringify(body);
  const timestamp = Math.floor(Date.now() / 1000).toString();
  const mac = signature ?? (await signPayload("test-secret", timestamp, raw));
  return await t.fetch(path, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-lendloop-timestamp": timestamp,
      "x-lendloop-signature": mac,
    },
    body: raw,
  });
}

describe("public catalog", () => {
  test("returns only name and category for tools with no approved loan", async () => {
    const t = tester();
    const ada = await signIn(t, { subject: "ada", name: "Ada", email: "ada@example.com" });
    const toolId = await ada.mutation(api.tools.create, {
      name: "Ladder",
      category: "garden",
      condition: "good",
      description: "Six foot.",
    });
    const today = todayInZone("UTC");
    const borrower = await signIn(t, { subject: "bea", name: "Bea", email: "bea@example.com" });
    const loanId = await borrower.mutation(api.loans.request, {
      toolId,
      startDate: addDays(today, 4),
      endDate: addDays(today, 5),
    });
    await flush(t);
    const listed = await t.query(api.tools.listPublic, {});
    expect(listed).toEqual([{ name: "Ladder", category: "garden" }]);
    expect(Object.keys(listed[0]!).sort()).toEqual(["category", "name"]);

    await ada.mutation(api.loans.decide, { loanId, decision: "approved" });
    await flush(t);
    expect(await t.query(api.tools.listPublic, {})).toEqual([]);
  });
});

describe("role checks", () => {
  test("neighbors can change only their own listings and their own loans", async () => {
    const t = tester();
    const ada = await signIn(t, { subject: "ada", name: "Ada", email: "ada@example.com" });
    const bea = await signIn(t, { subject: "bea", name: "Bea", email: "bea@example.com" });
    const admin = await signIn(t, { subject: "admin", name: "Ari", email: "ari@example.com", admin: true });
    const toolId = await ada.mutation(api.tools.create, {
      name: "Drill",
      category: "power_tools",
      condition: "excellent",
      description: "Charged.",
    });
    const today = todayInZone("UTC");

    await expect(bea.mutation(api.tools.update, {
      toolId,
      name: "Stolen drill",
      category: "power_tools",
      condition: "good",
      description: "Nope",
    })).rejects.toThrow(/own listings/);
    await expect(bea.mutation(api.tools.remove, { toolId })).rejects.toThrow(/own listings/);
    await expect(ada.mutation(api.loans.request, {
      toolId,
      startDate: addDays(today, 1),
      endDate: addDays(today, 2),
    })).rejects.toThrow(/own tool/);

    const loanId = await bea.mutation(api.loans.request, {
      toolId,
      startDate: addDays(today, 1),
      endDate: addDays(today, 2),
    });
    await flush(t);
    await expect(bea.mutation(api.loans.decide, { loanId, decision: "approved" })).rejects.toThrow(/lender/);
    await expect(admin.mutation(api.loans.decide, { loanId, decision: "approved" })).rejects.toThrow(/lender/);
    await expect(ada.mutation(api.loans.cancel, { loanId })).rejects.toThrow(/borrower/);

    await ada.mutation(api.loans.decide, { loanId, decision: "approved" });
    await flush(t);
    const board = await ada.query(api.tools.listBoard, {});
    expect(board[0]).toMatchObject({ ownerName: "Ada", availability: "reserved" });
    expect(board[0]).not.toHaveProperty("email");
    expect(JSON.stringify(board)).not.toContain("ada@example.com");

    await expect(admin.mutation(api.tools.remove, { toolId })).rejects.toThrow(/active loan/);
    await bea.mutation(api.loans.markReturned, { loanId });
    await flush(t);
    await admin.mutation(api.tools.remove, { toolId });
    expect(await t.query(api.tools.listPublic, {})).toEqual([]);

    await expect(bea.mutation(api.users.setTrustedLender, { userId: (await ada.query(api.users.me, {}))!.id, trusted: true }))
      .rejects.toThrow(/Admin only/);
    const adaId = (await ada.query(api.users.me, {}))!.id;
    await admin.mutation(api.users.setTrustedLender, { userId: adaId, trusted: true });
    expect((await ada.query(api.users.me, {}))?.trustedLender).toBe(true);
    await expect(bea.query(api.admin.overview, {})).rejects.toThrow(/Admin only/);
    const overview = await admin.query(api.admin.overview, {});
    expect(overview.users.some((user) => user.email === "ada@example.com" && user.trustedLender)).toBe(true);
  });
});

describe("signed write-backs", () => {
  test("rejects a bad signature and records one reminder per loan per day", async () => {
    const t = tester();
    const lender = await signIn(t, { subject: "len", name: "Len", email: "len@example.com" });
    const borrower = await signIn(t, { subject: "bor", name: "Bor", email: "bor@example.com" });
    const lenderUser = await lender.query(api.users.me, {});
    const borrowerUser = await borrower.query(api.users.me, {});
    const toolId = await lender.mutation(api.tools.create, {
      name: "Saw",
      category: "power_tools",
      condition: "fair",
      description: "Sharp.",
    });
    const asOf = todayInZone("UTC");
    const loanId = await t.run(async (ctx) => {
      return await ctx.db.insert("loans", {
        toolId,
        borrowerId: borrowerUser!.id,
        lenderId: lenderUser!.id,
        startDate: addDays(asOf, -10),
        endDate: addDays(asOf, -2),
        status: "approved",
        createdAt: Date.now(),
        updatedAt: Date.now(),
      });
    });

    const denied = await signedFetch(t, "/n8n/overdue-loans", { asOf }, "v1=deadbeef");
    expect(denied.status).toBe(401);

    const listed = await signedFetch(t, "/n8n/overdue-loans", { asOf });
    expect(listed.status).toBe(200);
    const body = await listed.json();
    expect(body.loans).toHaveLength(1);
    expect(Object.keys(body.loans[0]).sort()).toEqual([
      "borrowerEmail",
      "borrowerName",
      "daysOverdue",
      "dueDate",
      "loanId",
      "toolName",
    ]);
    expect(JSON.stringify(body)).not.toContain("len@example.com");
    expect(JSON.stringify(body)).not.toContain("Sharp");

    const reminder = {
      idempotencyKey: `overdue:${loanId}:${asOf}`,
      loanId,
      reminderDate: asOf,
      channel: "mock",
    };
    const first = await signedFetch(t, "/n8n/reminders", reminder);
    const second = await signedFetch(t, "/n8n/reminders", reminder);
    expect(first.status).toBe(200);
    expect(await first.json()).toMatchObject({ duplicate: false });
    expect(await second.json()).toMatchObject({ duplicate: true });
    const reminders = await t.run(async (ctx) => ctx.db.query("reminders").collect());
    expect(reminders).toHaveLength(1);

    const mismatched = await signedFetch(t, "/n8n/reminders", { ...reminder, idempotencyKey: "overdue:other:day" });
    expect(mismatched.status).toBe(400);

    const far = await signedFetch(t, "/n8n/overdue-loans", { asOf: "2020-01-01" });
    expect(far.status).toBe(400);
  });
});

describe("seed", () => {
  test("stays off unless SEED_ENABLED is true, then it does not duplicate", async () => {
    const t = tester();
    await expect(t.mutation(internal.seed.demo, {})).rejects.toThrow(/SEED_ENABLED/);
    process.env.SEED_ENABLED = "true";
    const first = await t.mutation(internal.seed.demo, {});
    expect(first).toMatchObject({ alreadySeeded: false });
    const second = await t.mutation(internal.seed.demo, {});
    expect(second).toMatchObject({ alreadySeeded: true });
    const listed = await t.query(api.tools.listPublic, {});
    expect(listed.length).toBeGreaterThan(0);
    expect(listed.every((tool) => Object.keys(tool).sort().join() === "category,name")).toBe(true);
  });
});
