"use client";

import { useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import { LoanList } from "./LoanList";

export function Incoming() {
  const loans = useQuery(api.loans.incoming);
  return (
    <LoanList
      title="Incoming requests"
      note="People asking to borrow your tools. Only you can approve or decline these."
      loans={loans}
      empty="No one has requested your tools yet."
      perspective="lender"
    />
  );
}
