import ipaddr from 'ipaddr.js';
import { topics } from './contract.js';

export class Invalid extends Error {}
export type Entry =
  | { kind: 'dump'; text: string; topic: string; handle?: string; contact?: string }
  | { kind: 'waitlist'; email: string; why?: string };

function field(value: unknown, max: number, optional = false): string | undefined {
  if (value === undefined && optional) return;
  if (typeof value !== 'string' || [...value].length > max) throw new Invalid('Invalid field or size.');
  const clean = value
    .normalize('NFC')
    .replace(/[\r\n\t]/g, ' ')
    .replace(/[\p{Cc}\p{Cf}\p{Cs}]/gu, '')
    .trim();
  if (!clean || [...clean].length > max) throw new Invalid('Empty or oversized field.');
  return clean;
}
function checkProse(text: string) {
  const links = /(?:[a-z][a-z\d+.-]*:\/\/|www\.)\S+|(?:[\p{L}\d-]+\.)+[\p{L}]{2,}(?:[/:?#]\S*)?/giu;
  const prose = text.replace(/\[[^\]]*\]\((?:https?:\/\/|www\.)[^)]+\)/giu, ' ').replace(links, '');
  const matches = text.match(links) ?? [];
  if (
    matches.length > 3 ||
    !/[\p{L}\p{N}]/u.test(prose) ||
    /(.)\1{15}/u.test(text) ||
    /(?:^|\s)(\S{2,})(?:\s+\1){6}(?:\s|$)/iu.test(text)
  )
    throw new Invalid('Include a substantive note with at most three links.');
}
export function validate(name: 'brain_dump' | 'join_waitlist', args: Record<string, unknown>): Entry {
  const allowed = name === 'brain_dump' ? ['text', 'topic', 'handle', 'contact'] : ['email', 'why'];
  if (Object.keys(args).some((k) => !allowed.includes(k))) throw new Invalid('Unexpected field.');
  if (name === 'brain_dump') {
    const text = field(args.text, 4000)!;
    const topic = field(args.topic, 16)!;
    if (!topics.includes(topic)) throw new Invalid('Unknown topic.');
    checkProse(text);
    const handle = field(args.handle, 64, true)?.normalize('NFKC').replace(/^@/, '').toLowerCase();
    if (handle !== undefined && !/^[a-z0-9][a-z0-9_.-]{0,63}$/.test(handle))
      throw new Invalid('Invalid handle.');
    return { kind: 'dump', text, topic, handle, contact: field(args.contact, 254, true) };
  }
  const email = field(args.email, 254)!;
  const [local, domain] = email.split('@');
  const label = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/i;
  if (
    email.split('@').length !== 2 ||
    !local ||
    local.length > 64 ||
    !/^[^\s@<>(),;:"\\[\]]+$/.test(local) ||
    local.startsWith('.') ||
    local.endsWith('.') ||
    local.includes('..') ||
    !domain.includes('.') ||
    !domain.split('.').every((part) => label.test(part))
  )
    throw new Invalid('Invalid email.');
  const why = field(args.why, 500, true);
  if (why) checkProse(why);
  return { kind: 'waitlist', email, why };
}
export function ipKey(value: string | null) {
  if (!value || !ipaddr.isValid(value) || value.includes('%')) throw new Error('Missing client address.');
  const address = ipaddr.process(value);
  // Group IPv6 privacy addresses from one /64. IPv4-mapped IPv6 shares its IPv4 key.
  return address.kind() === 'ipv6'
    ? address.toByteArray().slice(0, 8).join('.') + '/64'
    : address.toString();
}
