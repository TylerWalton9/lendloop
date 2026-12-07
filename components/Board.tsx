"use client";

import { useMutation, useQuery } from "convex/react";
import { useState } from "react";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { availabilityLabel, categoryLabel, CATEGORIES, conditionLabel, type CategoryValue } from "@/lib/catalog";
import { errorMessage } from "@/lib/errors";

type Filter = "all" | CategoryValue;

export function Board() {
  const [filter, setFilter] = useState<Filter>("all");
  const clock = useQuery(api.meta.clock);
  const tools = useQuery(api.tools.listBoard, filter === "all" ? {} : { category: filter });

  return (
    <section className="section">
      <h1 className="page-title">The board</h1>
      <p className="note">
        Every listed tool, with whether it is free. Dates use {clock?.timeZone ?? "the neighborhood timezone"}.
      </p>
      <div className="filters" role="group" aria-label="Filter by category">
        <button type="button" aria-pressed={filter === "all"} onClick={() => setFilter("all")}>
          All
        </button>
        {CATEGORIES.map((category) => (
          <button
            key={category.value}
            type="button"
            aria-pressed={filter === category.value}
            onClick={() => setFilter(category.value)}
          >
            {category.label}
          </button>
        ))}
      </div>
      {tools === undefined ? <p className="muted">Loading tools…</p> : null}
      {tools && tools.length === 0 ? <p>No tools in this category.</p> : null}
      <div className="grid">
        {tools?.map((tool) => (
          <article className="card" key={tool.id}>
            <div className="split">
              <h3>{tool.name}</h3>
              <Availability value={tool.availability} />
            </div>
            <div className="row">
              <span className="pill">{categoryLabel(tool.category)}</span>
              <span className="pill neutral">{conditionLabel(tool.condition)}</span>
              {tool.ownerTrusted ? <span className="pill ok">Trusted lender</span> : null}
              {tool.demo ? <span className="pill neutral">Sample</span> : null}
            </div>
            <p className="small" style={{ margin: 0 }}>
              {tool.description || "No description."}
            </p>
            <p className="fine" style={{ margin: 0 }}>
              Listed by {tool.ownerName}
            </p>
            {tool.demo && !tool.isMine ? (
              <p className="fine" style={{ margin: 0 }}>
                Sample listing. The owner is not a real account, so list your own tool to walk through approval.
              </p>
            ) : null}
            {tool.isMine ? (
              <p className="fine" style={{ margin: 0 }}>
                This is your listing.
              </p>
            ) : (
              <RequestForm toolId={tool.id} today={clock?.today} />
            )}
          </article>
        ))}
      </div>
    </section>
  );
}

function Availability({ value }: { value: string }) {
  const tone = value === "available" ? "ok" : value === "overdue" ? "bad" : "warn";
  return <span className={`pill ${tone}`}>{availabilityLabel(value)}</span>;
}

function RequestForm({ toolId, today }: { toolId: Id<"tools">; today?: string }) {
  const request = useMutation(api.loans.request);
  const [open, setOpen] = useState(false);
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const [done, setDone] = useState(false);

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    setError("");
    setPending(true);
    try {
      await request({ toolId, startDate, endDate });
      setDone(true);
      setOpen(false);
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setPending(false);
    }
  }

  if (done) return <p className="fine">Request sent. It is waiting under My requests.</p>;
  if (!open) {
    return (
      <button className="btn quiet" type="button" onClick={() => setOpen(true)}>
        Request to borrow
      </button>
    );
  }

  return (
    <form className="form" onSubmit={onSubmit}>
      <label>
        From
        <input type="date" required min={today} value={startDate} onChange={(event) => setStartDate(event.target.value)} />
      </label>
      <label>
        Until
        <input type="date" required min={startDate || today} value={endDate} onChange={(event) => setEndDate(event.target.value)} />
      </label>
      {error ? <p className="error">{error}</p> : null}
      <div className="row">
        <button className="btn primary" type="submit" disabled={pending}>
          {pending ? "Sending…" : "Send request"}
        </button>
        <button className="btn quiet" type="button" onClick={() => setOpen(false)}>
          Cancel
        </button>
      </div>
    </form>
  );
}
