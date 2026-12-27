/**
 * The student's sign list: which of these drawings are the same sign?
 *
 * Done as it is done at a desk.
 *  1. A hand makes the same sign in nearly the same way every time, so the signs of one text are put together first.
 *  2. The longest text is laid down as the first standard. Another text is compared with it as a whole: its hand leans or is
 *     broad in all its signs alike, which is measured on the signs that are sure and taken off the rest, and no two signs of
 *     one text can be the same sign of the standard. Texts that agree well are added first, and with them the standard learns
 *     how else a sign may look, so that shapes which drifted over centuries are followed from one text to the next.
 *  3. Texts that agree with no standard found the next one: another script, or the same script in another ductus, as ink on
 *     leaves looks beside wedges in clay. Whether two of these are one script shapes cannot tell; words can (`concord.ts`).
 *     What sits on another sign, as a vowel over a letter, is compared only with what sits there too.
 *  4. What is worn is sorted last, among the signs one expects there. A piece on which nothing is whole goes to the standard
 *     in which most of what is left of it finds a sign that nothing else looks like.
 */
import { lay, likely, PLAIN, shapeOf, undo, Bearing, blend, type Manner, type Shape } from './shape.ts';
import { seatsIn } from './texts.ts';
import type { Evidence, SignList, SignType, SpecimenId, TypeId } from './types.ts';

/** Nats per stroke: up to here two drawings of one hand in one text are one sign. */
const SAME_HAND = 1.5;
/** Up to here two hands may mean the same sign, when it is the best match on both sides. */
const SAME_SIGN = 1.9;
/** So well do signs agree that need no second look. */
const SURE = 1.25;
/** From here on a drawing is a variant of its own. */
const VARIANT = 1.15;
/** Share of the signs of a text that must be found in a standard for the text to be written in it. */
const AT_HOME = 0.5;
/** A specimen that has lost nothing, one that can still be sorted, and one that says to which script a piece belongs. */
const WHOLE = 0.95;
const LEGIBLE = 0.45;
const TELLING = 0.5;
/** So many telling drawings of a worn piece must find their sign, and this share of them. */
const FEWEST = 4;
const FOUND = 0.2;

interface Group {
  text: number;
  members: SpecimenId[];
  shape: Shape;
}

interface Sheet {
  id: number;
  piece: number;
  block: number;
  groups: number[];
  manner: Manner;
  /** The groups without the manner of the hand. */
  plain: Shape[];
}

interface Variant {
  shape: Shape;
  n: number;
  /** The only text it is known from, or -1. */
  only: number;
}

interface Kind {
  variants: Variant[];
  groups: number[];
}

/** A ductus: the signs of texts that look alike. */
interface Standard {
  kinds: Kind[];
  sheets: number[];
}

export interface SortOptions {
  sameHand?: number;
  sameSign?: number;
  /** The list as it was before the last pieces came: its types keep their numbers. */
  before?: SignList;
  /** Called now and then with the share of the work that is done; returns false to stop where one is. */
  report?: (done: number) => boolean | void;
}

const apart = (a: Shape, b: Shape, limit: number): number => {
  const n = Math.max(a.n, b.n, 1);
  return a.seat === b.seat && likely(a, b, limit) ? lay(a, b, limit * n).cost / n : 9;
};

export function sortSigns(e: Evidence, o: SortOptions = {}): SignList {
  const { sameHand = SAME_HAND, sameSign = SAME_SIGN, report } = o;
  const shapes: (Shape | undefined)[] = e.specimens.map((s) => (s.legibility >= LEGIBLE && s.glyph.strokes.length > 0 ? shapeOf(s.glyph) : undefined));
  const groups: Group[] = [];
  const sheets: Sheet[] = [];
  const worn: { id: SpecimenId; sheet: number }[] = [];
  for (const p of e.pieces)
    p.blocks.forEach((b, block) => {
      const sheet: Sheet = { id: sheets.length, piece: p.id, block, groups: [], manner: PLAIN, plain: [] };
      sheets.push(sheet);
      for (const [id, seat] of seatsIn(e, b)) if (shapes[id]) shapes[id].seat = seat;
      for (const line of b.lines)
        for (const id of line) {
          const s = shapes[id];
          if (!s) continue;
          if (e.specimens[id]!.legibility < WHOLE) {
            worn.push({ id, sheet: sheet.id });
            continue;
          }
          let best = -1;
          let d = sameHand;
          for (const g of sheet.groups) {
            const x = apart(s, groups[g]!.shape, d);
            if (x < d) [best, d] = [g, x];
          }
          if (best < 0) {
            sheet.groups.push(groups.length);
            groups.push({ text: sheet.id, members: [id], shape: s });
          } else {
            const g = groups[best]!;
            if (g.members.length < 6) g.shape = blend(g.shape, s, g.members.length);
            g.members.push(id);
          }
        }
      sheet.plain = sheet.groups.map((g) => groups[g]!.shape);
    });

  // Standard after standard.
  const standards: Standard[] = [];
  let left = sheets.filter((s) => s.groups.length > 0).sort((a, b) => b.groups.length - a.groups.length || a.id - b.id);
  const small: Sheet[] = [];
  const total = left.length;
  while (left.length > 0) {
    const first = left[0]!;
    if (first.groups.length < 5) {
      small.push(...left);
      break;
    }
    const std: Standard = { kinds: [], sheets: [] };
    standards.push(std);
    settle(std, first, groups, new Map());
    left = left.slice(1);
    /** What came of the last look at a text, and how many drawings the standard had then. */
    const looked = new Map<Sheet, { m: Match; size: number }>();
    for (;;) {
      if (report?.((0.7 * (total - left.length)) / total) === false) break;
      const size = std.kinds.reduce((n, k) => n + k.variants.length, 0);
      let best = 0;
      for (const s of left) {
        const was = looked.get(s);
        // What did not fit at all is asked again only when the standard has learnt a good deal.
        if (!was || size > was.size * (was.m.share < 0.25 ? 1.6 : 1.12)) looked.set(s, { m: match(std, s, groups, sameSign), size });
        best = Math.max(best, looked.get(s)!.m.share);
      }
      if (best < AT_HOME) break;
      // Those that agree best first; the rest is asked again when these have taught the standard something.
      const bar = Math.max(AT_HOME, best - 0.2);
      const taken = left.filter((s) => looked.get(s)!.m.share >= bar);
      for (const s of taken) {
        // Asked once more if others have been let in since: they may have brought the signs it lacks.
        const { m } = looked.get(s)!;
        settle(std, s, groups, taken.length > 1 && s !== taken[0] ? match(std, s, groups, sameSign, -1, m).to : m.to);
      }
      const gone = new Set(taken);
      left = left.filter((s) => !gone.has(s));
    }
  }
  // Again from the beginning, now that every sign has been seen by many hands.
  for (const std of standards)
    for (let round = 0; round < 2; round++) {
      report?.(0.7 + 0.1 * round);
      revise(std, sheets, groups, sameSign);
      std.kinds = join(std.kinds, groups, sheets.length);
    }
  // Labels and scraps go where most of their signs are at home.
  for (const s of small) {
    let best: { std: Standard; m: Match } | undefined;
    for (const std of standards) {
      const m = match(std, s, groups, sameSign);
      if (!best || m.share > best.m.share + 1e-9) best = { std, m };
    }
    if (!best || best.m.share < 0.34) standards.push((best = { std: { kinds: [], sheets: [] }, m: { share: 0, to: new Map(), manner: PLAIN } }).std);
    settle(best.std, s, groups, best.m.to);
  }
  report?.(0.9);

  // Types, in the order of discovery.
  const typeOf = new Int32Array(e.specimens.length).fill(-1);
  const kinds = standards.flatMap((std, k) => std.kinds.filter((x) => x.groups.length > 0).map((kind) => ({ kind, k, members: kind.groups.flatMap((g) => groups[g]!.members) })));
  kinds.forEach(({ members }, t) => members.forEach((m) => (typeOf[m] = t)));
  const home = new Int32Array(sheets.length).fill(-1);
  standards.forEach((std, k) => std.sheets.forEach((s) => (home[s] = k)));
  placeWorn(worn, shapes, sheets, home, standards, e);
  sortWorn(worn, shapes, sheets, home, kinds, typeOf, e);
  return named(e, kinds, typeOf, home, sheets, shapes, groups, o.before);
}

interface Match {
  /** Share of the signs of the text that are found in the standard. */
  share: number;
  /** Groups to kinds, with what the match costs. */
  to: Map<number, { kind: number; cost: number }>;
  manner: Manner;
}

/** A text beside a standard, as a whole. Leaves the text's manner and plain shapes as they fit this standard. */
function match(std: Standard, s: Sheet, groups: readonly Group[], limit: number, own = -1, before?: { manner: Manner }): Match {
  const G = s.groups.length, K = std.kinds.length;
  let manner: Manner = before?.manner ?? PLAIN;
  let to: Match['to'] = new Map();
  const cost = new Float32Array(G * K);
  const which = new Int32Array(G * K);
  for (let round = before ? 2 : 0; round < 4; round++) {
    const wide = round === 0 ? 3.4 : round === 1 ? 2.6 : limit;
    for (let g = 0; g < G; g++) {
      const a = groups[s.groups[g]!]!.shape;
      const plain = undo(a, manner);
      s.plain[g] = plain;
      for (let k = 0; k < K; k++) {
        // What lay far off with a wider measure is not looked at again.
        if (round > (before ? 2 : 1) && cost[g * K + k]! > 3) continue;
        let best = 9;
        const vs = std.kinds[k]!.variants;
        for (let v = 0; v < vs.length; v++) {
          if (own >= 0 && vs[v]!.only === own) continue;
          const x = apart(plain, vs[v]!.shape, Math.min(best, wide + 0.6));
          if (x < best) [best, which[g * K + k]] = [x, v];
        }
        cost[g * K + k] = best;
      }
    }
    to = pairUp(cost, G, K, wide, round < 2);
    if (round === 3) break;
    const b = new Bearing();
    for (const [g, { kind, cost: c }] of to) b.add(groups[s.groups[g]!]!.shape, std.kinds[kind]!.variants[which[g * K + kind]!]!.shape, 1 / (0.6 + c));
    manner = b.manner();
  }
  s.manner = manner;
  let sure = 0;
  let weight = 0;
  for (let g = 0; g < G; g++) {
    // A single stroke agrees with anything.
    const w = Math.min(3, groups[s.groups[g]!]!.shape.n);
    weight += w;
    const c = to.get(g)?.cost;
    if (c !== undefined) sure += w * Math.min(1, Math.max(0, (limit + 0.35 - c) / (limit + 0.35 - SURE)));
  }
  return { share: weight > 0 ? sure / weight : 0, to: new Map([...to].map(([g, x]) => [s.groups[g]!, x])), manner };
}

/** The best pairs first, each side once; with `margin` only those that have no rival. */
function pairUp(cost: Float32Array, G: number, K: number, limit: number, margin: boolean): Map<number, { kind: number; cost: number }> {
  const list: { g: number; k: number; c: number }[] = [];
  const second = new Float32Array(G).fill(9), first = new Float32Array(G).fill(9);
  for (let g = 0; g < G; g++)
    for (let k = 0; k < K; k++) {
      const c = cost[g * K + k]!;
      if (c < first[g]!) [second[g], first[g]] = [first[g]!, c];
      else if (c < second[g]!) second[g] = c;
      if (c < limit) list.push({ g, k, c });
    }
  list.sort((a, b) => a.c - b.c || a.g - b.g || a.k - b.k);
  const out = new Map<number, { kind: number; cost: number }>();
  const taken = new Set<number>();
  for (const { g, k, c } of list) {
    if (out.has(g) || taken.has(k)) continue;
    if (margin && c > 0.75 * second[g]! && c > 0.6) continue;
    out.set(g, { kind: k, cost: c });
    taken.add(k);
  }
  return out;
}

/** Takes a text into a standard. */
function settle(std: Standard, s: Sheet, groups: readonly Group[], to: Match['to']): void {
  std.sheets.push(s.id);
  s.groups.forEach((g, i) => {
    const m = to.get(g);
    const plain = s.plain[i]!;
    if (!m) std.kinds.push({ variants: [{ shape: plain, n: 1, only: s.id }], groups: [g] });
    else {
      const kind = std.kinds[m.kind]!;
      kind.groups.push(g);
      learn(kind, plain, s.id);
    }
  });
}

/** One more drawing of a kind: like one that is known, or a variant. */
function learn(kind: Kind, plain: Shape, text: number): void {
  let best = -1;
  let d = VARIANT;
  kind.variants.forEach((v, i) => {
    const x = apart(plain, v.shape, d);
    if (x < d) [best, d] = [i, x];
  });
  const v = kind.variants[best];
  if (!v) return void kind.variants.push({ shape: plain, n: 1, only: text });
  // Not an average of centuries: what came last counts for something.
  v.shape = blend(v.shape, plain, Math.min(8, v.n));
  v.n++;
  if (v.only !== text) v.only = -1;
}

/** Every text once more against what all others have made of the signs. */
function revise(std: Standard, sheets: readonly Sheet[], groups: readonly Group[], limit: number): void {
  const fresh: Kind[] = std.kinds.map(() => ({ variants: [], groups: [] }));
  const loose: { g: number; plain: Shape; text: number }[] = [];
  for (const id of std.sheets) {
    const s = sheets[id]!;
    const { to } = match(std, s, groups, limit, id, s);
    s.groups.forEach((g, i) => {
      const m = to.get(g);
      if (!m) return void loose.push({ g, plain: s.plain[i]!, text: id });
      const kind = fresh[m.kind]!;
      kind.groups.push(g);
      learn(kind, s.plain[i]!, id);
    });
  }
  // What only one text knows stays a sign of its own.
  for (const { g, plain, text } of loose) fresh.push({ variants: [{ shape: plain, n: 1, only: text }], groups: [g] });
  std.kinds = fresh.filter((k) => k.groups.length > 0);
}

/**
 * Kinds that look alike and are never met in one text are one. Two signs that are used in the same kind of texts would
 * have met: the more often they had the chance, the less alike they need to look.
 */
function join(kinds: Kind[], groups: readonly Group[], texts: number): Kind[] {
  const out: (Kind & { in: Set<number> })[] = [];
  const order = kinds.slice().sort((a, b) => b.groups.length - a.groups.length || a.groups[0]! - b.groups[0]!);
  for (const kind of order) {
    const mine = new Set(kind.groups.map((g) => groups[g]!.text));
    let best = -1;
    let d = 0;
    out.forEach((k, i) => {
      let both = 0;
      for (const t of mine) if (k.in.has(t)) both++;
      const chances = (mine.size * k.in.size) / Math.max(1, texts);
      if (both > 0.08 * Math.min(mine.size, k.in.size)) return;
      const limit = 1.7 + 0.25 * Math.min(4, Math.sqrt(chances));
      let c = limit;
      for (const v of kind.variants) for (const u of k.variants) c = Math.min(c, apart(v.shape, u.shape, c));
      if (limit - c > d) [best, d] = [i, limit - c];
    });
    if (best < 0) {
      out.push({ ...kind, in: mine });
      continue;
    }
    const k = out[best]!;
    k.groups.push(...kind.groups);
    k.variants.push(...kind.variants);
    for (const t of mine) k.in.add(t);
  }
  return out.map(({ variants, groups: g }) => ({ variants, groups: g }));
}

/** What a worn drawing costs as this sign: strokes that are gone cost little where the surface is bad; strokes that are there must fit. */
function wornAs(plain: Shape, kind: Kind, whole: number, at?: { v: number }): number {
  let c = Infinity;
  kind.variants.forEach((v, i) => {
    if (plain.seat !== v.shape.seat) return;
    const x = lay(plain, v.shape).cost - Math.max(0, v.shape.n - plain.n) * 5 * Math.min(0.9, 1.6 * (1 - whole));
    if (x < c) {
      c = x;
      if (at) at.v = i;
    }
  });
  return c;
}

/**
 * Pieces on which no sign is whole. Each is laid beside every standard, with the best of what is left of it, and its hand is measured on
 * what fits. Where hardly anything finds a sign of its own, the piece stays without a script.
 */
function placeWorn(worn: readonly { id: SpecimenId; sheet: number }[], shapes: readonly (Shape | undefined)[], sheets: readonly Sheet[], home: Int32Array, standards: readonly Standard[], e: Evidence): void {
  const of = new Map<number, SpecimenId[]>();
  for (const { id, sheet } of worn) if (home[sheet]! < 0 && e.specimens[id]!.legibility >= TELLING && shapes[id]!.n >= 2) (of.get(sheet) ?? of.set(sheet, []).get(sheet)!).push(id);
  // A standard of one text is no standard to go by.
  const known = standards.map((std, k) => ({ std, k, kinds: std.kinds.filter((x) => x.groups.length > 0) })).filter((x) => x.std.sheets.length >= 3);
  for (const [sheet, all] of of) {
    if (all.length < FEWEST) continue;
    const ids = all.sort((a, b) => e.specimens[b]!.legibility - e.specimens[a]!.legibility || a - b).slice(0, 30);
    let best: { k: number; share: number; manner: Manner; std: Standard } | undefined;
    for (const { std, k, kinds } of known) {
      let manner: Manner = PLAIN, found = 0;
      for (let round = 0; round < 3; round++) {
        const b = new Bearing();
        found = 0;
        for (const id of ids) {
          const shape = shapes[id]!, plain = undo(shape, manner), { legibility } = e.specimens[id]!;
          let first = Infinity, second = Infinity, which: Shape | undefined;
          for (const kind of kinds) {
            const at = { v: 0 }, c = wornAs(plain, kind, legibility, at);
            if (c < first) [second, first, which] = [first, c, kind.variants[at.v]!.shape];
            else if (c < second) second = c;
          }
          if (!which || first > (round === 0 ? 2.6 : 1.9) * shape.n || second - first < 0.25 * shape.n) continue;
          found++;
          b.add(shape, which, 1 / (0.6 + Math.max(0, first / shape.n)));
        }
        manner = b.manner();
      }
      const share = found / ids.length;
      if (found >= FEWEST && share >= FOUND && share > (best?.share ?? 0)) best = { k, share, manner, std };
    }
    if (!best) continue;
    home[sheet] = best.k;
    sheets[sheet]!.manner = best.manner;
    best.std.sheets.push(sheet);
  }
}

/** What has lost some strokes: compared with the signs of its own text first, then with all of its standard. */
function sortWorn(worn: readonly { id: SpecimenId; sheet: number }[], shapes: readonly (Shape | undefined)[], sheets: readonly Sheet[], home: Int32Array, kinds: readonly { kind: Kind; k: number }[], typeOf: Int32Array, e: Evidence): void {
  const byStandard = new Map<number, number[]>();
  kinds.forEach(({ k }, t) => (byStandard.get(k) ?? byStandard.set(k, []).get(k)!).push(t));
  for (const { id, sheet } of worn) {
    const s = sheets[sheet]!;
    const list = byStandard.get(home[sheet]!) ?? [];
    if (list.length === 0) continue;
    const plain = undo(shapes[id]!, s.manner);
    const whole = e.specimens[id]!.legibility;
    let best = -1, d = Infinity, next = Infinity;
    for (const t of list) {
      const { kind } = kinds[t]!;
      let c = wornAs(plain, kind, whole);
      c -= 1.2 * Math.min(1, kind.groups.length / 12);
      if (c < d) [best, d, next] = [t, c, d];
      else if (c < next) next = c;
    }
    if (best >= 0 && d < 2.2 * Math.max(1, plain.n) && next - d > 0.15) typeOf[id] = best;
  }
}

/** Names for the kinds: the old ones where a list was there before, then in the order of discovery. */
function named(e: Evidence, kinds: readonly { kind: Kind; k: number }[], typeOf: Int32Array, home: Int32Array, sheets: readonly Sheet[], shapes: readonly (Shape | undefined)[], groups: readonly Group[], before?: SignList): SignList {
  const members: SpecimenId[][] = kinds.map(() => []);
  typeOf.forEach((t, i) => t >= 0 && members[t]!.push(i));
  const number = new Map<number, TypeId>();
  const used = new Set<TypeId>();
  if (before) {
    // Who has most of an old type's drawings is that type; the largest first.
    for (const old of before.types.slice().sort((a, b) => b.members.length - a.members.length || a.id - b.id)) {
      const n = new Map<number, number>();
      for (const m of old.members) if (typeOf[m] !== undefined && typeOf[m]! >= 0) n.set(typeOf[m]!, (n.get(typeOf[m]!) ?? 0) + 1);
      const top = [...n].filter(([t]) => !number.has(t)).sort((a, b) => b[1] - a[1] || a[0] - b[0])[0];
      if (top) [number.set(top[0], old.id), used.add(old.id)];
    }
  }
  let next = before?.types.length ?? 0;
  for (const t of members.map((_, i) => i).sort((a, b) => members[a]![0]! - members[b]![0]!)) if (!number.has(t)) number.set(t, next++);

  // Scripts: the standards, those with most texts first; a letter once given stays.
  const texts = new Map<number, { piece: number; block: number }[]>();
  sheets.forEach((s) => home[s.id]! >= 0 && (texts.get(home[s.id]!) ?? texts.set(home[s.id]!, []).get(home[s.id]!)!).push({ piece: s.piece, block: s.block }));
  const letterOf = new Map<number, number>();
  if (before) {
    const was = new Map(before.scripts.flatMap((s) => s.blocks.map((b) => [`${b.piece}/${b.block}`, s.id] as const)));
    for (const [k, list] of [...texts].sort((a, b) => b[1].length - a[1].length || a[0] - b[0])) {
      const n = new Map<number, number>();
      for (const b of list) {
        const x = was.get(`${b.piece}/${b.block}`);
        if (x !== undefined) n.set(x, (n.get(x) ?? 0) + 1);
      }
      const top = [...n].filter(([x]) => ![...letterOf.values()].includes(x)).sort((a, b) => b[1] - a[1] || a[0] - b[0])[0];
      if (top) letterOf.set(k, top[0]);
    }
  }
  let free = before?.scripts.length ?? 0;
  for (const [k] of [...texts].sort((a, b) => b[1].length - a[1].length || a[0] - b[0])) if (!letterOf.has(k)) letterOf.set(k, free++);
  const letter = (i: number): string => (i < 26 ? 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'[i]! : `Z${i - 25}`);
  const scripts: SignList['scripts'] = Array.from({ length: free }, (_, id) => ({ id, name: letter(id), blocks: [] }));
  for (const [k, list] of texts) scripts[letterOf.get(k)!]!.blocks = list;

  const types: SignType[] = Array.from({ length: next }, (_, id) => ({ id, name: before?.types[id]?.name ?? '', script: before?.types[id]?.script ?? 0, members: [], best: before?.types[id]?.best ?? 0 }));
  const count = scripts.map((s) => types.reduce((n, t) => Math.max(n, t.name.startsWith(`${s.name} `) ? Number(t.name.slice(s.name.length + 1)) : 0), 0));
  for (const [t, id] of [...number].sort((a, b) => a[1] - b[1])) {
    const { kind, k } = kinds[t]!;
    const script = letterOf.get(k)!;
    const type = types[id]!;
    type.members = members[t]!;
    if (type.name === '' || type.script !== script) [type.script, type.name] = [script, `${letter(script)} ${++count[script]!}`];
    // The drawing that is nearest to the commonest way of making it.
    const main = kind.variants.slice().sort((a, b) => b.n - a.n)[0]!.shape;
    let good = Infinity;
    for (const g of kind.groups.slice(0, 40)) {
      const m = groups[g]!.members[0]!;
      const c = apart(shapes[m]!, main, 9);
      if (c < good) [type.best, good] = [m, c];
    }
  }
  const out = new Int32Array(typeOf.length);
  typeOf.forEach((t, i) => (out[i] = t < 0 ? -1 : number.get(t)!));
  return { types, typeOf: out, scripts };
}
