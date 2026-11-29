# Deploy the public inbox

## 1. Private database

Provision a dedicated managed PostgreSQL database with backups. Use private credentials and a pooled connection endpoint suitable for Vercel Functions. In an owner session, apply `db/001-intake.sql` once with error-stop enabled. The migration creates group roles without logins. Use a migration owner with permission to create roles.

```sh
psql -X -v ON_ERROR_STOP=1 "$MIGRATION_DATABASE_URL" -f db/001-intake.sql
```

Create separate login roles through the provider or in an interactive owner session. Run the following once and assign passwords at the prompts. Use verified TLS for remote connections.

```sql
CREATE ROLE corvus_web LOGIN IN ROLE corvus_intake;
CREATE ROLE corvus_daily LOGIN IN ROLE corvus_triage;
\password corvus_web
\password corvus_daily
```

The web login can insert submissions, maintain rate buckets and relay receipts, and select the aggregate counter. It cannot select stored dumps, emails or reports. The daily login reads the text-only triage view and writes private reports. The database owner can review waitlist requests directly. Keep the owner connection out of the app.

## 2. Brain consumer

Merge the companion [corvus-brain changes](https://github.com/gabe-maxxing/corvus-brain/pull/2), then update the deployed consumer's engine to that revision. For a consumer with legacy standalone scripts, install the updated engine and point its mirror, board, dispatch, conductor and council jobs at the engine as described in its README. Keep its existing brain topic and dated inbox. Install the engine's `public-triage.yml` workflow template in the consumer's `.github/workflows/`.

Set `TRIAGE_DATABASE_URL` for the daily login, `NTFY_OPERATOR_TOPIC`, and the publish credential `NTFY_TOKEN` in consumer Actions secrets. Set `PUBLIC_TRIAGE_ENABLED=1` and, for a custom ntfy host, `BRAIN_NTFY_SERVER` in Actions variables. Give the existing mirror its usual read access. Reserve the operator topic with a private read ACL. The daily job runs at 06:17 UTC, catches up missed submission days, and persists private excerpts in `intake.daily_reports`. Its notification contains topic counts. Manually dispatch the job once to verify delivery.

## 3. Remote MCP

Import the MCP repo into a dedicated Vercel project. Select the Other framework preset, the repo root and Node 24.x. Let `vercel.json` supply routes, output directory and cron. Add the following variables through Vercel's secret settings. Use a separate database and topics for previews if testing writes there.

| Variable | Value |
| --- | --- |
| `DATABASE_URL` | Pooled TLS URI for `corvus_web` |
| `RATE_LIMIT_SECRET` | Random secret of at least 32 characters for IP and handle HMACs |
| `CRON_SECRET` | Separate random secret of at least 32 characters, used by Vercel Cron |
| `BRAIN_NTFY_SERVER` | Existing HTTPS ntfy server (default `https://ntfy.sh`) |
| `BRAIN_BRAIN_TOPIC` | Existing brain topic |
| `NTFY_OPERATOR_TOPIC` | Separate access-controlled topic subscribed by the operator |
| `NTFY_TOKEN` | ntfy credential with publish access to both topics |
| `PUBLIC_MCP_ENABLED` | Start at `0`. Set to `1` when the consumer and notifications are ready. |

Generate the two independent random secrets with a password manager or `openssl rand -hex 32`. Add `mcp.corvus.gent` in the project's Domains settings. Apply the DNS record Vercel assigns and verify the certificate. Use a direct Vercel origin so the edge supplies the client address. Keep the production MCP publicly reachable by unauthenticated clients. Project protection can stay on for previews.

Deploy the reviewed merge with Vercel's Git integration. Use MCP Inspector to verify the three tools and `about`. On a preview with fixture credentials, submit one marked dump and one waitlist request, verify the counter increases only for the dump, then verify the private report and operator notification. On production, enable intake and redeploy. Changing an environment variable takes effect on a new Vercel deployment.

```sh
npx --yes @modelcontextprotocol/inspector@2.17.0 --cli https://mcp.corvus.gent/mcp --transport http --method tools/list
curl -fsS https://mcp.corvus.gent/count
```

The request path attempts immediate ntfy delivery. `GET /api/drain` is bearer-protected and retries queued receipts. The daily schedule at 03:35 UTC fits a daily cron allowance. For shorter recovery on a plan that supports it, change the schedule. The worker claims ten receipts per batch and releases failed ones with backoff. A 503 on the drain signals pending work or a delivery problem. After restoring ntfy, call it again using the cron credential, or let the scheduler retry. A lost acknowledgment from ntfy can produce a duplicate notice with the same receipt ID.

To pause writes, set `PUBLIC_MCP_ENABLED=0` and redeploy. Existing receipts stay durable and notifications can drain. Filter runtime logs for `intake.abuse`, `intake.write.unavailable` and `intake.outbox.deferred`. Configure log retention in the hosting account if a longer abuse history is needed.

## 4. npm and directories

Authenticate to npm with publish rights for `@gabe-maxxing` and complete any required 2FA or trusted-publisher setup. From the reviewed release checkout:

```sh
npm ci
npm test
npm run test:install
npm pack --dry-run
npm publish --access public
```

Verify the pinned `npx` command in the README against the published package. The release uses npm only and requires no crates.io or Homebrew credentials. The directory files are drafts for a later submission. [Directory entries](directories.md)

The requested research route is `https://corvus.gent/research`. It returned HTTP 404 during implementation on November 29, 2026. Add the page or a redirect on the existing site. The direct paper and support links both returned HTTP 200.
