export type Availability = "available" | "on_loan" | "reserved" | "overdue";

export function availabilityFor(
  loans: { status: string; startDate: string; endDate: string }[],
  today: string,
): Availability {
  const approved = loans.filter((loan) => loan.status === "approved");
  if (approved.some((loan) => loan.endDate < today)) return "overdue";
  if (approved.some((loan) => loan.startDate <= today && today <= loan.endDate)) {
    return "on_loan";
  }
  if (approved.some((loan) => loan.startDate > today)) return "reserved";
  return "available";
}
