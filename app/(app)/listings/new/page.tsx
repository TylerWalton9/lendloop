import type { Metadata } from "next";
import { ListingForm } from "@/components/ListingForm";

export const metadata: Metadata = { title: "List a tool" };

export default function NewListingPage() {
  return <ListingForm />;
}
