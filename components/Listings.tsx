"use client";

import { useMutation, useQuery } from "convex/react";
import Link from "next/link";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { availabilityLabel, categoryLabel, conditionLabel } from "@/lib/catalog";
import { errorMessage } from "@/lib/errors";

export function Listings() {
  const listings = useQuery(api.tools.mine);
  const remove = useMutation(api.tools.remove);

  async function onRemove(toolId: Id<"tools">, name: string) {
    if (!window.confirm(`Remove “${name}” from the board?`)) return;
    try {
      await remove({ toolId });
    } catch (caught) {
      window.alert(errorMessage(caught));
    }
  }

  return (
    <section className="section">
      <div className="split">
        <div>
          <h1 className="page-title">My listings</h1>
          <p className="note">Tools you are willing to lend. You can edit or remove only these.</p>
        </div>
        <Link className="btn primary" href="/listings/new">
          List a tool
        </Link>
      </div>
      {listings === undefined ? <p className="muted">Loading your listings…</p> : null}
      {listings && listings.length === 0 ? <p>You have not listed anything yet.</p> : null}
      <div className="stack">
        {listings?.map((tool) => (
          <article className="card" key={tool.id}>
            <div className="split">
              <h3>{tool.name}</h3>
              <span className={`pill ${tool.availability === "available" ? "ok" : "warn"}`}>
                {availabilityLabel(tool.availability)}
              </span>
            </div>
            <div className="row">
              <span className="pill">{categoryLabel(tool.category)}</span>
              <span className="pill neutral">{conditionLabel(tool.condition)}</span>
            </div>
            <p className="small" style={{ margin: 0 }}>
              {tool.description || "No description."}
            </p>
            <div className="row">
              <Link className="btn quiet" href={`/listings/${tool.id}/edit`}>
                Edit
              </Link>
              <button className="btn danger" type="button" onClick={() => onRemove(tool.id, tool.name)}>
                Remove
              </button>
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}
