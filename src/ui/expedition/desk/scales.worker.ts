/**
 * What takes longer than a blink: weighing a notebook against forty shuffled ones, the student's eye, which drawings look alike. It
 * has the evidence and the sign list, never the truth, and changes nothing.
 */
import { meaningOfPicture, sightOf } from '../../../desk/pictures.ts';
import { weighAll, weighWords } from '../../../desk/weigh.ts';
import type { Evidence, Notebook, SignList, Text, TypeId, Weight } from '../../../desk/types.ts';
import { describe, distance, type Look } from '../../../script/compare.ts';

export type ToScales =
  | { t: 'desk'; evidence: Evidence; signs: SignList; texts: [script: number, texts: readonly Text[]][] }
  | { t: 'weigh'; id: number; script: number; notebook: Notebook }
  /** Only the words, for a guess: a few of the shuffles are enough to see where chance lies. */
  | { t: 'try'; id: number; script: number; notebook: Notebook }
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
export type FromScales = { id: number; weights: Weight[] } | { id: number; weight: Weight } | { id: number; seen: Seen } | { id: number; near: Near };

let desk: Extract<ToScales, { t: 'desk' }> | undefined;
let looks = new Map<TypeId, Look>();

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
  switch (m.t) {
    case 'weigh':
      return { id: m.id, weights: weighAll(evidence, texts.find(([s]) => s === m.script)?.[1] ?? [], m.notebook) };
    case 'try':
      return { id: m.id, weight: weighWords(evidence, texts.find(([s]) => s === m.script)?.[1] ?? [], m.notebook) };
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
    return;
  }
  if (desk) self.postMessage(answer(m) satisfies FromScales);
};
