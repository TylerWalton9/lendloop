import Link from "next/link";

export default function NotFound() {
  return (
    <main className="wrap empty">
      <h1>That page is not on the board.</h1>
      <Link className="btn primary" href="/">
        Back to LendLoop
      </Link>
    </main>
  );
}
