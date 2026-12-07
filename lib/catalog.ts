export const CATEGORIES = [
  { value: "power_tools", label: "Power tools" },
  { value: "garden", label: "Garden" },
  { value: "kitchen", label: "Kitchen" },
  { value: "camping", label: "Camping" },
  { value: "other", label: "Other" },
] as const;

export const CONDITIONS = [
  { value: "excellent", label: "Excellent" },
  { value: "good", label: "Good" },
  { value: "fair", label: "Fair" },
  { value: "worn", label: "Worn" },
] as const;

export type CategoryValue = (typeof CATEGORIES)[number]["value"];
export type ConditionValue = (typeof CONDITIONS)[number]["value"];

const categoryLabels = new Map(CATEGORIES.map((item) => [item.value, item.label]));
const conditionLabels = new Map(CONDITIONS.map((item) => [item.value, item.label]));

export function categoryLabel(value: string): string {
  return categoryLabels.get(value as CategoryValue) ?? value;
}

export function conditionLabel(value: string): string {
  return conditionLabels.get(value as ConditionValue) ?? value;
}

export function availabilityLabel(value: string): string {
  switch (value) {
    case "available":
      return "Available";
    case "on_loan":
      return "On loan";
    case "reserved":
      return "Reserved";
    case "overdue":
      return "Overdue";
    default:
      return value;
  }
}

export function statusLabel(value: string): string {
  switch (value) {
    case "pending":
      return "Pending";
    case "approved":
      return "Approved";
    case "declined":
      return "Declined";
    case "cancelled":
      return "Cancelled";
    case "returned":
      return "Returned";
    default:
      return value;
  }
}
