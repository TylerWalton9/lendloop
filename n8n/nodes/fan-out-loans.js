const body = $input.first().json;
const loans = body.loans;
const asOf = body.asOf;
if (!Array.isArray(loans) || typeof asOf !== "string") {
  throw new Error("Convex overdue response did not include loans and asOf");
}
return loans.map((loan) => ({ json: { loan, asOf } }));
