import { defineApp } from "convex/server";
import { v } from "convex/values";

const app = defineApp({
  env: {
    CLERK_JWT_ISSUER_DOMAIN: v.optional(v.string()),
    LENDLOOP_WEBHOOK_SECRET: v.optional(v.string()),
    N8N_REQUEST_WEBHOOK_URL: v.optional(v.string()),
    ADMIN_CLERK_IDS: v.optional(v.string()),
    APP_TIMEZONE: v.optional(v.string()),
    SEED_ENABLED: v.optional(v.string()),
  },
});

export default app;
