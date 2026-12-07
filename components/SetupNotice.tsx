export function SetupNotice({
  missingClerk,
  missingConvex,
}: {
  missingClerk: boolean;
  missingConvex: boolean;
}) {
  return (
    <main className="setup wrap">
      <p className="brand">
        <strong>LendLoop</strong>
      </p>
      <h1>Add your local keys to start the board.</h1>
      <p>
        Copy <span className="mono">.env.example</span> to <span className="mono">.env</span>, then fill in
        the values from free Clerk and Convex projects. The README lists every variable and the order to
        run them.
      </p>
      <ul>
        {missingClerk ? <li>Clerk publishable and secret keys are missing.</li> : null}
        {missingConvex ? <li>NEXT_PUBLIC_CONVEX_URL is missing. Run <span className="mono">npx convex dev</span>.</li> : null}
      </ul>
    </main>
  );
}
