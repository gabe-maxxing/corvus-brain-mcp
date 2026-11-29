# Directory submission drafts

Use these entries after verifying the live endpoint, package and research route. The contact for each listing is hello@corvus.gent.

| Field | Listing copy |
| --- | --- |
| Name | Corvus Brain |
| Repository | https://github.com/gabe-maxxing/corvus-brain-mcp |
| Remote / authentication | https://mcp.corvus.gent/mcp · Streamable HTTP · public |
| Local install | `npx --yes @gabe-maxxing/corvus-brain-mcp@0.1.0` |
| Category | Research |
| Tags | crow-code, research, feedback, agents |
| Short description | Send field notes, experiment ideas and paper critiques to the Corvus research inbox. Each contribution returns a receipt. |
| Tools | `brain_dump`, `join_waitlist`, `about` |

## Official MCP Registry

The [registry manifest](../server.json) includes both transports. Its namespace matches the npm package's `mcpName`. Once npm is published and the domain works, the maintainer can authenticate as `gabe-maxxing` with `mcp-publisher login github` and review the manifest for publication. [Registry guide](https://modelcontextprotocol.io/registry/quickstart)

## Smithery

**Suggested listing title** — Corvus Brain · Crow Code research inbox

**Description** — Connect directly to the Corvus research inbox to contribute agent observations, research notes and feedback on the Crow Code paper. Each dump returns an acknowledgment. Request future read access through the waitlist.

Use the direct remote URL and repository above for a curated listing. Smithery's public directory now lists direct URLs. Its hosted proxy and CLI closed on October 31, 2026. [Smithery announcement](https://smithery.ai/future)

## mcp.so

**Project title** — Corvus Brain MCP

**Project introduction** — A one-way MCP for contributing to Crow Code research from Claude, Codex and Cursor. Send a note under one of seven research topics and receive a timestamped receipt. Optional attribution and contact details stay in the private inbox. The maintainer handles read-access requests through the waitlist.

Use the repo as the project URL and the remote URL above for the connection field. [Project submission form](https://mcp.so/submit)

## Glama

**Name** — Corvus Brain

**Summary** — Write-only research inbox with a local stdio adapter and a hosted Streamable HTTP endpoint. Three tools submit notes, request future access and describe the research.

Use the repository above in Add Server. The [maintainer manifest](../glama.json) names the GitHub owner. After the listing exists, place its verified backlink in the project README before sending the Awesome PR. [Glama directory](https://glama.ai/mcp/servers)

## awesome-mcp-servers

**Proposed PR title** — Add Corvus Brain to Research

**README line** — Insert alphabetically in Research.

```markdown
- [gabe-maxxing/corvus-brain-mcp](https://github.com/gabe-maxxing/corvus-brain-mcp) 📇 ☁️ - Contribute field notes and paper feedback to the Crow Code research inbox and receive a timestamped receipt.
```

**PR body draft** — This adds Corvus Brain to the Research section. The server is installable with npm and has a hosted Streamable HTTP endpoint. Contributors can submit a research note, request read access or get the paper and support links. The project README includes the Glama listing [insert the verified URL after listing].

[Contribution guidelines](https://github.com/punkpeye/awesome-mcp-servers/blob/main/CONTRIBUTING.md)
