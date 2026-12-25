/**
 * The address of everything one can look at, in the part of the URL behind the hash, so that the back button works and a
 * sheet can be sent to somebody else:
 *
 *   #/                                 the title
 *   #/observe/a                        the Observatory of the world "a"
 *   #/observe/a/town/170?year=4816     a sheet in it, and the year of the map
 *   #/observe/a?year=4816&show=states  what the map shows
 */
import { signal } from '@preact/signals';
import type { Kind } from '../worker/queries/rich.ts';

export const LAYERS = ['languages', 'families', 'states', 'writing', 'faiths', 'population', 'trade', 'nothing'] as const;
export type Layer = (typeof LAYERS)[number];

/** Things that have a sheet. Names of others are text, not links. */
export const SHEETS = ['world', 'people', 'town', 'state', 'person', 'event', 'landmark', 'language', 'word', 'script', 'sign', 'document'] as const satisfies readonly Kind[];
export type SheetKind = (typeof SHEETS)[number];

export const hasSheet = (kind: string): kind is SheetKind => (SHEETS as readonly string[]).includes(kind);

export type Address =
  | { page: 'title' }
  | { page: 'observe'; seed: string; sheet?: { kind: SheetKind; id: number }; year?: number; show?: Layer };

export type Observing = Extract<Address, { page: 'observe' }>;

export function parse(hash: string): Address {
  const [path = '', query = ''] = hash.replace(/^#/, '').split('?');
  const [page, seed, kind, id] = path.split('/').filter(Boolean).map(decode);
  if (page !== 'observe' || !seed) return { page: 'title' };
  const q = new URLSearchParams(query);
  const out: Observing = { page: 'observe', seed };
  if (kind && hasSheet(kind)) {
    const n = Number(id ?? 0);
    if (Number.isInteger(n) && n >= 0) out.sheet = { kind, id: n };
  }
  const year = q.get('year');
  if (year !== null && /^-?\d+$/.test(year)) out.year = Number(year);
  const show = q.get('show');
  if (show && (LAYERS as readonly string[]).includes(show)) out.show = show as Layer;
  return out;
}

/** A seed is whatever somebody typed: half an escape in it must not break the page. */
function decode(s: string): string {
  try {
    return decodeURIComponent(s);
  } catch {
    return s;
  }
}

export function format(a: Address): string {
  if (a.page === 'title') return '#/';
  let path = `#/observe/${encodeURIComponent(a.seed)}`;
  if (a.sheet) path += a.sheet.kind === 'world' ? '/world' : `/${a.sheet.kind}/${a.sheet.id}`;
  const q = new URLSearchParams();
  if (a.year !== undefined) q.set('year', String(a.year));
  if (a.show && a.show !== 'languages') q.set('show', a.show);
  const query = q.toString();
  return query ? `${path}?${query}` : path;
}

export const address = signal<Address>(parse(typeof location === 'undefined' ? '' : location.hash));

/** Follow the address bar. Returns the way to stop. */
export function listen(): () => void {
  const follow = (): void => {
    address.value = parse(location.hash);
  };
  window.addEventListener('hashchange', follow);
  follow();
  return () => window.removeEventListener('hashchange', follow);
}

export function go(to: Address): void {
  const hash = format(to);
  if (hash !== location.hash) location.hash = hash;
}

/** Change the address without a new step in the history: for the year, which runs through a hundred values. */
export function amend(change: Partial<Observing>): void {
  const now = address.peek();
  if (now.page !== 'observe') return;
  const next = { ...now, ...change };
  history.replaceState(history.state, '', format(next));
  address.value = next;
}
