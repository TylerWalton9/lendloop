import { formatAgo } from "@/lib/format";

export function Activity({
  items,
}: {
  items: { kind: string; summary: string; createdAt: number }[];
}) {
  if (items.length === 0) return <p className="fine">No automation on this loan yet.</p>;
  return (
    <ul className="activity">
      {items.map((item, index) => (
        <li key={`${item.createdAt}-${index}`}>
          {item.kind === "reminder" ? (
            <>
              <strong>Reminder sent {formatAgo(item.createdAt)}</strong>
              <span className="muted">{item.summary}</span>
            </>
          ) : (
            <>
              <span>{item.summary}</span>
              <span className="muted">{formatAgo(item.createdAt)}</span>
            </>
          )}
        </li>
      ))}
    </ul>
  );
}
