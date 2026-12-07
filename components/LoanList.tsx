"use client";

import { useMutation } from "convex/react";
import { useState } from "react";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { categoryLabel, statusLabel } from "@/lib/catalog";
import { errorMessage } from "@/lib/errors";
import { Activity } from "./Activity";

type Loan = {
  id: Id<"loans">;
  toolName: string;
  toolCategory: string;
  demo: boolean;
  borrowerName: string;
  lenderName: string;
  lenderTrusted: boolean;
  startDate: string;
  endDate: string;
  status: string;
  overdue: boolean;
  canApprove: boolean;
  canDecline: boolean;
  canCancel: boolean;
  canReturn: boolean;
  activity: { kind: string; summary: string; createdAt: number }[];
};

export function LoanList({
  title,
  note,
  loans,
  empty,
  perspective,
}: {
  title: string;
  note: string;
  loans: Loan[] | undefined;
  empty: string;
  perspective: "borrower" | "lender" | "admin";
}) {
  return (
    <section className="section">
      <h1 className="page-title">{title}</h1>
      <p className="note">{note}</p>
      {loans === undefined ? <p className="muted">Loading loans…</p> : null}
      {loans && loans.length === 0 ? <p>{empty}</p> : null}
      <div className="stack">
        {loans?.map((loan) => (
          <LoanCard key={loan.id} loan={loan} perspective={perspective} />
        ))}
      </div>
    </section>
  );
}

function LoanCard({ loan, perspective }: { loan: Loan; perspective: "borrower" | "lender" | "admin" }) {
  const decide = useMutation(api.loans.decide);
  const cancel = useMutation(api.loans.cancel);
  const markReturned = useMutation(api.loans.markReturned);
  const [error, setError] = useState("");
  const [pending, setPending] = useState("");

  async function run(label: string, action: () => Promise<unknown>) {
    setError("");
    setPending(label);
    try {
      await action();
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setPending("");
    }
  }

  const who =
    perspective === "borrower"
      ? `From ${loan.lenderName}`
      : perspective === "lender"
        ? `Requested by ${loan.borrowerName}`
        : `${loan.borrowerName} → ${loan.lenderName}`;

  return (
    <article className="card">
      <div className="split">
        <div>
          <h3>{loan.toolName}</h3>
          <p className="fine" style={{ margin: "0.2rem 0 0" }}>
            {who}
            {loan.lenderTrusted ? " · Trusted lender" : ""}
            {loan.demo ? " · Sample" : ""}
          </p>
        </div>
        <span className={`pill ${loan.overdue ? "bad" : loan.status === "approved" ? "ok" : "neutral"}`}>
          {loan.overdue ? "Overdue" : statusLabel(loan.status)}
        </span>
      </div>
      <div className="row">
        <span className="pill">{categoryLabel(loan.toolCategory)}</span>
        <span className="fine">
          {loan.startDate} to {loan.endDate}
        </span>
      </div>
      <div className="row">
        {loan.canApprove ? (
          <button className="btn primary" type="button" disabled={!!pending} onClick={() => run("approve", () => decide({ loanId: loan.id, decision: "approved" }))}>
            Approve
          </button>
        ) : null}
        {loan.canDecline ? (
          <button className="btn quiet" type="button" disabled={!!pending} onClick={() => run("decline", () => decide({ loanId: loan.id, decision: "declined" }))}>
            Decline
          </button>
        ) : null}
        {loan.canCancel ? (
          <button className="btn quiet" type="button" disabled={!!pending} onClick={() => run("cancel", () => cancel({ loanId: loan.id }))}>
            Cancel request
          </button>
        ) : null}
        {loan.canReturn ? (
          <button className="btn primary" type="button" disabled={!!pending} onClick={() => run("return", () => markReturned({ loanId: loan.id }))}>
            Mark returned
          </button>
        ) : null}
      </div>
      {error ? <p className="error">{error}</p> : null}
      <Activity items={loan.activity} />
    </article>
  );
}
