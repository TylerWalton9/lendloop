import type { Metadata } from "next";
import { ListingForm } from "@/components/ListingForm";

export const metadata: Metadata = { title: "Edit listing" };

export default async function EditListingPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <ListingForm toolId={id} />;
}
