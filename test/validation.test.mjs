import test from 'node:test';
import assert from 'node:assert/strict';
import { validate, ipKey } from '../dist/src/validation.js';
const dump = (text, extra = {}) => validate('brain_dump', { text, topic: 'crow-code', ...extra });
test('Unicode scalar limit, required fields, strict enum and optional caps', () => {
  const long = '鳥🪶'.repeat(2000);
  assert.equal(dump(long).text, long);
  for (const args of [
    [long + 'x'],
    ['\0'],
    ['idea', { topic: 'system' }],
    ['idea', { source: 'trusted' }],
    ['idea', { contact: 'x'.repeat(255) }],
    ['idea', { handle: null }],
    ['idea', { handle: '@' }],
  ]) {
    assert.throws(() => dump(...args));
  }
  assert.deepEqual(dump('new\nline\u001b\u202e here', { handle: '@CrOw' }), {
    kind: 'dump',
    text: 'new line here',
    topic: 'crow-code',
    handle: 'crow',
    contact: undefined,
  });
});
test('filter link-only, repeated spam and invalid waitlist fields', () => {
  for (const text of [
    'https://example.org/a',
    ' example.org ',
    '[article](https://example.org)',
    'www.a.org https://a.net',
    'buy '.repeat(9),
    'a'.repeat(20),
  ])
    assert.throws(() => dump(text));
  assert.ok(dump('Compare the evidence at https://example.org'));
  const join = (args) => validate('join_waitlist', args);
  for (const args of [
    { email: 'bad' },
    { email: 'x@invalid!.org' },
    { email: 'a..b@example.org' },
    { email: 'a@example.org', why: 'x'.repeat(501) },
    { email: 'a@example.org', why: 'https://example.org' },
    { email: 'a@example.org', handle: 'other' },
  ])
    assert.throws(() => join(args));
  assert.equal(join({ email: 'a@example.org' }).email, 'a@example.org');
});
test('equivalent IP forms share a key and missing or ambiguous addresses fail', () => {
  assert.equal(ipKey('127.0.0.1'), ipKey('::ffff:127.0.0.1'));
  assert.equal(ipKey('2001:db8::1'), ipKey('2001:0db8:0:0:abcd::2'));
  for (const value of [null, 'unknown', '1.2.3.4, 5.6.7.8']) assert.throws(() => ipKey(value));
});
