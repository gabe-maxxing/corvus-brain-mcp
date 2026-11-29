import { WebStandardStreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js';
import { createServer, endpoint } from './contract.js';
import { abuse, writer } from './store.js';

export const maxBytes = 32 * 1024;
export async function mcp(request: Request, ip: string | null) {
  if (request.method !== 'POST') return new Response(null, { status: 405, headers: { Allow: 'POST' } });
  const origin = request.headers.get('origin');
  if (origin !== null && origin !== new URL(endpoint).origin) {
    abuse('origin');
    return new Response(null, { status: 403 });
  }
  const server = createServer(writer(ip));
  const transport = new WebStandardStreamableHTTPServerTransport({
    sessionIdGenerator: undefined,
    enableJsonResponse: true,
    maxRequestBodySize: maxBytes,
  });
  try {
    await server.connect(transport);
    const response = await transport.handleRequest(request);
    if (response.status >= 400) abuse('http_' + response.status);
    return response;
  } catch {
    return new Response(null, { status: 503 });
  } finally {
    await server.close();
  }
}
