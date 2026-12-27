/**
 * The address of everything one can look at, in the part of the URL behind the hash, so that the back button works and a
 * sheet can be sent to somebody else:
 *
 *   #/                                 the title
 *   #/observe/a                        the Observatory of the world "a"
 *   #/observe/a/town/170?year=4816     a sheet in it, and the year of the map
 *   #/observe/a?year=4816&show=states  what the map shows
 *   #/observe/a/river/language/44      the river of languages in the place of the globe, and a sheet beside it
 *   #/observe/a/river?say=wolf         the word that the hand shows in it
 *   #/dig/a/country                    the expedition into the same world: the map
 *   #/dig/a/mound/6?line=r34           a mound by its number on the map, and the row or column its section runs along
 *   #/dig/a/desk/piece/12?game=2       a piece on the desk, in the second game begun in this world
 *   #/dig/a/house?from=a-2-winter      while working on the interface: a game out of `out/dev/a-2-winter.json`
 */
import { signal } from '@preact/signals';
import type { Kind } from '../worker/queries/rich.ts';

export const LAYERS = ['languages', 'families', 'states', 'writing', 'faiths', 'population', 'trade', 'nothing'] as const;
export type Layer = (typeof LAYERS)[number];

/** Things that have a sheet. Names of others are text, not links. */
export const SHEETS = ['world', 'people', 'town', 'state', 'person', 'war', 'god', 'event', 'landmark', 'language', 'law', 'word', 'script', 'sign', 'document'] as const satisfies readonly Kind[];
export type SheetKind = (typeof SHEETS)[number];

export const hasSheet = (kind: string): kind is SheetKind => (SHEETS as readonly string[]).includes(kind);

/** The pages of an expedition. Which of them exist depends on the season: `src/ui/expedition/frame.tsx`. */
export const DIG_PLACES = ['country', 'mound', 'desk', 'house', 'letters', 'questions', 'end'] as const;
export type DigPlace = (typeof DIG_PLACES)[number];

/** A line across a plan, along which a section is drawn: a row, looking north, or a column, looking west. Counted from 0. */
export interface Line {
  along: 'row' | 'column';
  at: number;
}

export interface Digging {
  page: 'dig';
  seed: string;
  place: DigPlace;
  /** Number of the mound on the map, for `mound`. */
  mound?: number;
  /** What lies on the desk: `piece/12`, `sign/7`, `word/3.4.5`; whatever follows the place and is not a mound. */
  thing?: string[];
  /** Which of the games begun in this world, when it is not the one played last. */
  game?: number;
  line?: Line;
  /** The square one points at, as `y * w + x`. */
  square?: number;
  /** A game prepared on the command line, by the name of its file: see `openPrepared` in `src/ui/expedition/play.ts`. */
  from?: string;
}

export interface Observing {
  page: 'observe';
  seed: string;
  /** What lies there in the place of the globe. */
  on?: 'river';
  sheet?: { kind: SheetKind; id: number };
  year?: number;
  show?: Layer;
  /** The meaning whose words the hand shows on the river. */
  say?: string;
  /** The part of the sheet that somebody has come for, as `partOf` writes its heading. */
  part?: string;
}

/** A heading as it stands in an address: "The row of signs, still said" is `the-row-of-signs-still-said`. */
export const partOf = (head: string): string => head.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

export type Address = { page: 'title' } | Digging | Observing;

/** What has its place in the river. For everything else one goes back to the globe, where it can be seen. */
const FLOATS: ReadonlySet<SheetKind> = new Set(['world', 'language', 'law', 'word', 'script', 'sign', 'document']);

/** The sheet about a thing, with whatever lies beside it left as it is. */
export function toSheet(a: Observing, kind: SheetKind, id: number, year = a.year): Observing {
  const { on, say, part: _, ...rest } = a;
  const beside = on && FLOATS.has(kind) ? { on, ...(say ? { say } : {}) } : {};
  return { ...rest, ...beside, sheet: { kind, id }, ...(year !== undefined ? { year } : {}) };
}

/** What lies under a sheet when it is taken away. */
export function withoutSheet(a: Observing, year = a.year): Observing {
  const { sheet: _, part: __, ...rest } = a;
  return { ...rest, ...(year !== undefined ? { year } : {}) };
}

export function parse(hash: string): Address {
  const [path = '', query = ''] = hash.replace(/^#/, '').split('?');
  const [page, seed, ...rest] = path.split('/').filter(Boolean).map(decode);
  if (page === 'dig' && seed) return digging(seed, rest[0], rest.slice(1), new URLSearchParams(query));
  if (page !== 'observe' || !seed) return { page: 'title' };
  const q = new URLSearchParams(query);
  const out: Observing = { page: 'observe', seed };
  if (rest[0] === 'river') {
    out.on = 'river';
    rest.shift();
  }
  const [kind, id] = rest;
  if (kind && hasSheet(kind)) {
    const n = Number(id ?? 0);
    if (Number.isInteger(n) && n >= 0) out.sheet = { kind, id: n };
  }
  const year = q.get('year');
  if (year !== null && /^-?\d+$/.test(year)) out.year = Number(year);
  const show = q.get('show');
  if (show && (LAYERS as readonly string[]).includes(show)) out.show = show as Layer;
  const say = q.get('say');
  if (say) out.say = say;
  const part = q.get('part');
  if (out.sheet && part && partOf(part) === part) out.part = part;
  return out;
}

const whole = (s: string | null | undefined): number | undefined => (s !== null && s !== undefined && /^\d+$/.test(s) ? Number(s) : undefined);

function digging(seed: string, place: string | undefined, rest: string[], q: URLSearchParams): Digging {
  const out: Digging = { page: 'dig', seed, place: 'country' };
  if (place && (DIG_PLACES as readonly string[]).includes(place)) out.place = place as DigPlace;
  if (out.place === 'mound') {
    const no = whole(rest[0]);
    // A mound without a number is no place: the map shows them all.
    if (no === undefined || no < 1) out.place = 'country';
    else out.mound = no;
  } else if (rest.length > 0) out.thing = rest;
  const game = whole(q.get('game'));
  if (game !== undefined) out.game = game;
  const line = /^([rc])(\d+)$/.exec(q.get('line') ?? '');
  if (line) out.line = { along: line[1] === 'r' ? 'row' : 'column', at: Number(line[2]) };
  const square = whole(q.get('square'));
  if (square !== undefined) out.square = square;
  const from = q.get('from');
  if (from && /^[\w-]+$/.test(from)) out.from = from;
  return out;
}

function formatDig(a: Digging): string {
  const parts = ['#', 'dig', encodeURIComponent(a.seed), a.place];
  if (a.place === 'mound') parts.push(String(a.mound ?? 1));
  else parts.push(...(a.thing ?? []).map(encodeURIComponent));
  const q = new URLSearchParams();
  if (a.game !== undefined) q.set('game', String(a.game));
  if (a.line) q.set('line', `${a.line.along === 'row' ? 'r' : 'c'}${a.line.at}`);
  if (a.square !== undefined) q.set('square', String(a.square));
  if (a.from !== undefined) q.set('from', a.from);
  const query = q.toString();
  return parts.join('/') + (query ? `?${query}` : '');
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
  if (a.page === 'dig') return formatDig(a);
  let path = `#/observe/${encodeURIComponent(a.seed)}${a.on ? `/${a.on}` : ''}`;
  if (a.sheet) path += a.sheet.kind === 'world' ? '/world' : `/${a.sheet.kind}/${a.sheet.id}`;
  const q = new URLSearchParams();
  if (a.year !== undefined) q.set('year', String(a.year));
  if (a.show && a.show !== 'languages') q.set('show', a.show);
  if (a.say && a.on === 'river') q.set('say', a.say);
  if (a.sheet && a.part) q.set('part', a.part);
  const query = q.toString();
  return query ? `${path}?${query}` : path;
}

/**
 * Where one is, as this page knows it. The address bar repeats it, so that back, forward and a link sent to somebody work; but
 * the page may lie in a frame whose address must not change, and then it goes on without the bar.
 */
let here = typeof location === 'undefined' ? '' : location.hash;
export const address = signal<Address>(parse(here));

/** The address in writing, to come back to. */
export const hereNow = (): string => here;

/** Go to an address in writing: a new step in the history. */
export function travel(hash: string): void {
  if (hash === here) return;
  here = hash;
  address.value = parse(hash);
  try {
    location.hash = hash;
  } catch {
    // The frame keeps its address.
  }
}

/** Follow the address bar, and every link that leads somewhere in this page. Returns the way to stop. */
export function listen(): () => void {
  const follow = (): void => {
    if (location.hash === here) return;
    here = location.hash;
    address.value = parse(here);
  };
  // A frame made from a text resolves "#/..." against the page around it, and a click would load that page into the frame.
  const click = (e: MouseEvent): void => {
    if (e.defaultPrevented || e.button !== 0 || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
    const to = (e.target as Element | null)?.closest?.('a[href^="#"]')?.getAttribute('href');
    if (!to) return;
    e.preventDefault();
    travel(to);
  };
  window.addEventListener('hashchange', follow);
  document.addEventListener('click', click);
  follow();
  return () => {
    window.removeEventListener('hashchange', follow);
    document.removeEventListener('click', click);
  };
}

export const go = (to: Address): void => travel(format(to));

/** Change the address without a new step in the history: for the year, which runs through a hundred values. */
export function amend(change: Partial<Observing>): void {
  const now = address.peek();
  if (now.page === 'observe') replace({ ...now, ...change });
}

/** The same in an expedition: for the square one points at, and the line of the section. */
export function point(change: Partial<Omit<Digging, 'page' | 'seed'>>): void {
  const now = address.peek();
  if (now.page === 'dig') replace({ ...now, ...change });
}

function replace(next: Address): void {
  here = format(next);
  address.value = next;
  try {
    history.replaceState(history.state, '', here);
  } catch {
    // The frame keeps its address.
  }
}
