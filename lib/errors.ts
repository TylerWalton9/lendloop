export function errorMessage(error: unknown): string {
  if (!(error instanceof Error)) return "Something went wrong.";
  const match = error.message.match(/Uncaught Error:\s*([^\n]+)/);
  const text = (match?.[1] ?? error.message).replace(/^\[CONVEX[^\]]*\]\s*/, "").trim();
  return text || "Something went wrong.";
}
