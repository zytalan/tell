/**
 * Learns what the words of documents are like that mean this or that, from the documents of worlds whose truth is open:
 * `src/desk/roles-table.ts`. The student is to know archives in general, so it learns from worlds nobody tests it on, and how
 * far it may be trusted is measured on worlds left out one after the other.
 */
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { deserialize } from 'node:v8';
import { Rng } from '../src/kernel/index.ts';
import { clans } from '../src/desk/clues.ts';
import { isCounted, MEASURES } from '../src/desk/common.ts';
import { figureValues } from '../src/desk/figures.ts';
import { lexis, textsOf, type Evidence, type SignList } from '../src/desk/index.ts';
import { apply, company, lookAgain, PLAIN, type RoleTable } from '../src/desk/roles.ts';
import { rowsOf, withoutRows } from '../src/desk/rows.ts';
import { Truth, type Secret } from '../src/desk/truth.ts';
import { realOf, type Real } from './clues.ts';
import type { Kept } from './evidence.ts';

/** Meanings that every archive has often enough to be known by their company. */
const OWN = new Set(
  `f:pro:3sg f:pro:1sg f:pro:2sg f:pro:3pl f:adp:in-time f:adp:to f:adp:from f:adp:at f:adp:for f:adp:by f:gen f:art:def f:done f:opt f:cop f:total f:dem:this f:ord f:neg f:link:and f:quant:no
   year day month king overseer son give receive bring sign make person tax seal pay storehouse take`.split(/\s+/),
);

/** The class of a word: its meaning, if it is one of those that are common everywhere, or what kind of thing it is. */
export function classOf(real: Real): string {
  const m = real.means;
  if (m.startsWith('name of a')) return `name:${m.split(' ').at(-1)!}`;
  if (m.startsWith('#') || real.number) return 'number';
  if (MEASURES.has(m)) return 'measure';
  if (OWN.has(m)) return m;
  if (isCounted(m)) return 'goods';
  return m.startsWith('f:') ? 'small word' : 'other';
}

interface Sample { world: string; rows: Float64Array[]; beside: number[][][]; label: Int32Array; weight: Float64Array }

export function samplesOf(world: string, k: Kept, classes: string[]): Sample[] {
  const out: Sample[] = [];
  for (const sc of k.signs.scripts) {
    if (sc.blocks.length < 6) continue;
    const all = textsOf(k.evidence, k.signs, sc.id), texts = withoutRows(all, rowsOf(k.evidence, all, sc.id));
    const cs = clans(lexis(texts));
    if (cs.length < 20) continue;
    const values = figureValues(all).values;
    const label = Int32Array.from(cs, (c) => {
      const real = realOf(k, texts, c.members.map((m) => m.key));
      if (!real) return -1;
      const name = classOf(real);
      const at = classes.indexOf(name);
      return at >= 0 ? at : classes.push(name) - 1;
    });
    out.push({ world, ...company(k.evidence, texts, cs, values), label, weight: Float64Array.from(cs, (c) => Math.sqrt(Math.min(16, c.count))) });
  }
  return out;
}

/** Weights by stochastic descent (Adam), a handful of words at a time, with a brake on large ones. */
function learn(rows: readonly ArrayLike<number>[], label: ArrayLike<number>, weight: ArrayLike<number>, classes: number, brake: number, rounds: number): number[][] {
  const width = rows[0]!.length, rng = Rng.of('roles');
  // Only what is not nothing: most numbers of a word are.
  const own = rows.flatMap((r, i) => {
    if (label[i]! < 0) return [];
    const at: number[] = [], x: number[] = [];
    for (let f = 0; f < width; f++) if (Math.abs(r[f]!) > 1e-3) { at.push(f); x.push(r[f]!); }
    return [{ at: Int32Array.from(at), x: Float64Array.from(x), label: label[i]!, weight: weight[i]! }];
  });
  const all = own.reduce((a, r) => a + r.weight, 0);
  const W = new Float64Array(classes * width), G = new Float64Array(classes * width), M = new Float64Array(classes * width), V = new Float64Array(classes * width);
  const p = new Float64Array(classes);
  const BATCH = 200, steps = rounds * Math.ceil(own.length / BATCH);
  let step = 0;
  for (let round = 0; round < rounds; round++) {
    const order = rng.shuffle(own.slice());
    for (let from = 0; from < order.length; from += BATCH) {
      const batch = order.slice(from, from + BATCH);
      const sum = batch.reduce((a, r) => a + r.weight, 0);
      G.fill(0);
      for (const r of batch) {
        let top = -Infinity;
        for (let c = 0; c < classes; c++) {
          let s = 0;
          for (let j = 0; j < r.at.length; j++) s += W[c * width + r.at[j]!]! * r.x[j]!;
          p[c] = s;
          if (s > top) top = s;
        }
        let z = 0;
        for (let c = 0; c < classes; c++) z += p[c] = Math.exp(p[c]! - top);
        for (let c = 0; c < classes; c++) {
          const d = (r.weight / sum) * (p[c]! / z - (c === r.label ? 1 : 0));
          if (Math.abs(d) < 1e-7) continue;
          for (let j = 0; j < r.at.length; j++) G[c * width + r.at[j]!]! += d * r.x[j]!;
        }
      }
      step++;
      const rate = 0.03 * (1 - step / (steps + 1));
      const a = 1 - 0.9 ** step, b = 1 - 0.99 ** step;
      for (let j = 0; j < W.length; j++) {
        const g = G[j]! + (brake / all) * W[j]!;
        M[j] = 0.9 * M[j]! + 0.1 * g;
        V[j] = 0.99 * V[j]! + 0.01 * g * g;
        W[j]! -= (rate * (M[j]! / a)) / (Math.sqrt(V[j]! / b) + 1e-8);
      }
    }
  }
  return Array.from({ length: classes }, (_, c) => [...W.subarray(c * width, (c + 1) * width)]);
}

/** Both looks learnt from some samples. The second learns from what the first says on worlds it has not learnt from, for so it will meet them. */
function table(samples: readonly Sample[], classes: readonly string[], brake: number, rounds: number): Pick<RoleTable, 'first' | 'second'> {
  const label = samples.flatMap((s) => [...s.label]), weight = samples.flatMap((s) => [...s.weight]);
  const first = learn(samples.flatMap((s) => s.rows), label, weight, classes.length, brake, rounds);
  const worlds = [...new Set(samples.map((s) => s.world))];
  const parts = Math.min(4, worlds.length);
  const strange = new Map<Sample, Float64Array[]>();
  for (let k = 0; k < parts; k++) {
    const out = new Set(worlds.filter((_, i) => i % parts === k));
    const known = samples.filter((s) => !out.has(s.world));
    const w = parts === 1 ? first : learn(known.flatMap((s) => s.rows), known.flatMap((s) => [...s.label]), known.flatMap((s) => [...s.weight]), classes.length, brake, rounds);
    for (const s of samples) if (out.has(s.world)) strange.set(s, s.rows.map((r) => apply(w, r)));
  }
  const again = samples.flatMap((s) => s.rows.map((r, i) => lookAgain(r, s.beside[i]!, strange.get(s)!, classes.length)));
  return { first, second: learn(again, label, weight, classes.length, brake, rounds) };
}

const looked = (s: Sample, t: Pick<RoleTable, 'first' | 'second'>, classes: number): Float64Array[] => {
  let said = s.rows.map((r) => apply(t.first, r));
  for (let look = 0; look < 2; look++) said = s.rows.map((r, i) => apply(t.second, lookAgain(r, s.beside[i]!, said, classes)));
  return said;
};

const HOARDS = join(import.meta.dirname, '..', 'out', 'cache', 'hoards');

export function loadHoard(seed: string): Kept | undefined {
  const file = join(HOARDS, `${seed}.bin`);
  if (!existsSync(file)) return undefined;
  const { evidence, signs, secret, genres } = deserialize(readFileSync(file)) as { evidence: Evidence; signs: SignList; secret: Secret; genres: Kept['genres'] };
  return { evidence, signs, truth: new Truth(secret), genres };
}

/** The experiment: worlds left out one after the other, what is said of them and how often it holds. Then the table from all of them. */
export function teach(o: { brake: number; rounds: number; write?: string; say: (s: string) => void; more?: [string, Kept][] }): void {
  const classes: string[] = [];
  const samples = readdirSync(HOARDS).sort().flatMap((f) => samplesOf(f.replace('.bin', ''), loadHoard(f.replace('.bin', ''))!, classes));
  for (const [name, k] of o.more ?? []) samples.push(...samplesOf(name, k, classes));
  const worlds = [...new Set(samples.map((s) => s.world))];
  o.say(`${worlds.length} worlds, ${samples.length} scripts, ${samples.reduce((n, s) => n + s.rows.length, 0)} words, ${classes.length} classes`);
  const bins = Array.from({ length: 20 }, () => [0, 0, 0] as [number, number, number]);
  const byClass = new Map<string, [said: number, right: number, there: number]>(classes.map((c) => [c, [0, 0, 0]]));
  for (const w of worlds) {
    const t = table(samples.filter((s) => s.world !== w), classes, o.brake, o.rounds);
    let uses = 0, ok = 0, claimed = 0, right = 0;
    for (const s of samples.filter((x) => x.world === w)) {
      const said = looked(s, t, classes.length);
      said.forEach((p, i) => {
        if (s.label[i]! < 0) return;
        const n = s.weight[i]! ** 2;
        uses += n;
        byClass.get(classes[s.label[i]!]!)![2] += n;
        const best = p.reduce((a, x, c) => (x > p[a]! ? c : a), 0);
        if (best === s.label[i]) ok += n;
        const b = bins[Math.min(19, Math.floor(20 * p[best]!))]!;
        b[0]++;
        if (best === s.label[i]) b[1]++;
        b[2] += p[best]!;
        if (p[best]! >= 0.5) {
          claimed += n;
          byClass.get(classes[best]!)![0] += n;
          if (best === s.label[i]) [right, byClass.get(classes[best]!)![1]] = [right + n, byClass.get(classes[best]!)![1] + n];
        }
      });
    }
    o.say(`${w}: ${Math.round(uses)} uses, class right ${((100 * ok) / uses).toFixed(0)} %; said with 0.5 ${Math.round(claimed)}, right ${((100 * right) / Math.max(1, claimed)).toFixed(0)} %`);
  }
  o.say(`By certainty: ${bins.flatMap(([n, ok, p], i) => (n > 0 ? [`${(p / n).toFixed(2)}: ${((100 * ok) / n).toFixed(0)} % of ${n}`] : [`${i}`])).join('; ')}`);
  o.say(`By class (said with 0.5, right, there): ${[...byClass].sort((a, b) => b[1][2] - a[1][2]).map(([c, [a, b, n]]) => `${c} ${a.toFixed(0)}/${b.toFixed(0)}/${n.toFixed(0)}`).join(', ')}`);
  if (!o.write) return;
  const t = table(samples, classes, o.brake, o.rounds);
  const trust: [number, number][] = [[0, 0]];
  for (const [n, ok, p] of bins) if (n >= 15) trust.push([p / n, Math.max(trust.at(-1)![1], ok / n)]);
  trust.push([1, Math.max(trust.at(-1)![1], 0.97)]);
  const line = (w: readonly number[]): string => `[${w.map((x) => (Math.abs(x) < 0.005 ? '0' : x.toFixed(2).replace(/^(-?)0\./, '$1.').replace(/\.?0+$/, ''))).join(',')}]`;
  writeFileSync(o.write, `/** What words of archives are like, learnt from the documents of the worlds ${worlds.join(', ')} by \`tools/roles.ts\`. Not written by hand. */
import type { RoleTable } from './roles.ts';

export const ROLES: RoleTable = {
  classes: ${JSON.stringify(classes)},
  // ${PLAIN.length} numbers a class: ${PLAIN.slice(0, 6).join(', ')} and so on (\`PLAIN\`).
  first: [
${t.first.map((w) => `    ${line(w)},`).join('\n')}
  ],
  second: [
${t.second.map((w) => `    ${line(w)},`).join('\n')}
  ],
  trust: [${trust.map(([a, b]) => `[${a.toFixed(3)}, ${b.toFixed(3)}]`).join(', ')}],
};
`);
}
