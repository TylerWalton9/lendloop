# LendLoop

Borrow what you need. Lend what you don’t.

LendLoop is a neighborhood tool-lending board. Neighbors list tools, request them for a date range, and get notifications and overdue reminders from [n8n](https://n8n.io/). The app is a take-home project: Next.js, Clerk, Convex, and self-hosted n8n. It does not send real email. The default notification is a mock log stored on the loan and visible in n8n’s execution list.

## Architecture

```text
Browser
  Next.js (App Router)
    Clerk session
    Convex client  ----JWT---->  Convex
                                   queries and mutations (RBAC lives here)
                                   scheduler
                                      |
                                      | HMAC POST  (loan event, minimal fields)
                                      v
                                    n8n  "Request notification"
                                      |
                                      | HMAC POST  (idempotent notification write-back)
                                      v
                                   Convex HTTP  /n8n/notifications

n8n "Overdue reminders"  (daily 08:00, or Run now)
  HMAC POST  /n8n/overdue-loans
  HMAC POST  /n8n/reminders     one row per loan per day

n8n "Error handler"
  HMAC POST  /n8n/errors        one row per failed execution
```

Convex is the source of truth. n8n never receives a database credential. Both directions use the same HMAC scheme:

```text
X-Lendloop-Timestamp: unix seconds
X-Lendloop-Signature: v1=<hex hmac-sha256 of `${timestamp}.${rawBody}`>
```

The signature covers the exact bytes of the body. Receivers reject timestamps more than five minutes off. Write-backs are idempotent: `notify:<eventId>`, `overdue:<loanId>:<YYYY-MM-DD>`, and `error:<workflow>:<executionId>`. A retry returns the existing row instead of inserting another.

Roles are stored on the Convex user and checked inside every mutation and query that changes or reveals data. The UI hides buttons a person should not see. That is not the enforcement.

## Local setup

You need Node 20+, npm, and Docker. Create a free [Clerk](https://dashboard.clerk.com) application and a Convex dev deployment (`npx convex dev` — log in if you want a cloud deployment, or stay logged out and Convex runs a local backend). No paid services are required.

Where the request webhook has to live depends on where Convex is running:

- **Convex cloud** (after `npx convex login`) cannot call your laptop. Put a tunnel in front of n8n, as below.
- **Local Convex** (the backend `npx convex dev` starts when you are not logged in) runs on the same machine as n8n. Set `N8N_REQUEST_WEBHOOK_URL` to `http://127.0.0.1:5678/webhook/lendloop-loan-event`. From inside Docker, n8n should call Convex at `http://host.docker.internal:3211` (the site port in `.env.local` is `127.0.0.1`; the compose file maps `host.docker.internal` to the host).

### 1. Install and configure env

```bash
npm install
cp .env.example .env
openssl rand -hex 32   # use this for LENDLOOP_WEBHOOK_SECRET
openssl rand -hex 32   # use this for N8N_ENCRYPTION_KEY
```

Put the Clerk publishable key and secret key in `.env`. Leave the Convex URL blank until the next step. Do not commit `.env`.

### 2. Convex

```bash
npx convex dev
```

The CLI creates a deployment and writes `NEXT_PUBLIC_CONVEX_URL` and `CONVEX_DEPLOYMENT` to `.env.local`. The first push stops until `CLERK_JWT_ISSUER_DOMAIN` is set, because `convex/auth.config.ts` reads it. Set the deployment env in another terminal, then run `npx convex dev` again. Use the same webhook secret as in `.env`. A placeholder issuer is enough to finish the push if you have not created the Clerk app yet; replace it with the real Frontend API URL before you expect sign-in to reach Convex.

```bash
npx convex env set CLERK_JWT_ISSUER_DOMAIN https://YOUR-INSTANCE.clerk.accounts.dev
npx convex env set LENDLOOP_WEBHOOK_SECRET "$(grep '^LENDLOOP_WEBHOOK_SECRET=' .env | cut -d= -f2-)"
npx convex env set APP_TIMEZONE America/Los_Angeles
npx convex env set SEED_ENABLED true
npx convex run seed:demo
npx convex env set SEED_ENABLED false
```

`CLERK_JWT_ISSUER_DOMAIN` is the Clerk Frontend API URL (Clerk dashboard → Configure → Domains, or the Convex integration page). It looks like `https://verb-noun-00.clerk.accounts.dev`.

In Clerk, turn on the Convex integration, or create a JWT template named `convex` with audience `convex`. The template needs `email` and `name` claims so Convex can address a notification without asking the browser for them:

```json
{
  "email": "{{user.primary_email_address}}",
  "name": "{{user.full_name}}"
}
```

Copy the Convex **site** URL into `.env` as `CONVEX_SITE_URL`. On Convex cloud that is `https://<deployment>.convex.site` (not `.convex.cloud`). On a local backend, use `http://host.docker.internal:<site-port>` and the port from `NEXT_PUBLIC_CONVEX_SITE_URL` in `.env.local` (usually `3211`).

### 3. n8n

```bash
docker compose up -d
```

Open http://localhost:5678 and create the owner account (stored only in the Docker volume). Import these files from **Workflows → Import from file**:

- `n8n/workflows/error-handler.json`
- `n8n/workflows/request-notification.json`
- `n8n/workflows/overdue-reminders.json`

On the request and overdue workflows, open the workflow settings (⋯ menu) and set **Error workflow** to `LendLoop — Error handler`. Do not point the error handler at itself. Publish all three workflows. n8n only serves the production webhook after the workflow is published.

The request webhook path is:

```text
http://localhost:5678/webhook/lendloop-loan-event
```

When Convex is running in the cloud, start a tunnel and point both sides at it. Skip this if Convex is the local backend and `N8N_REQUEST_WEBHOOK_URL` is already `http://127.0.0.1:5678/webhook/lendloop-loan-event`.

```bash
docker compose --profile tunnel up -d
docker compose logs tunnel
```

The log prints an `https://….trycloudflare.com` URL. Set:

```bash
# .env
WEBHOOK_URL=https://YOUR-TUNNEL.trycloudflare.com/
# then restart n8n so it advertises that base URL
docker compose up -d

npx convex env set N8N_REQUEST_WEBHOOK_URL https://YOUR-TUNNEL.trycloudflare.com/webhook/lendloop-loan-event
```

Quick tunnels change URL when recreated. Update `WEBHOOK_URL` and `N8N_REQUEST_WEBHOOK_URL` when that happens.

You can run the overdue workflow without a tunnel. Open `LendLoop — Overdue reminders` and execute the **Run now** trigger. It calls your Convex site URL directly.

`scripts/hmac-selftest.mjs` prints a signed `curl` for the webhook using the secret in `.env`. The signature expires after five minutes.

### 4. Next.js

```bash
npm run dev
```

Open http://localhost:3000. The public page lists available tools by name and category. **Sign in to lend or borrow** goes through Clerk.

Sign in once, copy your Clerk user id (`user_…` from the Clerk dashboard), and make yourself an admin:

```bash
npx convex env set ADMIN_CLERK_IDS user_your_id
```

Sign out and back in so Convex refreshes the role. Use a second Clerk user (a private window is enough) to request a tool and approve it. Sample listings from the seed are owned by fictional neighbors and cannot approve anything.

### Tests

```bash
npm test
npm run typecheck
```

`npm test` covers date rules, HMAC parity between Convex and the n8n helper, workflow JSON (no secrets, retries, raw body), and Convex RBAC with `convex-test`. It does not need Clerk or a live deployment.

## What you can do

| | Public | Signed-in neighbor | Admin |
| --- | --- | --- | --- |
| See available tools (name, category) | yes | yes | yes |
| See owner, condition, description, availability | | yes | yes |
| Create, edit, delete own listings | | yes | own listings, plus delete any |
| Request a tool for a date range | | yes, not their own | same |
| Approve or decline | | only as the lender | only as the lender |
| Cancel a pending request | | only as the borrower | only as the borrower |
| Mark returned | | borrower or lender | only if they are a party |
| View every loan | | | yes |
| Mark trusted lender | | | yes |
| See workflow errors | | | yes |

A tool can have one approved loan overlapping a set of dates. An overdue loan blocks new requests until someone marks it returned. Removing a listing cancels pending requests and refuses while a loan is still approved.

Each loan shows automation activity. A reminder reads like “Reminder sent 2 days ago”.

## Environment variables

| Variable | Where | Purpose |
| --- | --- | --- |
| `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`, `CLERK_SECRET_KEY` | Next `.env` | Clerk |
| `NEXT_PUBLIC_CONVEX_URL`, `CONVEX_DEPLOYMENT` | `.env.local` from the CLI | Convex client |
| `CLERK_JWT_ISSUER_DOMAIN` | Convex | Validate Clerk JWTs |
| `ADMIN_CLERK_IDS` | Convex | Comma-separated Clerk user ids who are admins |
| `LENDLOOP_WEBHOOK_SECRET` | Convex **and** n8n | HMAC secret. Same value, never in git or workflow JSON |
| `N8N_REQUEST_WEBHOOK_URL` | Convex | Public URL of the request webhook |
| `APP_TIMEZONE` | Convex and n8n | IANA zone for “today”. Default `America/Los_Angeles` |
| `SEED_ENABLED` | Convex | Must be `true` only while running `seed:demo` or `seed:reset` |
| `CONVEX_SITE_URL` | n8n | `https://<deployment>.convex.site` |
| `N8N_ENCRYPTION_KEY` | n8n | Encrypts the n8n database. Generate it; do not reuse a real key from elsewhere |
| `WEBHOOK_URL` | n8n | Public base URL n8n shows for webhooks |

Convex function code reads Convex env, not the Next.js `.env`. Setting a variable only in `.env` does not configure Convex or, except for the variables listed in `docker-compose.yml`, n8n.

## Security and data minimization

- **RBAC in Convex.** `requireUser` loads the user from the Clerk subject. Admin is `ADMIN_CLERK_IDS`, not a value the browser can set. Mutations check the lender, borrower, or owner id on the document.
- **Public query.** `tools.listPublic` returns `{ name, category }` for tools with no approved loan. No ids, descriptions, conditions, or people.
- **Board.** Signed-in neighbors see a display name and a trusted flag. They do not see email addresses.
- **Email** is stored from the Clerk JWT (not from a form) and is included only where it is needed to notify someone: the webhook payload’s `notifyEmail`, the overdue payload’s `borrowerEmail`, the signed-in user’s own profile, and the admin neighbor list.
- **Webhook payloads** are limited to the event id, loan id, status, tool name, category, dates, and the recipient’s name, email, and role. No descriptions, no Clerk ids, no addresses.
- **Write-backs** do not trust a summary string from n8n. Convex rebuilds the sentence from its own rows. The idempotency key must match the loan and the day or event id, so a caller cannot mint extra reminder rows.
- **HTTP actions** require a configured secret, a 16 KB body cap, and a valid signature before JSON is trusted. Failures return `unauthorized` without saying which check failed.
- **4xx from n8n** (other than 429) is recorded on the loan and not retried forever. Network errors and 5xx throw so the Convex scheduler retries. n8n HTTP nodes retry three times, then the execution fails and the error workflow records one row.
- **Seed** is an internal function. It throws unless `SEED_ENABLED=true`. Fictional addresses use `example.com`. The channel is `mock`, so the project does not email anyone.
- **Listings are soft-removed** (`listed: false`) so an old loan still has a tool name. They disappear from the board.

The local n8n container sets `N8N_BLOCK_ENV_ACCESS_IN_NODE=false` so the Code nodes can read the secret from the environment. That is acceptable for one person on localhost. It means anyone who can edit workflows on that instance can read the container’s env. See the production note.

## n8n workflows

| File | What it does |
| --- | --- |
| `n8n/workflows/request-notification.json` | Verifies the raw body, logs a mock notification, POSTs an idempotent notification to Convex, responds 200. A bad signature responds 401 and fails the execution. |
| `n8n/workflows/overdue-reminders.json` | Daily at 08:00 (and a manual **Run now** trigger). Fetches overdue loans, logs one mock reminder per borrower, writes the reminder back. |
| `n8n/workflows/error-handler.json` | Error trigger. Writes a truncated failure to Convex, idempotent on workflow name + execution id. |

Regenerate the JSON after editing `n8n/nodes` or `n8n/lib/hmac.mjs`:

```bash
npm run n8n:workflows
```

The checked-in JSON is what you import. It references `$env.…` and contains no secret values.

To reseed after changing demo data:

```bash
npx convex env set SEED_ENABLED true
npx convex run seed:reset
npx convex run seed:demo
npx convex env set SEED_ENABLED false
```

`seed:reset` deletes sample users (`clerkId` starting with `seed:`), sample tools, and loans tied to them. It does not delete real accounts. A real request against a sample tool is removed with that tool.

## Production

Run Next.js and Convex as two deployments (preview and production), with a production Clerk instance and separate `LENDLOOP_WEBHOOK_SECRET` values. Rotate the secret by deploying the new value to both sides in one step, or accept two keys during the overlap.

Run n8n on a private network (a small VM or ECS/Fargate), not a Cloudflare quick tunnel. Terminate TLS in front of it. Set `N8N_SECURE_COOKIE=true`, a long `N8N_ENCRYPTION_KEY` from a secrets manager, and `N8N_BLOCK_ENV_ACCESS_IN_NODE=true`. Move the HMAC secret into an n8n credential the Crypto node can read, so workflow editors cannot dump environment variables. Keep execution pruning on, and page a person from the error workflow instead of only writing a Convex row.

Restrict the Convex HTTP routes further if you can (source IP allow-list or a second header checked in the action). Add a rate limit. Keep the field lists as they are: do not start sending tool descriptions or Clerk ids “just in case”.

Replace `ADMIN_CLERK_IDS` with an audited admin change that writes who flipped the bit. Add a Clerk `user.deleted` webhook that unlists their tools and clears name and email on historical loans. Paginate the board once it is larger than a neighborhood. Keep `APP_TIMEZONE` explicit rather than using the server’s region. Snapshot the n8n volume and use Convex’s export for backups. Turn `SEED_ENABLED` off and leave it off.

The mock notification node is the stand-in for email or Slack. Swap it for a credentialed send node that still uses only the payload fields, and keep the idempotent Convex write-back so a retry does not notify twice. Record `channel: "email"` on that path.
