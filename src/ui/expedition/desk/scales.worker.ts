/**
 * What takes longer than a blink: weighing a notebook against forty shuffled ones, laying all pieces together that have the row of
 * signs, the student's eye, which drawings look alike. It has the evidence and the sign list, never the truth, and changes nothing.
 */
import { lexis } from '../../../desk/lexis.ts';
import { likeness } from '../../../desk/like.ts';
import { meaningOfPicture, sightOf } from '../../../desk/pictures.ts';
import { rowsOf, type FullRow } from '../../../desk/rows.ts';
import { weighAll, weighWords } from '../../../desk/weigh.ts';
import type { Evidence, Notebook, SignList, Text, TypeId, Weight } from '../../../desk/types.ts';
import { Rng } from '../../../kernel/index.ts';
import { describe, distance, type Look } from '../../../script/compare.ts';
import type { Form } from '../../../tongue/types.ts';
import { appearing, Ear, type Appearing } from './ear.ts';

export type ToScales =
  | { t: 'desk'; evidence: Evidence; signs: SignList; texts: [script: number, texts: readonly Text[]][] }
  | { t: 'weigh'; id: number; script: number; notebook: Notebook }
  /** Only the words, for a guess: a few of the shuffles are enough to see where chance lies. */
  | { t: 'try'; id: number; script: number; notebook: Notebook }
  | { t: 'rows'; id: number; script: number }
  /** What signs say, and what they would say beside that. */
  | { t: 'sound'; id: number; script: number; had: ReadonlyMap<TypeId, Form>; gets: ReadonlyMap<TypeId, Form> }
  | { t: 'likes'; id: number; pairs: [TypeId, TypeId][] }
  | { t: 'eye'; id: number; type: TypeId }
  | { t: 'alike'; id: number; type: TypeId };

export interface Seen {
  /** What the student takes it for: names of things with the meanings they may have. */
  things: { thing: string; means: readonly string[]; sure: number }[];
  nothing: number;
  /** What it may stand for beside a figure, with the chances: a jar also for what is brought in jars. */
  beside: [means: string, sure: number][];
}
export type Near = { type: TypeId; far: number }[];
export interface Likes {
  /** For each pair whether the two look like one sign. */
  alike: boolean[];
  /** How many would if the same signs were paired at random: from, to. */
  chance: [number, number];
}
export type FromScales = { id: number; weights: Weight[] } | { id: number; weight: Weight } | { id: number; rows: FullRow[] } | { id: number; appearing: Appearing } | { id: number; likes: Likes } | { id: number; seen: Seen } | { id: number; near: Near };

let desk: Extract<ToScales, { t: 'desk' }> | undefined;
let looks = new Map<TypeId, Look>();
let ear: Ear | undefined;

const lookOf = (type: TypeId): Look | undefined => {
  let l = looks.get(type);
  const t = desk!.signs.types[type];
  if (!l && t && t.members.length > 0) {
    const { glyph } = desk!.evidence.specimens[t.best]!;
    if (glyph.strokes.length > 0) looks.set(type, (l = describe(glyph)));
  }
  return l;
};

function answer(m: Exclude<ToScales, { t: 'desk' }>): FromScales {
  const { evidence, signs, texts } = desk!;
  const textsOf = (script: number): readonly Text[] => texts.find(([s]) => s === script)?.[1] ?? [];
  switch (m.t) {
    case 'rows':
      return { id: m.id, rows: rowsOf(evidence, textsOf(m.script), m.script) };
    case 'sound':
      return { id: m.id, appearing: appearing((ear ??= Ear.of(evidence)), lexis(textsOf(m.script)).map((x) => x.types), m.had, m.gets) };
    case 'likes': {
      const [as, bs] = [m.pairs.map(([a]) => lookOf(a)), m.pairs.map(([, b]) => lookOf(b))];
      const same = (a: Look | undefined, b: Look | undefined): boolean => a !== undefined && b !== undefined && likeness(distance(a, b)) > 1;
      const chance = Array.from({ length: 20 }, (_, k) => {
        const dealt = Rng.of('likes', k).shuffle(bs);
        return as.filter((a, i) => same(a, dealt[i])).length;
      }).sort((x, y) => x - y);
      return { id: m.id, likes: { alike: as.map((a, i) => same(a, bs[i])), chance: [chance[1] ?? 0, chance[18] ?? 0] } };
    }
    case 'weigh':
      return { id: m.id, weights: weighAll(evidence, textsOf(m.script), m.notebook) };
    case 'try':
      return { id: m.id, weight: weighWords(evidence, textsOf(m.script), m.notebook) };
    case 'eye':
      return { id: m.id, seen: { ...sightOf(evidence, signs, m.type), beside: [...meaningOfPicture(sightOf(evidence, signs, m.type, 1, true))] } };
    case 'alike': {
      const mine = lookOf(m.type);
      const { script } = signs.types[m.type]!;
      if (!mine) return { id: m.id, near: [] };
      const near = signs.types.flatMap((t) => {
        if (t.id === m.type || t.script !== script || t.members.length === 0) return [];
        const l = lookOf(t.id);
        return l ? [{ type: t.id, far: distance(mine, l) }] : [];
      });
      return { id: m.id, near: near.sort((a, b) => a.far - b.far).slice(0, 8) };
    }
  }
}

self.onmessage = ({ data: m }: MessageEvent<ToScales>) => {
  if (m.t === 'desk') {
    desk = m;
    looks = new Map();
    ear = undefined;
    return;
  }
  if (desk) self.postMessage(answer(m) satisfies FromScales);
};
