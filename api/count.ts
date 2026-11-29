import { database } from '../src/store.js';
export default {
  async fetch(request: Request) {
    if (request.method !== 'GET') return new Response(null, { status: 405, headers: { Allow: 'GET' } });
    try {
      const { rows } = await database().query('SELECT total FROM intake.counter');
      return Response.json(
        { total: Number(rows[0].total) },
        {
          headers: {
            'Access-Control-Allow-Origin': '*',
            'Cache-Control': 'public, max-age=15, s-maxage=60',
          },
        },
      );
    } catch {
      return new Response(null, { status: 503 });
    }
  },
};
