/**
 * A stage for the road. `pack` makes bytes that are quick to read, `crate` makes few of them: it takes a packed stage apart so
 * that it deflates to about half of what it would, and `uncrate` gives back exactly the same bytes. Nothing is left out and
 * nothing rounded. A crate is opened once before it is handed out, and what does not come back the same travels as it is.
 *
 * - The plain part is turned on its side: whatever stands at the same place in things of the same kind lies together, all
 *   years, then all names.
 * - Whole numbers are written as what is surprising about them (`HOW`), in the way that turns out smallest, and first all
 *   their lowest bytes, then all the next.
 * - The grid of a planet is the same in every world: it is worked out again.
 */
import { makeGrid } from '../planet/grid.ts';
import { ALIGN, KINDS, roomy, type Head, type Kind } from './pack.ts';

type Bytes = Uint8Array<ArrayBuffer>;

const through = async (bytes: Bytes, way: CompressionStream | DecompressionStream): Promise<Bytes> => new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(way)).arrayBuffer());
const deflate = (bytes: Bytes): Promise<Bytes> => through(bytes, new CompressionStream('deflate-raw'));

function together(parts: readonly Bytes[]): Bytes {
  const all = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) {
    all.set(p, at);
    at += p.length;
  }
  return all;
}

/** What has been written so far, or is being read, one thing after the other in the same order. */
class Pile {
  readonly parts: Bytes[] = [];
  private at = 0;
  private readonly bytes: Bytes;

  constructor(bytes: Bytes = new Uint8Array()) {
    this.bytes = bytes;
  }

  next(n: number): Bytes {
    return this.bytes.subarray(this.at, (this.at += n));
  }
}

// ---------------------------------------------------------------------------------------------------------------
// Whole numbers
// ---------------------------------------------------------------------------------------------------------------

/** What is written of a number: what it is above the lowest, above one before it, below the first that was never there yet, or below its own place. */
const HOW = ['above', 'step', 'peak', 'place'] as const;
/** In how many bytes each lies, how it was written, and the lowest of all or how far before it the other stands. */
type Run = [wide: number, how: number, by: number];

const fold = (d: number): number => (d << 1) ^ (d >> 31);
const unfold = (x: number): number => (x >>> 1) ^ -(x & 1);

function written(a: Int32Array, how: (typeof HOW)[number], by: number): Int32Array {
  const out = new Int32Array(a.length);
  let peak = -1;
  for (let i = 0; i < a.length; i++) {
    const x = a[i]!;
    if (how === 'above') out[i] = x - by;
    else if (how === 'step') out[i] = fold(x - (i >= by ? a[i - by]! : 0));
    else if (how === 'place') out[i] = fold(i - x);
    else {
      out[i] = fold(peak + 1 - x);
      if (x > peak) peak = x;
    }
  }
  return out;
}

/** Numbers as bytes, the lowest of all first. */
function planes(a: Int32Array): Bytes {
  let all = 0;
  for (const x of a) all |= x;
  const wide = all === 0 ? 0 : 4 - (Math.clz32(all) >> 3);
  const out = new Uint8Array(a.length * wide);
  for (let p = 0, at = 0; p < wide; p++) for (let i = 0; i < a.length; i++) out[at++] = a[i]! >>> (8 * p);
  return out;
}

async function putRun(a: Int32Array, pile: Pile, lags: readonly number[] = []): Promise<Run> {
  if (a.length === 0) return [0, 0, 0];
  let low = a[0]!;
  for (const x of a) if (x < low) low = x;
  const ways: [how: number, by: number][] = [[0, low], [1, 1], [2, 0], [3, 0], ...lags.map((n): [number, number] => [1, n])];
  let best: { run: Run; bytes: Bytes; weight: number } | undefined;
  for (const [how, by] of ways) {
    const bytes = planes(written(a, HOW[how]!, by));
    const weight = bytes.length === 0 ? 0 : (await deflate(bytes)).length;
    if (!best || weight < best.weight) best = { run: [bytes.length / a.length, how, by], bytes, weight };
    if (weight === 0) break;
  }
  pile.parts.push(best!.bytes);
  return best!.run;
}

function takeRun([wide, how, by]: Run, n: number, pile: Pile): Int32Array {
  const a = new Int32Array(n);
  const bytes = pile.next(n * wide);
  for (let p = 0, at = 0; p < wide; p++) for (let i = 0; i < n; i++) a[i]! |= bytes[at++]! << (8 * p);
  if (how === 0) for (let i = 0; i < n; i++) a[i]! += by;
  else if (how === 1) for (let i = 0; i < n; i++) a[i] = unfold(a[i]!) + (i >= by ? a[i - by]! : 0);
  else if (how === 2)
    for (let i = 0, peak = -1; i < n; i++) {
      a[i] = peak + 1 - unfold(a[i]!);
      if (a[i]! > peak) peak = a[i]!;
    }
  else for (let i = 0; i < n; i++) a[i] = i - unfold(a[i]!);
  return a;
}

// ---------------------------------------------------------------------------------------------------------------
// Text
// ---------------------------------------------------------------------------------------------------------------

/** The commonest letters, which take a byte each; how many letters there are; and how many of them are none of those. */
type Text = [common: string, n: number, rare: number];
const RARE = 255;

function putText(text: string, pile: Pile): Text {
  const count = new Map<number, number>();
  for (let i = 0; i < text.length; i++) count.set(text.charCodeAt(i), (count.get(text.charCodeAt(i)) ?? 0) + 1);
  const common = [...count].sort((a, b) => b[1] - a[1] || a[0] - b[0]).slice(0, RARE).map(([c]) => c);
  const code = new Map(common.map((c, i) => [c, i]));
  const bytes = new Uint8Array(text.length);
  const rare: number[] = [];
  for (let i = 0; i < text.length; i++) {
    const c = code.get(text.charCodeAt(i));
    bytes[i] = c ?? RARE;
    if (c === undefined) rare.push(text.charCodeAt(i));
  }
  pile.parts.push(bytes, new Uint8Array(Uint16Array.from(rare).buffer));
  return [String.fromCharCode(...common), text.length, rare.length];
}

function takeText([common, n, rare]: Text, pile: Pile): string {
  const code = Uint16Array.from({ length: RARE + 1 }, (_, i) => common.charCodeAt(i));
  const bytes = pile.next(n);
  const others = new Uint16Array(pile.next(rare * 2).slice().buffer);
  const letters = new Uint16Array(n);
  for (let i = 0, r = 0; i < n; i++) letters[i] = bytes[i] === RARE ? others[r++]! : code[bytes[i]!]!;
  let text = '';
  for (let i = 0; i < n; i += 8192) text += String.fromCharCode(...letters.subarray(i, i + 8192));
  return text;
}

// ---------------------------------------------------------------------------------------------------------------
// The plain part
// ---------------------------------------------------------------------------------------------------------------

/** All values that stand at the same place of things of the same kind. How many there are follows from the things they are in. */
interface Place {
  /** What there is among them, a letter for each: Number, String, List, Object, True, False, 0 for null. */
  kinds: string;
  /** Which of these each is, unless all are the same. */
  kind?: Run;
  /** Numbers: whole ones, tenths and hundredths and so on as whole ones, floats of 32 bits by their bits, others by the two halves of theirs. */
  whole?: Run;
  tens?: [digits: number, run: Run];
  float?: Run;
  double?: [Run, Run];
  /** Words: each different one once, and which of them each is unless none comes twice. */
  text?: Text;
  words?: number;
  word?: Run;
  /** Lists: all of one length with a place for every position, or how long each is and one place for whatever is in them. */
  row?: Place[];
  long?: Run;
  items?: Place;
  /** Objects: the keys that go together, which of these sets each has, and a place for every key (`keysOf`). */
  shapes?: string[][];
  shape?: Run;
  fields?: Place[];
}

const keysOf = (shapes: readonly string[][]): string[] => [...new Set(shapes.flat())];

const kindOf = (x: unknown): string => (typeof x === 'number' ? 'N' : typeof x === 'string' ? 'S' : x === null ? '0' : x === true ? 'T' : x === false ? 'F' : Array.isArray(x) ? 'L' : 'O');
/** Stands between two words, and in none of them. */
const BETWEEN = '\uffff';
/** Up to this length lists that are all equally long are looked at position by position. */
const ROW = 8;

const single = new Float32Array(1);
const singleBits = new Int32Array(single.buffer);

async function putNumbers(all: readonly number[], pile: Pile, to: Place): Promise<void> {
  const whole = (xs: readonly number[]): boolean => xs.every((x) => (x | 0) === x);
  if (whole(all)) {
    to.whole = await putRun(Int32Array.from(all), pile);
    return;
  }
  for (let digits = 1, ten = 10; digits <= 6; digits++, ten *= 10) {
    const up = all.map((x) => Math.round(x * ten));
    if (whole(up) && up.every((x, i) => x / ten === all[i])) {
      to.tens = [digits, await putRun(Int32Array.from(up), pile)];
      return;
    }
  }
  if (all.every((x) => Math.fround(x) === x)) {
    to.float = await putRun(Int32Array.from(all, (x) => ((single[0] = x), singleBits[0]!)), pile);
    return;
  }
  const halves = new Int32Array(Float64Array.from(all).buffer);
  to.double = [await putRun(halves.filter((_, i) => i % 2 === 1), pile), await putRun(halves.filter((_, i) => i % 2 === 0), pile)];
}

function takeNumbers(p: Place, n: number, pile: Pile): number[] {
  if (p.whole) return Array.from(takeRun(p.whole, n, pile));
  if (p.tens) {
    const ten = 10 ** p.tens[0];
    return Array.from(takeRun(p.tens[1], n, pile), (x) => x / ten);
  }
  if (p.float) return Array.from(new Float32Array(takeRun(p.float, n, pile).buffer));
  const high = takeRun(p.double![0], n, pile);
  const low = takeRun(p.double![1], n, pile);
  const halves = new Int32Array(2 * n);
  for (let i = 0; i < n; i++) {
    halves[2 * i] = low[i]!;
    halves[2 * i + 1] = high[i]!;
  }
  return Array.from(new Float64Array(halves.buffer));
}

async function putWords(all: readonly string[], pile: Pile, to: Place): Promise<void> {
  const words = new Map<string, number>();
  for (const w of all) if (!words.has(w)) words.set(w, words.size);
  const once = [...words.keys()];
  if (once.some((w) => w.includes(BETWEEN))) throw new Error('A word with a letter that is none');
  to.words = words.size;
  to.text = putText(once.join(BETWEEN), pile);
  if (words.size < all.length) to.word = await putRun(Int32Array.from(all, (w) => words.get(w)!), pile);
}

function takeWords(p: Place, n: number, pile: Pile): string[] {
  const words = takeText(p.text!, pile).split(BETWEEN);
  return p.word ? Array.from(takeRun(p.word, n, pile), (i) => words[i]!) : words;
}

async function putPlace(all: readonly unknown[], pile: Pile): Promise<Place> {
  const kinds = all.map(kindOf);
  const there = [...new Set(kinds)];
  const to: Place = { kinds: there.join('') };
  if (there.length > 1) to.kind = await putRun(Int32Array.from(kinds, (k) => there.indexOf(k)), pile);
  const of = <T>(kind: string): T[] => (there.length > 1 ? all.filter((_, i) => kinds[i] === kind) : all) as T[];
  for (const kind of there) {
    if (kind === 'N') await putNumbers(of(kind), pile, to);
    else if (kind === 'S') await putWords(of(kind), pile, to);
    else if (kind === 'L') {
      const lists = of<unknown[]>(kind);
      const long = lists[0]!.length;
      if (lists.length > 1 && long > 0 && long <= ROW && lists.every((l) => l.length === long)) {
        to.row = [];
        for (let i = 0; i < long; i++) to.row.push(await putPlace(lists.map((l) => l[i]), pile));
      } else {
        to.long = await putRun(Int32Array.from(lists, (l) => l.length), pile);
        to.items = await putPlace(lists.flat(1), pile);
      }
    } else if (kind === 'O') {
      const things = of<Record<string, unknown>>(kind);
      const shapes = new Map<string, number>();
      const which = Int32Array.from(things, (o) => {
        const keys = JSON.stringify(Object.keys(o));
        if (!shapes.has(keys)) shapes.set(keys, shapes.size);
        return shapes.get(keys)!;
      });
      to.shapes = [...shapes.keys()].map((k) => JSON.parse(k) as string[]);
      if (shapes.size > 1) to.shape = await putRun(which, pile);
      to.fields = [];
      for (const key of keysOf(to.shapes)) to.fields.push(await putPlace(things.filter((o) => Object.hasOwn(o, key)).map((o) => o[key]), pile));
    }
  }
  return to;
}

function takePlace(p: Place, n: number, pile: Pile): unknown[] {
  const kind = p.kind && takeRun(p.kind, n, pile);
  const count = new Int32Array(p.kinds.length);
  if (kind) for (const k of kind) count[k]!++;
  else count[0] = n;
  const lists = [...p.kinds].map((k, i) => {
    const m = count[i]!;
    switch (k) {
      case 'N':
        return takeNumbers(p, m, pile);
      case 'S':
        return takeWords(p, m, pile);
      case 'L':
        return takeLists(p, m, pile);
      case 'O':
        return takeThings(p, m, pile);
      default:
        return new Array<unknown>(m).fill(k === 'T' ? true : k === 'F' ? false : null);
    }
  });
  if (!kind) return lists[0] ?? [];
  const next = new Int32Array(lists.length);
  return Array.from(kind, (k) => lists[k]![next[k]!++]);
}

function takeLists(p: Place, n: number, pile: Pile): unknown[][] {
  if (p.row) {
    const row = p.row.map((q) => takePlace(q, n, pile));
    return Array.from({ length: n }, (_, i) => row.map((c) => c[i]));
  }
  const long = takeRun(p.long!, n, pile);
  const items = takePlace(p.items!, long.reduce((s, l) => s + l, 0), pile);
  let at = 0;
  return Array.from(long, (l) => items.slice(at, (at += l)));
}

function takeThings(p: Place, n: number, pile: Pile): object[] {
  const shapes = p.shapes!;
  const shape = p.shape && takeRun(p.shape, n, pile);
  const count = new Int32Array(shapes.length);
  if (shape) for (const s of shape) count[s]!++;
  else count[0] = n;
  const keys = keysOf(shapes);
  const lists = keys.map((key, k) => takePlace(p.fields![k]!, shapes.reduce((m, s, i) => m + (s.includes(key) ? count[i]! : 0), 0), pile));
  const sets = shapes.map((s) => s.map((key) => keys.indexOf(key)));
  const next = new Int32Array(keys.length);
  const things = new Array<object>(n);
  for (let i = 0; i < n; i++) {
    const s = shape ? shape[i]! : 0;
    const names = shapes[s]!;
    const from = sets[s]!;
    const o: Record<string, unknown> = {};
    for (let j = 0; j < names.length; j++) o[names[j]!] = lists[from[j]!]![next[from[j]!]!++];
    things[i] = o;
  }
  return things;
}

// ---------------------------------------------------------------------------------------------------------------
// Columns
// ---------------------------------------------------------------------------------------------------------------

/** Columns that stand at the same place of things of the same kind, as one: how many numbers go together in them, and a run for each of these. */
type Block = 'grid' | [stride: number, ...runs: Run[]];

const WIDE = (kind: Kind): number => KINDS[kind].BYTES_PER_ELEMENT;

function blocksOf(columns: Head['columns']): Head['columns'][] {
  const blocks = new Map<string, Head['columns']>();
  for (const c of columns) {
    const name = `${c[1]} ${c[0].map((p) => (typeof p === 'number' ? '' : p)).join('/')}`;
    if (!blocks.has(name)) blocks.set(name, []);
    blocks.get(name)!.push(c);
  }
  return [...blocks.values()];
}

/** The columns of a grid as they come out for this planet. */
function gridOf(head: Head): Record<string, ArrayBufferView> | undefined {
  const g = (head.value as { grid?: { freq?: unknown; radiusKm?: unknown } } | null)?.grid;
  return typeof g?.freq === 'number' && typeof g.radiusKm === 'number' && g.freq <= 256 ? (makeGrid(g.freq, g.radiusKm) as unknown as Record<string, ArrayBufferView>) : undefined;
}

const bytesOf = (v: ArrayBufferView): Bytes => new Uint8Array(v.buffer as ArrayBuffer, v.byteOffset, v.byteLength);
const same = (a: Bytes, b: Bytes): boolean => a.length === b.length && a.every((x, i) => x === b[i]);

/** The numbers of a column as whole ones: small kinds by their value, the others by their bits. */
const wholes = (kind: Kind, buffer: ArrayBuffer, at: number, length: number): Int32Array =>
  WIDE(kind) < 4 ? Int32Array.from(new KINDS[kind](buffer, at, length)) : new Int32Array(buffer, at, (length * WIDE(kind)) / 4);

async function putBlock(block: Head['columns'], bytes: Bytes, start: number, grid: Record<string, ArrayBufferView> | undefined, pile: Pile): Promise<Block> {
  const [path, kind, at, length] = block[0]!;
  const known = path.length === 2 && path[0] === 'grid' ? grid?.[path[1]!] : undefined;
  if (known && same(bytesOf(known), bytes.subarray(start + at, start + at + length * WIDE(kind)))) return 'grid';
  const parts = block.map(([, k, from, n]) => wholes(k, bytes.buffer, start + from, n));
  const all = new Int32Array(parts.reduce((n, p) => n + p.length, 0));
  let next = 0;
  for (const p of parts) {
    all.set(p, next);
    next += p.length;
  }
  const lags = parts.length > 1 && parts.every((p) => p.length === parts[0]!.length) ? [parts[0]!.length] : [];
  const apart = (a: Int32Array, stride: number): Int32Array[] => Array.from({ length: stride }, (_, j) => a.filter((_, i) => i % stride === j));
  let stride = 1;
  let least = Infinity;
  const sample = all.subarray(0, 40_320);
  for (let s = 1; s <= 8; s++) {
    if (parts.some((p) => p.length % s !== 0)) continue;
    const trial = new Pile();
    for (const a of apart(sample, s)) await putRun(a, trial);
    const weight = (await Promise.all(trial.parts.map(deflate))).reduce((n, p) => n + p.length, 0);
    if (weight < least * 0.98) [stride, least] = [s, weight];
  }
  const runs: Run[] = [];
  for (const a of apart(all, stride)) runs.push(await putRun(a, pile, lags.filter((n) => n % stride === 0).map((n) => n / stride)));
  return [stride, ...runs];
}

function takeBlock(b: Block, block: Head['columns'], bytes: Bytes, start: number, grid: Record<string, ArrayBufferView> | undefined, pile: Pile): void {
  if (b === 'grid') {
    bytes.set(bytesOf(grid![block[0]![0][1]!]!), start + block[0]![2]);
    return;
  }
  const [stride, ...runs] = b;
  const all = block.reduce((n, [, kind, , length]) => n + length * Math.max(1, WIDE(kind) / 4), 0);
  const parts = runs.map((r) => takeRun(r, all / stride, pile));
  let row = 0;
  for (const [, kind, at, length] of block) {
    const to = WIDE(kind) < 4 ? new KINDS[kind](bytes.buffer, start + at, length) : new Int32Array(bytes.buffer, start + at, (length * WIDE(kind)) / 4);
    if (stride === 1) to.set(parts[0]!.subarray(row, (row += to.length)));
    else for (let i = 0; i < to.length; row++) for (let j = 0; j < stride; j++) to[i++] = parts[j]![row]!;
  }
}

// ---------------------------------------------------------------------------------------------------------------
// A crate
// ---------------------------------------------------------------------------------------------------------------

/** What lies on top of a crate. Without a plan everything below is as it was. */
interface Bill {
  size: number;
  plan?: { head: Place; blocks: Block[] };
}

const text = new TextEncoder();
const reader = new TextDecoder();

const closed = (bill: Bill, parts: readonly Bytes[]): Promise<Bytes> => {
  const top = text.encode(JSON.stringify(bill));
  return deflate(together([new Uint8Array(Uint32Array.of(top.length).buffer), top, ...parts]));
};

/** The crate of a packed stage, or of any other bytes. This takes some seconds: it tries many ways. */
export async function crate(packed: Uint8Array): Promise<Bytes> {
  const bytes = new Uint8Array(packed);
  const plain = (): Promise<Bytes> => closed({ size: bytes.length }, [bytes]);
  try {
    const size = new DataView(bytes.buffer).getUint32(0, true);
    const start = roomy(ALIGN + size);
    if (start > bytes.length) return await plain();
    const head = JSON.parse(reader.decode(bytes.subarray(ALIGN, ALIGN + size))) as Head;
    const pile = new Pile();
    const place = await putPlace([head], pile);
    const grid = gridOf(head);
    const blocks: Block[] = [];
    for (const block of blocksOf(head.columns)) blocks.push(await putBlock(block, bytes, start, grid, pile));
    const done = await closed({ size: bytes.length, plan: { head: place, blocks } }, pile.parts);
    if (same(await uncrate(done), bytes)) return done;
  } catch {
    // No packed stage, or something in it for which there is no place here.
  }
  return plain();
}

/** The bytes from which the crate was made. */
export async function uncrate(crated: Uint8Array): Promise<Bytes> {
  const all = await through(new Uint8Array(crated), new DecompressionStream('deflate-raw'));
  const top = new DataView(all.buffer).getUint32(0, true);
  const { size, plan } = JSON.parse(reader.decode(all.subarray(4, 4 + top))) as Bill;
  if (!plan) return all.slice(4 + top);
  const pile = new Pile(all.subarray(4 + top));
  const head = takePlace(plan.head, 1, pile)[0] as Head;
  const plain = text.encode(JSON.stringify(head));
  const bytes = new Uint8Array(size);
  new DataView(bytes.buffer).setUint32(0, plain.length, true);
  bytes.set(plain, ALIGN);
  const start = roomy(ALIGN + plain.length);
  const grid = plan.blocks.includes('grid') ? gridOf(head) : undefined;
  blocksOf(head.columns).forEach((block, i) => takeBlock(plan.blocks[i]!, block, bytes, start, grid, pile));
  return bytes;
}
