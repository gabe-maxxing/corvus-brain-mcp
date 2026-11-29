import { randomUUID } from 'node:crypto';
import type pg from 'pg';

type Notice = { id: string; kind: 'dump' | 'waitlist'; received_at: Date };
async function publish(row: Notice) {
  const server = new URL(process.env.BRAIN_NTFY_SERVER || 'https://ntfy.sh');
  const topic = row.kind === 'dump' ? process.env.BRAIN_BRAIN_TOPIC : process.env.NTFY_OPERATOR_TOPIC;
  if (
    !topic ||
    !/^[a-zA-Z0-9_-]{1,64}$/.test(topic) ||
    process.env.NTFY_OPERATOR_TOPIC === process.env.BRAIN_BRAIN_TOPIC
  )
    throw new Error('Configure separate brain and operator topics.');
  if (server.protocol !== 'https:' && !(server.protocol === 'http:' && server.hostname === '127.0.0.1'))
    throw new Error('Configure an HTTPS ntfy server.');
  const headers = new Headers({
    Title: 'source=public-mcp',
    Tags: 'public-mcp',
    'Content-Type': 'text/plain',
  });
  if (process.env.NTFY_TOKEN) headers.set('Authorization', 'Bearer ' + process.env.NTFY_TOKEN);
  const body = `source=public-mcp ${row.kind} ${row.id} ${row.received_at.toISOString()}`;
  const response = await fetch(server.href.replace(/\/$/, '') + '/' + topic, {
    method: 'POST',
    headers,
    body,
    redirect: 'error',
    signal: AbortSignal.timeout(2500),
  });
  await response.body?.cancel();
  if (!response.ok) throw new Error('Notification failed.');
}
export async function deliver(db: pg.Pool, id?: string) {
  const lease = randomUUID();
  // Claim atomically across overlapping functions. A crashed worker loses its lease.
  const batch = await db.query<Notice>(
    `WITH pending AS (
    SELECT id FROM intake.outbox WHERE due<=now() AND ($1::uuid IS NULL OR id=$1)
    ORDER BY due,id LIMIT 10 FOR UPDATE SKIP LOCKED)
    UPDATE intake.outbox AS o SET lease=$2, due=now()+interval '60 seconds', attempts=attempts+1
    FROM pending WHERE o.id=pending.id RETURNING o.id,o.kind,o.received_at`,
    [id ?? null, lease],
  );
  let failed = 0;
  await Promise.all(
    batch.rows.map(async (row) => {
      try {
        await publish(row);
        await db.query('DELETE FROM intake.outbox WHERE id=$1 AND lease=$2', [row.id, lease]);
      } catch {
        failed++;
        console.error('intake.outbox.deferred');
        await db.query(
          `UPDATE intake.outbox SET lease=NULL,
        due=now()+interval '1 minute'*power(2,least(attempts-1,6)) WHERE id=$1 AND lease=$2`,
          [row.id, lease],
        );
      }
    }),
  );
  return { claimed: batch.rows.length, failed };
}
