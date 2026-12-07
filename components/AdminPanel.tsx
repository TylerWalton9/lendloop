"use client";

import { useMutation, useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { categoryLabel } from "@/lib/catalog";
import { errorMessage } from "@/lib/errors";
import { formatAgo } from "@/lib/format";
import { LoanList } from "./LoanList";

export function AdminPanel() {
  const me = useQuery(api.users.me);
  const overview = useQuery(api.admin.overview, me?.role === "admin" ? {} : "skip");
  const setTrusted = useMutation(api.users.setTrustedLender);
  const remove = useMutation(api.tools.remove);

  if (me && me.role !== "admin") {
    return (
      <section className="section">
        <h1 className="page-title">Admin</h1>
        <p>This page is for admins. Your account is a neighbor.</p>
      </section>
    );
  }

  async function onTrusted(userId: Id<"users">, trusted: boolean) {
    try {
      await setTrusted({ userId, trusted });
    } catch (caught) {
      window.alert(errorMessage(caught));
    }
  }

  async function onRemove(toolId: Id<"tools">, name: string) {
    if (!window.confirm(`Remove “${name}” from the board?`)) return;
    try {
      await remove({ toolId });
    } catch (caught) {
      window.alert(errorMessage(caught));
    }
  }

  return (
    <>
      <section className="section">
        <h1 className="page-title">Admin</h1>
        <p className="note">
          Remove any listing, review every loan, and mark a neighbor as a trusted lender. These actions are
          checked again inside Convex.
        </p>
        {overview === undefined ? <p className="muted">Loading the neighborhood…</p> : null}
      </section>
      {overview ? (
        <>
          <section className="section">
            <h2>Neighbors</h2>
            <div className="panel">
              <table className="table">
                <thead>
                  <tr>
                    <th>Name</th>
                    <th>Email</th>
                    <th>Role</th>
                    <th>Trusted</th>
                  </tr>
                </thead>
                <tbody>
                  {overview.users.map((neighbor) => (
                    <tr key={neighbor.id}>
                      <td>
                        {neighbor.name}
                        {neighbor.demo ? <span className="fine"> · Sample</span> : null}
                      </td>
                      <td>{neighbor.email || "—"}</td>
                      <td>{neighbor.role}</td>
                      <td>
                        <button
                          className="btn quiet"
                          type="button"
                          onClick={() => onTrusted(neighbor.id, !neighbor.trustedLender)}
                        >
                          {neighbor.trustedLender ? "Remove trusted" : "Mark trusted"}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
          <section className="section">
            <h2>Listings</h2>
            <div className="panel">
              <table className="table">
                <thead>
                  <tr>
                    <th>Tool</th>
                    <th>Category</th>
                    <th>Owner</th>
                    <th></th>
                  </tr>
                </thead>
                <tbody>
                  {overview.listings.map((listing) => (
                    <tr key={listing.id}>
                      <td>
                        {listing.name}
                        {listing.demo ? <span className="fine"> · Sample</span> : null}
                      </td>
                      <td>{categoryLabel(listing.category)}</td>
                      <td>{listing.ownerName}</td>
                      <td>
                        <button className="btn danger" type="button" onClick={() => onRemove(listing.id, listing.name)}>
                          Remove
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
          <LoanList
            title="All loans"
            note="Every request and loan, including ones that are not yours. You can act only when you are the lender or the borrower."
            loans={overview.loans}
            empty="No loans yet."
            perspective="admin"
          />
          <section className="section">
            <h2>Workflow errors</h2>
            <p className="note">Written by the n8n error workflow. Empty means nothing has failed since the last reset.</p>
            {overview.errors.length === 0 ? <p>No workflow errors recorded.</p> : null}
            <div className="stack">
              {overview.errors.map((error) => (
                <article className="card" key={error.id}>
                  <strong>
                    {error.workflowName} · {error.nodeName}
                  </strong>
                  <p style={{ margin: 0 }}>{error.message}</p>
                  <p className="fine" style={{ margin: 0 }}>
                    {formatAgo(error.createdAt)}
                  </p>
                </article>
              ))}
            </div>
          </section>
        </>
      ) : null}
    </>
  );
}
