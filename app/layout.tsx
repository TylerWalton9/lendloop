import type { Metadata } from "next";
import { Fraunces, Outfit } from "next/font/google";
import { ClerkProvider } from "@clerk/nextjs";
import { ConvexClientProvider } from "@/components/ConvexClientProvider";
import { SetupNotice } from "@/components/SetupNotice";
import "./globals.css";

const display = Fraunces({ subsets: ["latin"], variable: "--font-fraunces" });
const sans = Outfit({ subsets: ["latin"], variable: "--font-outfit" });

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: { default: "LendLoop", template: "%s · LendLoop" },
  description: "Borrow what you need. Lend what you don’t.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  const missingClerk = !process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY || !process.env.CLERK_SECRET_KEY;
  const missingConvex = !process.env.NEXT_PUBLIC_CONVEX_URL;

  return (
    <html lang="en" className={`${display.variable} ${sans.variable}`}>
      <body>
        {missingClerk || missingConvex ? (
          <SetupNotice missingClerk={missingClerk} missingConvex={missingConvex} />
        ) : (
          <ClerkProvider
            appearance={{
              variables: {
                colorPrimary: "#1f3d32",
                colorBackground: "#fbf7f1",
                borderRadius: "0.7rem",
              },
            }}
          >
            <ConvexClientProvider>{children}</ConvexClientProvider>
          </ClerkProvider>
        )}
      </body>
    </html>
  );
}
