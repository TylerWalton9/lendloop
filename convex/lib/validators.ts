import { v, type Infer } from "convex/values";

export const categoryValidator = v.union(
  v.literal("power_tools"),
  v.literal("garden"),
  v.literal("kitchen"),
  v.literal("camping"),
  v.literal("other"),
);

export const conditionValidator = v.union(
  v.literal("excellent"),
  v.literal("good"),
  v.literal("fair"),
  v.literal("worn"),
);

export const loanStatusValidator = v.union(
  v.literal("pending"),
  v.literal("approved"),
  v.literal("declined"),
  v.literal("cancelled"),
  v.literal("returned"),
);

export const notifyRoleValidator = v.union(v.literal("lender"), v.literal("borrower"));

export const loanEventValidator = v.union(
  v.literal("loan.requested"),
  v.literal("loan.status_changed"),
);

export type Category = Infer<typeof categoryValidator>;
export type Condition = Infer<typeof conditionValidator>;
export type LoanStatus = Infer<typeof loanStatusValidator>;
export type NotifyRole = Infer<typeof notifyRoleValidator>;
export type LoanEvent = Infer<typeof loanEventValidator>;

export function cleanName(name: string): string {
  const cleaned = name.trim().replace(/\s+/g, " ");
  if (cleaned.length < 2 || cleaned.length > 80) {
    throw new Error("Name must be 2–80 characters.");
  }
  return cleaned;
}

export function cleanDescription(description: string): string {
  const cleaned = description.trim().replace(/\s+/g, " ");
  if (cleaned.length > 400) {
    throw new Error("Description must be 400 characters or fewer.");
  }
  return cleaned;
}

export function cleanPersonName(name: string | undefined): string {
  const cleaned = (name ?? "")
    .replace(/[\u0000-\u001F]/g, "")
    .trim()
    .replace(/\s+/g, " ")
    .slice(0, 80);
  return cleaned || "Neighbor";
}

export function cleanEmail(email: string | undefined): string {
  const cleaned = (email ?? "").replace(/[\r\n]/g, "").trim().slice(0, 200);
  if (!cleaned) return "";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleaned)) return "";
  return cleaned;
}
