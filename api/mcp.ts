import { mcp } from '../src/http.js';
export default {
  fetch(request: Request) {
    // This entry point runs behind Vercel's edge. Local adapters use the peer socket.
    return mcp(request, request.headers.get('x-vercel-forwarded-for'));
  },
};
