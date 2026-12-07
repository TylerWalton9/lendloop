"use client";

import { useMutation, useQuery } from "convex/react";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { api } from "@/convex/_generated/api";
import { CATEGORIES, CONDITIONS, type CategoryValue, type ConditionValue } from "@/lib/catalog";
import { errorMessage } from "@/lib/errors";

export function ListingForm({ toolId }: { toolId?: string }) {
  const router = useRouter();
  const existing = useQuery(api.tools.getMine, toolId ? { toolId } : "skip");
  const create = useMutation(api.tools.create);
  const update = useMutation(api.tools.update);
  const [name, setName] = useState("");
  const [category, setCategory] = useState<CategoryValue>("garden");
  const [condition, setCondition] = useState<ConditionValue>("good");
  const [description, setDescription] = useState("");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);

  useEffect(() => {
    if (!existing) return;
    setName(existing.name);
    setCategory(existing.category);
    setCondition(existing.condition);
    setDescription(existing.description);
  }, [existing]);

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    setError("");
    setPending(true);
    try {
      if (toolId) {
        if (!existing) throw new Error("Listing not found.");
        await update({ toolId: existing.id, name, category, condition, description });
      } else {
        await create({ name, category, condition, description });
      }
      router.push("/listings");
    } catch (caught) {
      setError(errorMessage(caught));
      setPending(false);
    }
  }

  if (toolId && existing === null) {
    return <p>That listing is not yours, or it is no longer on the board.</p>;
  }
  if (toolId && existing === undefined) return <p className="muted">Loading listing…</p>;

  return (
    <section className="section">
      <h1 className="page-title">{toolId ? "Edit listing" : "List a tool"}</h1>
      <form className="form" onSubmit={onSubmit}>
        <label>
          Name
          <input value={name} onChange={(event) => setName(event.target.value)} required minLength={2} maxLength={80} />
        </label>
        <label>
          Category
          <select value={category} onChange={(event) => setCategory(event.target.value as CategoryValue)}>
            {CATEGORIES.map((item) => (
              <option key={item.value} value={item.value}>
                {item.label}
              </option>
            ))}
          </select>
        </label>
        <label>
          Condition
          <select value={condition} onChange={(event) => setCondition(event.target.value as ConditionValue)}>
            {CONDITIONS.map((item) => (
              <option key={item.value} value={item.value}>
                {item.label}
              </option>
            ))}
          </select>
        </label>
        <label>
          Short description
          <textarea value={description} onChange={(event) => setDescription(event.target.value)} maxLength={400} />
        </label>
        {error ? <p className="error">{error}</p> : null}
        <button className="btn primary" type="submit" disabled={pending}>
          {pending ? "Saving…" : toolId ? "Save changes" : "Publish listing"}
        </button>
      </form>
    </section>
  );
}
