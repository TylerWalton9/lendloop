import type { Metadata } from "next";
import { PublicHome } from "@/components/PublicHome";

export const metadata: Metadata = {
  title: "LendLoop",
  description: "Borrow what you need. Lend what you don’t.",
};

export default function HomePage() {
  return <PublicHome />;
}
