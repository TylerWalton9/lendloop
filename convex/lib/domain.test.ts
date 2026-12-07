import { describe, expect, test } from "vitest";
import { availabilityFor } from "./availability";
import { addDays, assertDateRange, daysBetween, isIsoDate, rangesOverlap, todayInZone } from "./dates";
import { SignatureError, signPayload, verifySignature } from "./hmac";
import { notificationSummary, parseEventId, recipientsFor, reminderSummary } from "./notify";

describe("dates", () => {
  test("checks calendar dates and inclusive overlap", () => {
    expect(isIsoDate("2026-12-07")).toBe(true);
    expect(isIsoDate("2026-02-31")).toBe(false);
    expect(addDays("2026-12-07", 3)).toBe("2026-12-10");
    expect(daysBetween("2026-12-01", "2026-12-07")).toBe(6);
    expect(rangesOverlap("2026-12-01", "2026-12-03", "2026-12-03", "2026-12-05")).toBe(true);
    expect(rangesOverlap("2026-12-01", "2026-12-03", "2026-12-04", "2026-12-06")).toBe(false);
  });

  test("rejects a backwards or oversized loan", () => {
    expect(() => assertDateRange("2026-12-08", "2026-12-07", "2026-12-07")).toThrow(/End date/);
    expect(() => assertDateRange("2026-12-01", "2026-12-03", "2026-12-07")).toThrow(/past/);
    expect(() => assertDateRange("2026-12-07", "2026-03-01", "2026-12-07")).toThrow(/End date|60 days/);
  });

  test("formats a zoned calendar day", () => {
    const day = todayInZone("UTC", new Date("2026-12-07T23:30:00Z"));
    expect(day).toBe("2026-12-07");
  });
});

describe("availability", () => {
  const today = "2026-12-07";
  test("prefers overdue, then an active loan, then a future reservation", () => {
    expect(availabilityFor([{ status: "approved", startDate: "2026-12-01", endDate: "2026-12-02" }], today)).toBe("overdue");
    expect(availabilityFor([{ status: "approved", startDate: "2026-12-06", endDate: "2026-12-08" }], today)).toBe("on_loan");
    expect(availabilityFor([{ status: "approved", startDate: "2026-12-10", endDate: "2026-12-12" }], today)).toBe("reserved");
    expect(availabilityFor([{ status: "returned", startDate: "2026-12-01", endDate: "2026-12-02" }], today)).toBe("available");
  });
});

describe("notifications", () => {
  test("chooses the counterparty and parses event ids", () => {
    expect(recipientsFor("pending")).toEqual(["lender"]);
    expect(recipientsFor("returned")).toEqual(["lender", "borrower"]);
    expect(parseEventId("loan:abc:approved:borrower:10")).toEqual({
      loanId: "abc",
      status: "approved",
      role: "borrower",
      updatedAt: 10,
    });
    expect(parseEventId("nope")).toBeNull();
    expect(notificationSummary({
      status: "pending",
      recipientName: "Maya",
      counterpartyName: "Sam",
      toolName: "Drill",
      startDate: "2026-12-10",
      endDate: "2026-12-12",
    })).toContain("Sam requested Drill");
    expect(reminderSummary({ borrowerName: "Sam", toolName: "Trimmer", dueDate: "2026-12-01" })).toContain("was due");
  });
});

describe("hmac", () => {
  test("accepts the signature it just created and rejects tampering", async () => {
    const body = JSON.stringify({ hello: "world" });
    const signature = await signPayload("top-secret", "1700000000", body);
    await expect(verifySignature({
      secret: "top-secret",
      timestamp: "1700000000",
      rawBody: body,
      signature,
      nowSeconds: 1700000000,
    })).resolves.toBeUndefined();
    await expect(verifySignature({
      secret: "top-secret",
      timestamp: "1700000000",
      rawBody: body + " ",
      signature,
      nowSeconds: 1700000000,
    })).rejects.toBeInstanceOf(SignatureError);
    await expect(verifySignature({
      secret: "top-secret",
      timestamp: "1700000000",
      rawBody: body,
      signature,
      nowSeconds: 1700000401,
    })).rejects.toBeInstanceOf(SignatureError);
  });
});
