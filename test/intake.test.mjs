import test from 'node:test';
import assert from 'node:assert/strict';
import { promisify } from 'node:util';
import { execFile } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import pg from 'pg';
import { app, serve } from './fixture.mjs';
import { writer, database } from '../dist/src/store.js';
import { deliver } from '../dist/src/outbox.js';
import { mcp, maxBytes } from '../dist/src/http.js';
const exec = promisify(execFile);
const inspector = fileURLToPath(new URL('../node_modules/.bin/inspector', import.meta.url));
const stdio = fileURLToPath(new URL('../dist/src/stdio.js', import.meta.url));
const args = {
  topic: 'research',
  text: 'A private observation for the test',
  contact: 'private@example.test',
};

test('disposable database and real MCP transports', { timeout: 120_000 }, async (t) => {
  assert.ok(process.env.TEST_OWNER_URL, 'Run with test/with-db.sh');
  const owner = new pg.Pool({ connectionString: process.env.TEST_OWNER_URL });
  const notices = [];
  let ntfyDown = false;
  const bus = await serve(async (req) => {
    if (ntfyDown) return new Response(null, { status: 503 });
    notices.push({
      topic: new URL(req.url).pathname,
      body: await req.text(),
      tags: req.headers.get('tags'),
    });
    return new Response('{}');
  });
  const http = await app();
  Object.assign(process.env, {
    PUBLIC_MCP_ENABLED: '1',
    RATE_LIMIT_SECRET: randomBytes(32).toString('hex'),
    CRON_SECRET: randomBytes(32).toString('hex'),
    BRAIN_NTFY_SERVER: bus.url,
    BRAIN_BRAIN_TOPIC: 'test-brain',
    NTFY_OPERATOR_TOPIC: 'test-operator',
    CORVUS_MCP_URL: http.url + '/mcp',
  });
  delete process.env.NTFY_TOKEN;
  t.after(async () => {
    await Promise.all([bus.close(), http.close(), owner.end(), database().end()]);
  });
  const inspect = async (...argv) => {
    const { stdout } = await exec(inspector, ['--cli', ...argv], { timeout: 30_000 });
    return JSON.parse(stdout);
  };
  const rpc = async (method, params) => {
    const response = await fetch(http.url + '/mcp', {
      method: 'POST',
      headers: {
        accept: 'application/json, text/event-stream',
        'content-type': 'application/json',
      },
      body: JSON.stringify({ jsonrpc: '2.0', id: 7, method, params }),
    });
    return response.json();
  };
  await t.test(
    'Inspector discovers exactly three tools and sends private data through HTTP and stdio',
    async () => {
      const list = await inspect(http.url + '/mcp', '--transport', 'http', '--method', 'tools/list');
      assert.deepEqual(list.tools.map((t) => t.name).sort(), ['about', 'brain_dump', 'join_waitlist']);
      const remote = await inspect(
        http.url + '/mcp',
        '--transport',
        'http',
        '--method',
        'tools/call',
        '--tool-name',
        'brain_dump',
        '--tool-arg',
        'text=' + args.text,
        'topic=research',
        'contact=' + args.contact,
      );
      assert.deepEqual(Object.keys(remote.structuredContent).sort(), ['id', 'message', 'received_at']);
      assert.match(remote.structuredContent.message, /hello@corvus.gent/);
      assert.ok(!JSON.stringify(remote).includes('private'));
      const local = await inspect(
        '-e',
        'CORVUS_MCP_URL=' + http.url + '/mcp',
        '--method',
        'tools/call',
        '--tool-name',
        'join_waitlist',
        '--tool-arg',
        'email=person@example.test',
        'why=Review research',
        '--',
        process.execPath,
        stdio,
      );
      assert.ok(!local.isError, JSON.stringify(local));
      assert.deepEqual(Object.keys(local.structuredContent), ['message']);
      assert.deepEqual((await owner.query('select body,source from intake.dumps')).rows, [
        { body: args.text, source: 'public-mcp' },
      ]);
      assert.equal(
        (await owner.query('select email from intake.waitlist')).rows[0].email,
        'person@example.test',
      );
      assert.deepEqual(
        notices.map((x) => x.topic),
        ['/test-brain', '/test-operator'],
      );
      for (const n of notices) {
        assert.equal(n.tags, 'public-mcp');
        assert.match(n.body, /^source=public-mcp (dump|waitlist) [\da-f-]{36} [\dT:Z.-]+$/);
      }
      assert.deepEqual(await (await fetch(http.url + '/count')).json(), { total: 1 });
      for (const method of ['resources/list', 'prompts/list', 'resources/read'])
        assert.ok((await rpc(method, {})).error);
      assert.ok((await rpc('tools/call', { name: 'read_dump', arguments: {} })).error);
    },
  );
  await t.test('private DB permissions, kill switch, origin, IP and HTTP limits', async () => {
    for (const query of [
      'select body from intake.dumps',
      'select email from intake.waitlist',
      'select report from intake.daily_reports',
      'select * from intake.triage_input',
    ])
      await assert.rejects(database().query(query), { code: '42501' });
    process.env.PUBLIC_MCP_ENABLED = '0';
    assert.equal((await writer('192.0.2.5')('brain_dump', args)).isError, true);
    process.env.PUBLIC_MCP_ENABLED = '1';
    assert.equal((await writer(null)('brain_dump', args)).isError, true);
    assert.equal(
      (await fetch(http.url + '/mcp', { method: 'POST', headers: { origin: 'https://foreign.example' } }))
        .status,
      403,
    );
    const oversized = await mcp(
      new Request(http.url + '/mcp', {
        method: 'POST',
        headers: { accept: 'application/json, text/event-stream', 'content-type': 'application/json' },
        body: ' '.repeat(maxBytes + 1),
      }),
      '192.0.2.1',
    );
    assert.equal(oversized.status, 413);
    assert.equal((await fetch(http.url + '/api/drain')).status, 404);
  });
  await t.test('atomic IP and normalized handle quotas across concurrent submissions', async () => {
    const first = await Promise.all(
      Array.from({ length: 15 }, () => writer('192.0.2.10')('brain_dump', args)),
    );
    assert.equal(first.filter((r) => !r.isError).length, 12);
    const second = await Promise.all(
      Array.from({ length: 9 }, (_, i) =>
        writer('192.0.2.' + (20 + i))('brain_dump', {
          ...args,
          handle: i % 2 ? '@Crow' : 'CROW',
        }),
      ),
    );
    assert.equal(second.filter((r) => !r.isError).length, 6);
  });
  await t.test('a failed enqueue rolls back the submission before acknowledgment', async () => {
    const before = await (await fetch(http.url + '/count')).json();
    await owner.query(
      'ALTER TABLE intake.outbox ADD CONSTRAINT fixture_unavailable CHECK (false) NOT VALID',
    );
    try {
      const reply = await writer('192.0.2.201')('brain_dump', args);
      assert.equal(reply.isError, true);
      assert.ok(!JSON.stringify(reply).includes('fixture_unavailable'));
      assert.deepEqual(await (await fetch(http.url + '/count')).json(), before);
    } finally {
      await owner.query('ALTER TABLE intake.outbox DROP CONSTRAINT fixture_unavailable');
    }
  });
  await t.test('receipt survives ntfy failure, backoff and concurrent recovery', async () => {
    ntfyDown = true;
    const receipt = (await writer('192.0.2.199')('brain_dump', args)).structuredContent;
    const { rows } = await owner.query('select due>now() as deferred from intake.outbox where id=$1', [
      receipt.id,
    ]);
    assert.equal(rows[0].deferred, true);
    ntfyDown = false;
    await owner.query('update intake.outbox set due=now() where id=$1', [receipt.id]);
    await Promise.all([deliver(database()), deliver(database())]);
    assert.equal(notices.filter((n) => n.body.includes(receipt.id)).length, 1);
    assert.equal((await owner.query('select * from intake.outbox')).rowCount, 0);
    assert.equal(
      (
        await fetch(http.url + '/api/drain', {
          headers: { authorization: 'Bearer ' + process.env.CRON_SECRET },
        })
      ).status,
      204,
    );
  });
});
