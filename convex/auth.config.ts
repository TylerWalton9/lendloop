import type { AuthConfig } from "convex/server";
import { env } from "./_generated/server";

const domain = env.CLERK_JWT_ISSUER_DOMAIN || "https://clerk.example.invalid";

export default {
  providers: [
    {
      domain,
      applicationID: "convex",
    },
  ],
} satisfies AuthConfig;
