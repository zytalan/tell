/**
 * Which words sound like a word one knows. The scales of the desk (`weighWords` in `src/desk/weigh.ts`) ask this for a notebook, in a
 * second or two. While a rhyme slides along a row it is asked anew at every step and has to be answered before the next one: so what
 * was asked once is remembered, and words that cannot be alike are left out before they are laid beside each other.
 */
import type { Evidence, KnownId, MoundId, TypeId, Weight } from '../../../desk/types.ts';
import { Rng } from '../../../kernel/index.ts';
import { similarity } from '../../../tongue/phon/index.ts';
import { SEG_MASK, SEGMENTS } from '../../../tongue/phon/segments.ts';
import type { Form } from '../../../tongue/types.ts';

/** How alike two words must sound to be taken for one, as the scales of the desk have it: short ones are alike by chance all the time. */
const asked = (a: Form, b: Form): number => Math.min(0.96, 0.7 + 1 / Math.min(a.length, b.length));

/**
 * What it costs to leave a sound out, and to exchange two of them, in the measure of one of them. Only `similarity` knows these prices,
 * so it is asked for them once.
 */
let prices: { gap: Float32Array; swap: Float32Array } | undefined;
function pricesOf(): NonNullable<typeof prices> {
  if (prices) return prices;
  const [gap, swap] = [new Float32Array(256), new Float32Array(1 << 16)];
  const ids = SEGMENTS.flatMap((s) => (s ? [s.id] : []));
  const ref = String.fromCharCode(ids[0]!);
  for (const id of ids) {
    const s = similarity(ref, ref + String.fromCharCode(id));
    gap[id] = (2 * (1 - s)) / s;
  }
  gap[ids[0]!] = 1;
  for (const a of ids) for (const b of ids) if (a !== b) swap[(a << 8) | b] = (1 - similarity(String.fromCharCode(a), String.fromCharCode(b))) * (gap[a]! + gap[b]!);
  return (prices = { gap, swap });
}

/** A word one was told, or the name of a mound. */
export interface Listed {
  form: Form;
  known?: KnownId;
  mound?: MoundId;
}

interface Known extends Listed {
  gaps: number;
  /** For every sound the least it can cost to find an answer to it in this word. */
  near: Float32Array;
}

/** Which of the words one knows it is, and how alike they are. */
interface Hit {
  k: number;
  alike: number;
}
const NOTHING: readonly Hit[] = [];

export class Ear {
  private readonly known: Known[] = [];
  private readonly heard = new Map<Form, readonly Hit[]>();

  /** Of two words that sound the same the first counts. */
  constructor(words: readonly Listed[]) {
    const { gap, swap } = pricesOf();
    const had = new Set<Form>();
    for (const w of words) {
      const { form } = w;
      if (form.length < 3 || form.length > 14 || had.has(form)) continue;
      had.add(form);
      const near = Float32Array.from(gap);
      let gaps = 0;
      for (let j = 0; j < form.length; j++) {
        const y = form.charCodeAt(j) & SEG_MASK;
        gaps += gap[y]!;
        for (let x = 0; x < 256; x++) if (gap[x]! > 0) near[x] = Math.min(near[x]!, x === y ? 0 : swap[(x << 8) | y]!);
      }
      this.known.push({ ...w, gaps, near });
    }
  }

  /** What the last speaker said comes first. */
  static of(e: Evidence): Ear {
    const speaker = e.sources.find((s) => s.kind === 'speaker')?.id;
    const words = [...e.words].sort((a, b) => Number(b.source === speaker) - Number(a.source === speaker));
    return new Ear([...e.mounds.flatMap((m) => (m.name ? [{ form: m.name, mound: m.id }] : [])), ...words.map((w) => ({ form: w.form, known: w.id }))]);
  }

  /** How alike they are, 0 if not enough. */
  private alike(f: Form, k: Known): number {
    const { gap } = pricesOf();
    let gaps = k.gaps;
    let least = 0;
    for (let i = 0; i < f.length; i++) {
      const x = f.charCodeAt(i) & SEG_MASK;
      gaps += gap[x]!;
      least += k.near[x]!;
    }
    const s = asked(f, k.form);
    if (least > (1 - s) * gaps + 1e-4) return 0;
    const alike = similarity(f, k.form);
    return alike >= s ? alike : 0;
  }

  /** The words it sounds like. Endings are no hindrance: the known word may be found at the beginning of a longer one. */
  hears(f: Form): readonly Hit[] {
    const had = this.heard.get(f);
    if (had) return had;
    const hits: Hit[] = [];
    if (f.length >= 3)
      this.known.forEach((k, i) => {
        const whole = Math.abs(k.form.length - f.length) <= 3 ? this.alike(f, k) : 0;
        const alike = whole > 0 || f.length <= k.form.length + 1 || k.form.length < 4 ? whole : this.alike(f.slice(0, k.form.length), k);
        if (alike > 0) hits.push({ k: i, alike });
      });
    // Every step of a sliding line asks for some hundred new ones.
    if (this.heard.size > 200_000) this.heard.clear();
    this.heard.set(f, hits.length > 0 ? hits : NOTHING);
    return hits;
  }

  word(k: number): Listed {
    const { form, known, mound } = this.known[k]!;
    return { form, ...(known === undefined ? {} : { known }), ...(mound === undefined ? {} : { mound }) };
  }
}

/** Only so many words of the texts are looked at, the most frequent first. */
const LOOKED = 160;
const SHUFFLES = 20;

export interface Appearing {
  /** Of so many words of the texts that could then be read to the end; how many words of the lists would appear in them. */
  weight: Weight;
  /** The words of the texts in which they would, those first of which one could be surest. */
  hits: { word: string; like: Listed }[];
}

/**
 * What some new sounds would make of the words of the texts: which words of the lists would appear among them. A word of the lists
 * counts once, in however many forms it stands there. Chance is the same with the new sounds dealt out anew among the same signs.
 */
export function appearing(ear: Ear, words: readonly (readonly TypeId[])[], had: ReadonlyMap<TypeId, Form>, gets: ReadonlyMap<TypeId, Form>): Appearing {
  const says = (t: TypeId, dealt: ReadonlyMap<TypeId, Form>): Form | undefined => dealt.get(t) ?? had.get(t);
  const read = words.filter((w) => w.length >= 2 && w.some((t) => gets.has(t)) && w.every((t) => says(t, gets) !== undefined)).slice(0, LOOKED);
  const sounds = (w: readonly TypeId[], dealt: ReadonlyMap<TypeId, Form>): Form => w.map((t) => says(t, dealt)!).join('');
  const count = (dealt: ReadonlyMap<TypeId, Form>): number => new Set(read.flatMap((w) => ear.hears(sounds(w, dealt)).map((h) => h.k))).size;
  const [types, forms] = [[...gets.keys()], [...gets.values()]];
  const chance = Array.from({ length: SHUFFLES }, (_, k) => {
    const dealt = Rng.of('ear', k).shuffle(forms);
    return count(new Map(types.map((t, i) => [t, dealt[i]!])));
  }).sort((a, b) => a - b);
  const found = count(gets);
  const hits = read
    .flatMap((w) => {
      const best = [...ear.hears(sounds(w, gets))].sort((a, b) => b.alike - a.alike || ear.word(b.k).form.length - ear.word(a.k).form.length)[0];
      return best ? [{ word: w.join('-'), like: ear.word(best.k), worth: best.alike * Math.min(8, ear.word(best.k).form.length) }] : [];
    })
    .sort((a, b) => b.worth - a.worth);
  const seen = new Set<Form>();
  return {
    weight: { what: 'words you know', found, of: read.length, chance: [chance[1]!, chance[SHUFFLES - 2]!], luck: chance.filter((x) => x >= found).length / SHUFFLES },
    hits: hits.filter((h) => !seen.has(h.like.form) && (seen.add(h.like.form), true)).slice(0, 8).map(({ word, like }) => ({ word, like })),
  };
}
