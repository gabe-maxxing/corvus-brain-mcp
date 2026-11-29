import { createServer } from 'node:http';
import { once } from 'node:events';
import { Readable } from 'node:stream';
import { mcp } from '../dist/src/http.js';
import count from '../dist/api/count.js';
import drain from '../dist/api/drain.js';
export async function serve(handle) {
  const server = createServer(async (req, res) => {
    try {
      const url = 'http://127.0.0.1:' + server.address().port + req.url;
      const request = new Request(url, {
        method: req.method,
        headers: req.headers,
        ...(['GET', 'HEAD'].includes(req.method) ? {} : { body: Readable.toWeb(req), duplex: 'half' }),
      });
      const reply = await handle(request, req.socket.remoteAddress);
      res.writeHead(reply.status, Object.fromEntries(reply.headers));
      res.end(Buffer.from(await reply.arrayBuffer()));
    } catch {
      res.writeHead(500).end();
    }
  }).listen(0, '127.0.0.1');
  await once(server, 'listening');
  return {
    url: 'http://127.0.0.1:' + server.address().port,
    close: () =>
      new Promise((resolve) => {
        server.close(resolve);
        server.closeAllConnections();
      }),
  };
}
export function app() {
  return serve((req, ip) => {
    switch (new URL(req.url).pathname) {
      case '/mcp':
        return mcp(req, ip);
      case '/count':
        return count.fetch(req);
      case '/api/drain':
        return drain.fetch(req);
      default:
        return new Response(null, { status: 404 });
    }
  });
}
