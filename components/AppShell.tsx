"use client";

import { UserButton, useAuth } from "@clerk/nextjs";
import { useConvexAuth, useMutation, useQuery } from "convex/react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, type ReactNode } from "react";
import { api } from "@/convex/_generated/api";
import { Mark } from "./Mark";

const links = [
  { href: "/board", label: "Board" },
  { href: "/listings", label: "My listings" },
  { href: "/requests", label: "My requests" },
  { href: "/incoming", label: "Incoming" },
];

export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const { isSignedIn, isLoaded } = useAuth();
  const { isAuthenticated, isLoading } = useConvexAuth();
  const me = useQuery(api.users.me, isAuthenticated ? {} : "skip");
  const incoming = useQuery(api.loans.incoming, me ? {} : "skip");
  const ensure = useMutation(api.users.ensureCurrent);
  const started = useRef(false);

  useEffect(() => {
    if (!isAuthenticated || me !== null || started.current) return;
    started.current = true;
    void ensure().catch(() => {
      started.current = false;
    });
  }, [ensure, isAuthenticated, me]);

  const pending = incoming?.filter((loan) => loan.status === "pending").length ?? 0;
  const convexSessionMissing = isLoaded && isSignedIn && !isLoading && !isAuthenticated;

  return (
    <>
      <a className="skip" href="#content">
        Skip to content
      </a>
      <header className="wrap app-header">
        <Link className="brand" href="/">
          <Mark />
          <strong>LendLoop</strong>
        </Link>
        <nav className="nav" aria-label="Primary">
          {links.map((link) => (
            <Link key={link.href} href={link.href} aria-current={pathname === link.href ? "page" : undefined}>
              {link.label}
              {link.href === "/incoming" && pending > 0 ? <span className="count">{pending}</span> : null}
            </Link>
          ))}
          {me?.role === "admin" ? (
            <Link href="/admin" aria-current={pathname === "/admin" ? "page" : undefined}>
              Admin
            </Link>
          ) : null}
        </nav>
        <UserButton />
      </header>
      <main className="wrap" id="content">
        {convexSessionMissing ? (
          <section className="callout">
            <p>
              Clerk signed you in, but Convex has not accepted the session. In the Clerk dashboard, open
              the Convex integration (or the JWT template named <span className="mono">convex</span>) and
              set <span className="mono">CLERK_JWT_ISSUER_DOMAIN</span> on the Convex deployment to that
              Frontend API URL.
            </p>
          </section>
        ) : (
          children
        )}
      </main>
    </>
  );
}
