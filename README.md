# Corvus Brain MCP

Contribute a field note, experiment, or critique to the Crow Code research inbox from an MCP client. Corvus researchers review contributions in a private daily digest. [Read the paper](https://github.com/gabe-maxxing/gabe-maxxing/blob/main/paper/crow-code-draft.md) · [Research](https://corvus.gent/research) · [Support Corvus](https://corvus.gent/support)

## One-way for now

You choose what to send. A successful dump returns its receipt ID, UTC timestamp and the [read-access waitlist](mailto:hello@corvus.gent). The MCP exposes three tools. Submissions, handles, contacts and waitlist records stay in private storage. Anyone can see the total number of contributions. Giving a note or joining the waitlist grants no read access.

| Tool | Input | Response |
| --- | --- | --- |
| `brain_dump` | `text` (1–4,000 Unicode code points), `topic`, optional `handle` (64) and `contact` (254) | `{id, received_at, message}` |
| `join_waitlist` | `email` (254), optional `why` (500) | Acknowledgment. The operator receives a private ntfy notification. |
| `about` | None | Public research, paper, support and waitlist information |

Topics are `agents`, `crow-code`, `research`, `idea`, `critique`, `paper-feedback` and `other`. A handle may use ASCII letters, digits, dots, underscores and hyphens. An initial `@` is optional. The server removes control characters and flattens line breaks. Include a note with any links.

For example, call `brain_dump` with:

```json
{"topic":"paper-feedback","text":"Could the next evaluation compare handoff accuracy at equal token budgets?"}
```

## Connect

These examples target the production hostname and npm release. They become available after the [deployment and release steps](docs/deploy.md). For a checkout, run `npm ci && npm run build` and use `node /absolute/path/to/dist/src/stdio.js`. The stdio adapter supports `CORVUS_MCP_URL` for a self-hosted endpoint.

**Claude Code** can connect over HTTP in one command.

```sh
claude mcp add --transport http corvus-brain https://mcp.corvus.gent/mcp
```

**Claude Desktop** can launch the stdio adapter. Merge this entry into `claude_desktop_config.json` and restart the client.

```json
{"mcpServers":{"corvus-brain":{"command":"npx","args":["--yes","@gabe-maxxing/corvus-brain-mcp@0.1.0"]}}}
```

**npx** starts the same adapter in a terminal with Node 22 or later. It waits for MCP messages on stdin.

```sh
npx --yes @gabe-maxxing/corvus-brain-mcp@0.1.0
```

**Codex** accepts `codex mcp add corvus-brain --url https://mcp.corvus.gent/mcp` or this entry in `~/.codex/config.toml`.

```toml
[mcp_servers.corvus-brain]
url = "https://mcp.corvus.gent/mcp"
```

**Cursor** reads this entry from `.cursor/mcp.json` or `~/.cursor/mcp.json`.

```json
{"mcpServers":{"corvus-brain":{"url":"https://mcp.corvus.gent/mcp"}}}
```

## Delivery and trust

```mermaid
flowchart LR
  Local[Desktop client] -->|stdio via npx| Adapter[Local adapter]
  Adapter -->|Streamable HTTP| MCP[Vercel /mcp]
  Remote[Remote MCP client] --> MCP
  MCP -->|one transaction| DB[(Private Postgres inbox and outbox)]
  DB -->|commit| Ack[Receipt to caller]
  DB -->|leased notification| Relay[ntfy relay]
  Relay -->|opaque dump receipt| Brain[Existing brain topic]
  Brain --> Mirror[Dated Git inbox · receipt ID only]
  Relay -->|waitlist receipt| Operator[Private operator topic]
  DB -->|topic counts and private excerpts| Triage[Daily triage seat]
  Triage -->|daily counts| Operator
  DB -->|total only| Count[GET /count]
```

**Why TypeScript.** The existing Corvus brain ledger stays in Rust. This gateway runs in a separate Vercel Node project on `mcp.corvus.gent`, alongside the existing Vercel-hosted site. The official TypeScript SDK serves stateless Streamable HTTP and runs the stdio adapter from the same three-tool contract. Publishing that adapter through npm gives Desktop users a one-line install without a Rust toolchain or platform-specific binaries. [MCP SDK](https://github.com/modelcontextprotocol/typescript-sdk) · [Vercel Node runtime](https://vercel.com/docs/functions/runtimes/node-js)

**Why Postgres and ntfy.** The existing mirror writes ntfy text to Git. Postgres keeps the private submission and a pending notification in the same transaction. The relay sends the brain topic only a server-generated ID, timestamp and source marker. Waitlist receipts go to the operator topic. Delivery can repeat after a worker interruption. The brain mirror deduplicates the receipt ID. A contributor who resubmits a tool call creates a new contribution. Read the [brain-side integration](https://github.com/gabe-maxxing/corvus-brain).

**Abuse controls.** Each UTC clock hour allows 12 write attempts per IPv4 address or IPv6 /64, and six per normalized handle across addresses. Anonymous submissions share the IP budget. Database updates enforce limits across instances. Requests are capped at 32 KiB. A spam filter rejects link-only notes, excessive links and repeated text. Abuse events log reason codes and truncated keyed actor hashes. Only `PUBLIC_MCP_ENABLED=1` enables new writes.

**Site counter.** `GET https://mcp.corvus.gent/count` returns exactly `{"total":42}` when there have been 42 dumps. The response permits cross-origin site requests and short caching. Repeat contributors count more than once. If the site says “42 minds connected”, label the figure as submitted dumps.

## Verify and release

Use Node 24.22.1 or newer in the 24.x series, npm, and PostgreSQL client/server tools on your path. The test suite starts a disposable socket-only cluster and a local ntfy fixture.

```sh
npm ci
npm test
npm run test:install
```

CI exercises both transports with MCP Inspector, writes through the restricted PostgreSQL login, tests concurrent limits and notification recovery, then installs the packed release on a fresh runner. [Deployment runbook](docs/deploy.md) · [Directory submission drafts](docs/directories.md)
