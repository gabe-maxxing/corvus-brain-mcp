import { timingSafeEqual, createHash } from 'node:crypto';
import { database } from '../src/store.js';
import { deliver } from '../src/outbox.js';
const digest = (s: string) => createHash('sha256').update(s).digest();
export default {
  async fetch(request: Request) {
    const secret = process.env.CRON_SECRET;
    if (
      request.method !== 'GET' ||
      !secret ||
      secret.length < 32 ||
      !timingSafeEqual(digest(request.headers.get('authorization') || ''), digest('Bearer ' + secret))
    ) {
      return new Response(null, { status: 404 });
    }
    try {
      const db = database();
      await db.query("DELETE FROM intake.buckets WHERE hour<now()-interval '2 hours'");
      const end = Date.now() + 35_000;
      let failed = 0;
      let claimed: number;
      do {
        const batch = await deliver(db);
        claimed = batch.claimed;
        failed += batch.failed;
      } while (claimed === 10 && Date.now() < end);
      return new Response(null, {
        status: failed || claimed === 10 ? 503 : 204,
        headers: { 'Cache-Control': 'no-store' },
      });
    } catch {
      return new Response(null, { status: 503 });
    }
  },
};
