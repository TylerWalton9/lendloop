"use client";

import { useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import { LoanList } from "./LoanList";

export function Requests() {
  const loans = useQuery(api.loans.mine);
  return (
    <LoanList
      title="My requests"
      note="Tools you have asked to borrow."
      loans={loans}
      empty="You have not requested anything yet."
      perspective="borrower"
    />
  );
}
