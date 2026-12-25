/**
 * What somebody types for a sound. The page writes sounds as handbooks do (š, ḫ, ā, ɾ), and few keyboards have these letters. So
 * plain letters are understood as well, in the light of the words one has been told: where nobody says r but everybody says ɾ,
 * a typed r is ɾ. What was understood is shown while one types, with what else it could have been.
 */
import { scholar } from '../../../tongue/phon/ipa.ts';
import { SEGMENTS, SEG_MASK, STRESS_BIT, TONE_SHIFT } from '../../../tongue/phon/segments.ts';
import type { Form } from '../../../tongue/types.ts';

export interface Typed {
  form: Form;
  /** Other sounds the same letters may stand for, the likelier first. */
  others: Form[];
  /** The first letters that are no sound. */
  wrong?: string;
}

/** Letters of a handbook before those of phonetics, and these before plain ones: `c` is ts and `y` is the glide, as on the page. */
type Rank = 0 | 1 | 2;
interface Spelling {
  letters: string;
  id: number;
  rank: Rank;
}

const flat = (s: string): string => s.normalize('NFD').replace(/ɡ/g, 'g').replace(/[’‘ʼ`]/g, "'").replace(/:/g, 'ː').replace(/\u0361/g, '');

/** Two plain letters that everybody reads as one sound. Others (kw, ty, hl) are one sound only where one has heard it. */
const ONE = new Set(['sh', 'ch', 'zh', 'ts', 'dz', 'kh', 'gh', 'th', 'dh', 'ng', 'ny']);
/** Plain letters whose first meaning is another than the order of the table gives. */
const FIRST: Readonly<Record<string, string>> = { th: 'θ', dh: 'ð', kh: 'x', gh: 'ɣ', ch: 'tʃ', sh: 'ʃ', zh: 'ʒ', j: 'dʒ', ph: 'pʰ' };

const SPELLINGS: ReadonlyMap<string, Spelling[]> = (() => {
  const by = new Map<string, Spelling[]>();
  const add = (letters: string, id: number, rank: Rank): void => {
    const list = by.get(letters) ?? by.set(letters, []).get(letters)!;
    if (!list.some((x) => x.id === id)) list.push({ letters, id, rank });
  };
  for (const rank of [0, 1, 2] as const)
    for (const s of SEGMENTS) {
      if (!s) continue;
      const letters = flat(rank === 0 ? s.scholar : rank === 1 ? s.ipa : s.plain);
      // A plain letter says nothing of length or of the nose.
      if (rank === 2 && s.kind === 'V' && (s.long || s.nasal)) continue;
      if (letters !== '') add(letters, s.id, rank);
    }
  // A long vowel written twice.
  for (const s of SEGMENTS) if (s && s.kind === 'V' && s.long && !s.nasal) add(flat(s.scholar).replace(/^(.)\u0304$/u, '$1$1'), s.id, 1);
  for (const list of by.values()) {
    const first = FIRST[list[0]!.letters];
    list.sort((a, b) => (ipaIs(b.id, first) ? 1 : 0) - (ipaIs(a.id, first) ? 1 : 0) || a.rank - b.rank);
  }
  return by;
})();

function ipaIs(id: number, ipa: string | undefined): boolean {
  return ipa !== undefined && SEGMENTS[id]?.ipa === ipa;
}

const LONGEST = Math.max(...[...SPELLINGS.keys()].map((k) => k.length));
const TONES: Readonly<Record<string, number>> = { '\u0301': 1, '\u0300': 2, '\u030c': 4, '\u0302': 5 };

/** Sounds that occur in these forms. */
export function soundsIn(forms: Iterable<Form>): Set<number> {
  const out = new Set<number>();
  for (const f of forms) for (let i = 0; i < f.length; i++) out.add(f.charCodeAt(i) & SEG_MASK);
  return out;
}

/** Which sounds these letters may mean, the likeliest first. */
function meant(letters: string, known: ReadonlySet<number>): number[] {
  const list = SPELLINGS.get(letters) ?? [];
  // Whoever goes to the trouble of a special letter means it.
  const exact = /[^a-z']/.test(letters);
  return list
    .map((x, i) => ({ id: x.id, at: i - (known.has(x.id) ? 100 : 0) - (exact && x.rank === 0 ? 1000 : 0) }))
    .sort((a, b) => a.at - b.at)
    .map((x) => x.id);
}

export function readTyped(text: string, known: ReadonlySet<number> = new Set()): Typed {
  const s = flat(text.trim().toLowerCase());
  const read: { ids: number[]; tone: number; stress: boolean }[] = [];
  let stress = false;
  for (let i = 0; i < s.length; ) {
    const ch = s[i]!;
    if (/[\s.\-/[\]·]/.test(ch)) {
      i++;
      continue;
    }
    if (ch === 'ˈ') {
      stress = true;
      i++;
      continue;
    }
    let took = 0;
    let ids: number[] = [];
    for (let n = Math.min(LONGEST, s.length - i); n > 0 && took === 0; n--) {
      const letters = s.slice(i, i + n);
      if (!SPELLINGS.has(letters)) continue;
      const list = meant(letters, known);
      // Several plain letters are one sound if everybody reads them so, or if one has heard that sound.
      if (n > 1 && /^[a-z']+$/.test(letters) && !ONE.has(letters) && !(list.some((id) => known.has(id)) || /^(.)\1$/.test(letters))) continue;
      // Two marks may belong to the vowel before them in another way: a tone is read below.
      [took, ids] = [n, list];
    }
    if (took === 0) return { form: formOf(read), others: [], wrong: ch };
    i += took;
    let tone = 0;
    while (i < s.length && s[i]! in TONES) tone = TONES[s[i++]!]!;
    if (s[i] === 'ː') {
      ids = longer(ids);
      i++;
    }
    read.push({ ids, tone, stress });
    if (SEGMENTS[ids[0]!]?.kind === 'V') stress = false;
  }
  const form = formOf(read);
  const others: Form[] = [];
  read.forEach((x, i) => {
    for (const id of x.ids.slice(1)) {
      // Only what one has heard, or, where nothing was heard yet, the letters of the handbook.
      if (!known.has(id) || others.length >= 4) continue;
      others.push(formOf(read.map((y, k) => (k === i ? { ...y, ids: [id] } : y))));
    }
  });
  return { form, others };
}

const longer = (ids: readonly number[]): number[] => ids.map((id) => (SEGMENTS[id]?.kind === 'V' ? id | 1 : id));

function formOf(read: readonly { ids: number[]; tone: number; stress: boolean }[]): Form {
  let out = '';
  for (const { ids, tone, stress } of read) {
    const id = ids[0]!;
    const vowel = SEGMENTS[id]?.kind === 'V';
    out += String.fromCharCode(id | (vowel ? (tone << TONE_SHIFT) | (stress ? STRESS_BIT : 0) : 0));
  }
  return out;
}

/** Letters one cannot type on every keyboard, of the sounds one has heard: to be offered beside the field. */
export function rareLetters(known: ReadonlySet<number>): string[] {
  const out: string[] = [];
  for (const id of [...known].sort((a, b) => a - b)) {
    const s = SEGMENTS[id];
    if (!s || (s.kind === 'V' && (s.long || s.nasal))) continue;
    const letters = scholar(String.fromCharCode(id));
    if (/[^a-z]/.test(letters)) out.push(letters);
  }
  return out;
}
