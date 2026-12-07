import type { Metadata } from "next";
import { Requests } from "@/components/Requests";

export const metadata: Metadata = { title: "My requests" };

export default function RequestsPage() {
  return <Requests />;
}
