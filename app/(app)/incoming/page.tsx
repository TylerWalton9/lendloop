import type { Metadata } from "next";
import { Incoming } from "@/components/Incoming";

export const metadata: Metadata = { title: "Incoming requests" };

export default function IncomingPage() {
  return <Incoming />;
}
