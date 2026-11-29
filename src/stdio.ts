#!/usr/bin/env node
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { CallToolResultSchema } from '@modelcontextprotocol/sdk/types.js';
import { createServer, endpoint, failure, identity } from './contract.js';

// A short-lived session per write keeps concurrent local calls independent.
const server = createServer(async (name, args) => {
  const client = new Client(identity);
  try {
    const url = new URL(process.env.CORVUS_MCP_URL || endpoint);
    if (
      url.protocol !== 'https:' &&
      !(url.protocol === 'http:' && ['127.0.0.1', '[::1]', 'localhost'].includes(url.hostname))
    ) {
      return failure('Configure an HTTPS endpoint.');
    }
    const deadline = AbortSignal.timeout(18_000);
    const transport = new StreamableHTTPClientTransport(url, {
      fetch: (input, init) => fetch(input, { ...init, redirect: 'error', signal: deadline }),
    });
    await client.connect(transport);
    return CallToolResultSchema.parse(await client.callTool({ name, arguments: args }));
  } catch {
    return failure('The inbox could not confirm delivery.');
  } finally {
    await client.close().catch(() => {});
  }
});
await server.connect(new StdioServerTransport());
