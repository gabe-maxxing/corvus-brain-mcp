import { createHmac, randomUUID } from 'node:crypto';
import pg from 'pg';
import { failure, result, waitlist, type Writer } from './contract.js';
import { Invalid, ipKey, validate } from './validation.js';
import { deliver } from './outbox.js';

let pool: pg.Pool | undefined;
export function database() {
  if (!process.env.DATABASE_URL) throw new Error('Inbox storage is unavailable.');
  if (!pool) {
    pool = new pg.Pool({
      connectionString: process.env.DATABASE_URL,
      max: 4,
      connectionTimeoutMillis: 4000,
      idleTimeoutMillis: 5000,
      statement_timeout: 5000,
      allowExitOnIdle: true,
    });
    pool.on('error', () => console.error('intake.database.connection_error'));
  }
  return pool;
}
function key(scope: string, value: string) {
  const secret = process.env.RATE_LIMIT_SECRET;
  if (!secret || secret.length < 32) throw new Error('Rate key unavailable.');
  return createHmac('sha256', secret)
    .update(scope + '\0' + value)
    .digest('hex');
}
export function abuse(reason: string, actor?: string) {
  console.warn(JSON.stringify({ event: 'intake.abuse', reason, actor: actor?.slice(0, 16) }));
}
async function consume(db: pg.Pool, bucket: string, maximum: number) {
  const update = await db.query(
    `INSERT INTO intake.buckets AS b (hour,key,used)
    VALUES (date_trunc('hour',now() AT TIME ZONE 'UTC') AT TIME ZONE 'UTC',$1,1)
    ON CONFLICT (hour,key) DO UPDATE SET used=b.used+1 WHERE b.used<$2
    RETURNING used`,
    [bucket, maximum],
  );
  return update.rowCount === 1;
}
export const writer =
  (ip: string | null): Writer =>
  async (name, args) => {
    if (process.env.PUBLIC_MCP_ENABLED !== '1') return failure('Intake is paused. ' + waitlist);
    let actor: string | undefined;
    try {
      actor = key('ip', ipKey(ip));
      const db = database();
      if (!(await consume(db, actor, 12))) {
        abuse('ip_limit', actor);
        return failure('Hourly limit reached. Try again next hour.');
      }
      const entry = validate(name, args);
      if (entry.kind === 'dump' && entry.handle && !(await consume(db, key('handle', entry.handle), 6))) {
        abuse('handle_limit', actor);
        return failure('Hourly limit reached. Try again next hour.');
      }
      const id = randomUUID();
      const client = await db.connect();
      let receivedAt: Date | undefined;
      try {
        await client.query('BEGIN');
        if (entry.kind === 'dump') {
          await client.query(
            `INSERT INTO intake.dumps (id,topic,body,handle,contact)
          VALUES ($1,$2,$3,$4,$5)`,
            [id, entry.topic, entry.text, entry.handle, entry.contact],
          );
        } else {
          await client.query('INSERT INTO intake.waitlist (id,email,why) VALUES ($1,$2,$3)', [
            id,
            entry.email,
            entry.why,
          ]);
        }
        const notice = await client.query(
          'INSERT INTO intake.outbox (id,kind) VALUES ($1,$2) RETURNING received_at',
          [id, entry.kind],
        );
        if (entry.kind === 'dump') receivedAt = notice.rows[0].received_at;
        await client.query('COMMIT');
      } catch (error) {
        await client.query('ROLLBACK').catch(() => {});
        throw error;
      } finally {
        client.release();
      }
      // A durable receipt remains valid through an ntfy outage. Cron retries by ID.
      await deliver(db, id).catch(() => console.error('intake.outbox.deferred'));
      return receivedAt
        ? result({ id, received_at: receivedAt.toISOString(), message: 'Received. ' + waitlist })
        : result({ message: 'Read-access request received. Contact hello@corvus.gent.' });
    } catch (error) {
      if (error instanceof Invalid) {
        abuse('invalid_submission', actor);
        return failure(error.message);
      }
      console.error('intake.write.unavailable');
      return failure('The inbox could not confirm delivery.');
    }
  };
