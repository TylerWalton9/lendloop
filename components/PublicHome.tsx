"use client";

import { SignInButton, UserButton, useAuth } from "@clerk/nextjs";
import { useQuery } from "convex/react";
import Link from "next/link";
import { api } from "@/convex/_generated/api";
import { categoryLabel } from "@/lib/catalog";
import { Mark } from "./Mark";

export function PublicHome() {
  const tools = useQuery(api.tools.listPublic);
  const { isSignedIn } = useAuth();

  return (
    <>
      <a className="skip" href="#tools">
        Skip to available tools
      </a>
      <header className="wrap topbar">
        <div className="brand">
          <Mark />
          <div>
            <strong>LendLoop</strong>
            <div className="tagline">Borrow what you need. Lend what you don’t.</div>
          </div>
        </div>
        <div className="actions">
          {isSignedIn ? (
            <>
              <Link className="btn primary" href="/board">
                Go to the board
              </Link>
              <UserButton />
            </>
          ) : (
            <SignInButton mode="redirect">
              <button className="btn primary" type="button">
                Sign in to lend or borrow
              </button>
            </SignInButton>
          )}
        </div>
      </header>
      <main className="wrap">
        <section className="hero">
          <h1>Tools already on your block.</h1>
          <p>
            Neighbors list what they can spare. You borrow it for a few days, then bring it back.
            This page shows only what is free right now: a name and a category. Owners stay off it.
          </p>
        </section>
        <section className="section" id="tools">
          <h2>Available now</h2>
          <p className="note">Name and category only. No owner, no contact details.</p>
          {tools === undefined ? <p className="muted">Loading the board…</p> : null}
          {tools && tools.length === 0 ? (
            <p className="empty">Nothing is listed as free. Sign in to put a tool up.</p>
          ) : null}
          {tools && tools.length > 0 ? (
            <div className="directory">
              {tools.map((tool, index) => (
                <article key={`${tool.category}-${tool.name}-${index}`}>
                  <h3>{tool.name}</h3>
                  <span className="pill">{categoryLabel(tool.category)}</span>
                </article>
              ))}
            </div>
          ) : null}
        </section>
      </main>
    </>
  );
}
