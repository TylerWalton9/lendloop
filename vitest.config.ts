import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    environment: "node",
    environmentMatchGlobs: [["convex/**", "edge-runtime"]],
    server: {
      deps: {
        inline: ["convex-test"],
      },
    },
  },
});
