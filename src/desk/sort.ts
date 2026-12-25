/**
 * The student's first pass over the drawings: which of these shapes are the same sign?
 *
 * A hand makes the same sign in nearly the same way every time, so the signs of one text are put together first. The
 * groups that come out of that are then compared across texts, text by text as they come out of the ground. Two shapes that
 * stand side by side in one text as different groups are different signs, however alike they look: that is the best
 * argument an eye has, and it is used when types are put together. Mistakes of the kind a person makes remain: lookalikes
 * thrown together, one sign kept apart in two centuries.
 */
import { describe, distance, type Look } from '../script/compare.ts';
import type { Evidence, SignList, SignType, SpecimenId } from './types.ts';

/** Two shapes of one hand in one text closer than this are the same sign. */
const SAME_HAND = 0.17;
/** Two mean shapes from different texts closer than this may be one sign. */
const SAME_SIGN = 0.26;
/** Types whose mean shapes are closer than this are put together. */
const ONE = 0.15;
/** Below this a specimen is not sorted. */
const LEGIBLE = 0.55;

/** The average of what several shapes look like. */
class Mean {
  readonly field: Float64Array;
  ink = 0;
  n = 0;
  constructor() {
    this.field = new Float64Array(484);
  }
  add(look: Look, w = 1): void {
    for (let i = 0; i < 484; i++) this.field[i]! += w * look.field[i]!;
    this.ink += w * look.ink;
    this.n += w;
  }
  look(): Look {
    let s = 0;
    for (let i = 0; i < 484; i++) s += this.field[i]! * this.field[i]!;
    const k = s > 0 ? 1 / Math.sqrt(s) : 0;
    const field = new Float32Array(484);
    for (let i = 0; i < 484; i++) field[i] = this.field[i]! * k;
    return { field, ink: this.n > 0 ? this.ink / this.n : 0, rough: NO_ROUGH };
  }
}
/** The quick test of `distance` needs `rough`, which means do not have; with a limit of 1 it is not asked for. */
const NO_ROUGH = new Float32Array(36);

interface Group {
  block: number;
  members: SpecimenId[];
  mean: Mean;
  look: Look;
}

export interface SortOptions {
  sameHand?: number;
  sameSign?: number;
  one?: number;
}

export function sortSigns(e: Evidence, o: SortOptions = {}): SignList {
  const { sameHand = SAME_HAND, sameSign = SAME_SIGN, one = ONE } = o;
  const looks: (Look | undefined)[] = e.specimens.map((s) => (s.legibility >= LEGIBLE && s.glyph.strokes.length > 0 ? describe(s.glyph) : undefined));

  // Text by text: groups of one hand.
  const groups: Group[] = [];
  let block = 0;
  for (const p of e.pieces)
    for (const b of p.blocks) {
      const first = groups.length;
      for (const line of b.lines)
        for (const id of line) {
          const l = looks[id];
          if (!l) continue;
          let best = -1;
          let d = sameHand;
          for (let g = first; g < groups.length; g++) {
            const x = distance(l, groups[g]!.look, 1);
            if (x < d) [best, d] = [g, x];
          }
          if (best < 0) {
            const mean = new Mean();
            mean.add(l);
            groups.push({ block, members: [id], mean, look: l });
          } else {
            const g = groups[best]!;
            g.members.push(id);
            g.mean.add(l);
            // The mean of many settles; there is no need to work it out again each time.
            if (g.members.length < 12) g.look = g.mean.look();
          }
        }
      block++;
    }

  // Across texts: every group to the nearest type, or a type of its own.
  let types: { mean: Mean; look: Look; groups: number[] }[] = [];
  const at = new Int32Array(groups.length).fill(-1);
  const put = (g: number, limit: number): void => {
    const { look, members } = groups[g]!;
    let best = -1;
    let d = limit;
    for (let t = 0; t < types.length; t++) {
      const x = distance(look, types[t]!.look, 1);
      if (x < d) [best, d] = [t, x];
    }
    if (best < 0) {
      best = types.length;
      types.push({ mean: new Mean(), look, groups: [] });
    }
    const t = types[best]!;
    // A group counts by the root of its size, so that one long text does not decide what a sign looks like.
    t.mean.add(look, Math.sqrt(members.length));
    if (t.groups.length < 20 || t.groups.length % 10 === 0) t.look = t.mean.look();
    t.groups.push(g);
    at[g] = best;
  };
  for (let g = 0; g < groups.length; g++) put(g, sameSign);
  for (let round = 0; round < 3; round++) {
    types = merge(types.filter((t) => t.groups.length > 0), groups, one);
    for (const t of types) {
      t.look = t.mean.look();
      t.mean = new Mean();
      t.groups = [];
    }
    for (let g = 0; g < groups.length; g++) put(g, sameSign * 1.12);
  }
  types = merge(types.filter((t) => t.groups.length > 0), groups, one);

  // Names in the order of discovery.
  const typeOf = new Int32Array(e.specimens.length).fill(-1);
  const list = types
    .map((t) => ({ t, members: t.groups.flatMap((g) => groups[g]!.members).sort((a, b) => a - b) }))
    .sort((a, b) => a.members[0]! - b.members[0]!);
  const signs: SignType[] = list.map(({ t, members }, id) => {
    let best = members[0]!;
    let most = -1;
    for (const m of members) {
      typeOf[m] = id;
      const s = e.specimens[m]!;
      const good = s.legibility - distance(looks[m]!, t.look, 1);
      if (good > most) [best, most] = [m, good];
    }
    return { id, name: '', script: -1, members, best };
  });
  return { types: signs, typeOf, scripts: byScript(e, signs, typeOf) };
}

/** Types that look alike are one, unless one hand kept them apart in one text. */
function merge<T extends { mean: Mean; look: Look; groups: number[] }>(types: T[], groups: readonly Group[], one: number): T[] {
  const out: T[] = [];
  const blocks: Map<number, number>[] = [];
  const order = types.slice().sort((a, b) => b.groups.length - a.groups.length || a.groups[0]! - b.groups[0]!);
  for (const t of order) {
    const mine = new Map<number, number>();
    for (const g of t.groups) mine.set(groups[g]!.block, (mine.get(groups[g]!.block) ?? 0) + 1);
    const look = t.mean.look();
    let best = -1;
    let d = one;
    for (let k = 0; k < out.length; k++) {
      const x = distance(look, out[k]!.look, 1);
      if (x >= d) continue;
      let both = 0;
      for (const b of mine.keys()) if (blocks[k]!.has(b)) both++;
      // Side by side in more texts than slips of the sorting explain: two signs.
      if (both > 1 + 0.15 * Math.min(mine.size, blocks[k]!.size) && x > one * 0.6) continue;
      [best, d] = [k, x];
    }
    if (best < 0) {
      out.push({ ...t, look });
      blocks.push(mine);
      continue;
    }
    const o = out[best]!;
    o.groups.push(...t.groups);
    for (const g of t.groups) o.mean.add(groups[g]!.look, Math.sqrt(groups[g]!.members.length));
    o.look = o.mean.look();
    for (const [b, n] of mine) blocks[best]!.set(b, (blocks[best]!.get(b) ?? 0) + n);
  }
  return out;
}

/**
 * Which texts are in the same script: those that share most of their signs. Texts are put together with the script whose
 * repertoire covers them best, the largest texts first.
 */
function byScript(e: Evidence, types: SignType[], typeOf: Int32Array): SignList['scripts'] {
  const blocks: { piece: number; block: number; use: Map<number, number>; n: number }[] = [];
  for (const p of e.pieces)
    p.blocks.forEach((b, block) => {
      const use = new Map<number, number>();
      let n = 0;
      for (const line of b.lines)
        for (const id of line) {
          const t = typeOf[id]!;
          if (t < 0) continue;
          use.set(t, (use.get(t) ?? 0) + 1);
          n++;
        }
      blocks.push({ piece: p.id, block, use, n });
    });
  const order = blocks.slice().sort((a, b) => b.use.size - a.use.size || a.piece - b.piece || a.block - b.block);
  const scripts: { use: Map<number, number>; blocks: typeof blocks }[] = [];
  const share = (a: Map<number, number>, b: Map<number, number>): number => {
    // How much of the text is written with signs that the other uses, rare signs of a script counting more than common ones.
    let hit = 0;
    let all = 0;
    for (const [t, n] of a) {
      const w = Math.sqrt(n);
      all += w;
      if (b.has(t)) hit += w;
    }
    return all > 0 ? hit / all : 0;
  };
  for (const b of order) {
    let best = -1;
    let most = 0.55;
    scripts.forEach((s, k) => {
      const x = share(b.use, s.use);
      if (x > most) [best, most] = [k, x];
    });
    if (best < 0) scripts.push({ use: new Map(b.use), blocks: [b] });
    else {
      const s = scripts[best]!;
      s.blocks.push(b);
      for (const [t, n] of b.use) s.use.set(t, (s.use.get(t) ?? 0) + n);
    }
  }
  scripts.sort((a, b) => b.blocks.length - a.blocks.length || a.blocks[0]!.piece - b.blocks[0]!.piece);
  const letters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  const count = new Array<number>(scripts.length).fill(0);
  for (const t of types) {
    let best = 0;
    let most = -1;
    scripts.forEach((s, k) => {
      const n = s.use.get(t.id) ?? 0;
      if (n > most) [best, most] = [k, n];
    });
    t.script = best;
    t.name = `${letters[best % 26]} ${++count[best]!}`;
  }
  return scripts.map((s, id) => ({ id, name: letters[id % 26]!, blocks: s.blocks.map(({ piece, block }) => ({ piece, block })).sort((a, b) => a.piece - b.piece || a.block - b.block) }));
}
