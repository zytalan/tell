/**
 * What only the whole language can tell: how it builds words and sentences, and the full list of its words. Both take
 * longer than a sheet may, so they are asked for by themselves.
 */
import { originLine, sketch, type SketchSection, type SketchTable } from '../../tongue/grammar/index.ts';
import type { LectId } from '../../tongue/index.ts';
import { scholar } from '../../tongue/phon/index.ts';
import { FIELD, SIZE } from '../../tongue/tables.ts';
import type { Morph } from '../../tongue/types.ts';
import type { World } from '../../world.ts';
import { query } from './query.ts';
import type { Cited, Part, Ref, Rich, Sentence } from './rich.ts';
import { Teller } from './teller.ts';

type Cell = SketchTable['rows'][number]['cells'][number];

/** The abbreviations of glosses in words that need no table to look them up in. */
const PLAIN: Record<string, string> = {
  PL: 'several', SG: 'one', DEF: 'the', INDEF: 'a', PST: 'past', PRS: 'now', FUT: 'will', PFV: 'done', PROG: 'going on', HAB: 'usually', IMP: 'do', OPT: 'may', DIR: 'seen', HRS: 'heard', INFR: 'guessed', PASS: 'is done to', CAUS: 'make', NEG: 'not', INF: 'to',
  PTCP: 'doing', CVB: 'while', PROH: 'do not', Q: 'question', REL: 'who', ORD: 'in order', '1SG': 'I', '2SG': 'you', '3SG': 'he', '1PL': 'we', '2PL': 'you all', '3PL': 'they', O: 'acted on', POSS: 'owner', NOM: 'who', ACC: 'whom', ERG: 'by whom', ABS: 'who', GEN: 'of', DAT: 'to',
  LOC: 'in', ABL: 'from', ALL: 'toward', INS: 'with', COM: 'with', VOC: 'oh', LINK: 'and',
};

/** "PST.3SG" as "past, he"; a meaning stays as it is. */
export function plainGloss(gloss: string, stem: boolean): string {
  // A stem may have an ending melted into it: "give.PFV".
  const words = gloss.replace(/^[a-z]+:/, '').split('.');
  const known = words.map((g) => PLAIN[g] ?? (/^CL\d/.test(g) ? `kind ${g.slice(2)}` : g.toLowerCase().replace(/-/g, ' ')));
  return stem ? words.map((g, i) => (i > 0 && /^[0-9A-Z]+$/.test(g) ? `, ${known[i]}` : `${i > 0 ? ' ' : ''}${known[i]}`)).join('') : known.join(', ');
}

/** Words between asterisks are quoted from the language; the rest is English. */
export function quoted(text: string): Rich {
  const s = text.replace(/"([^"]+)"/g, '“$1”').replace(/since -(\d)/g, 'since \u2212$1').replace(/^(“?)([a-z])/, (_, q: string, x: string) => q + x.toUpperCase());
  return s.split('*').map((x, i): string | Cited => (i % 2 ? { cite: x } : x)).filter((x) => x !== '');
}

const parts = (morphs: readonly Morph[], form: string): Sentence['words'][number]['parts'] =>
  morphs.length === 0 ? [{ form: scholar(form), gloss: '' }] : morphs.map((m) => ({ form: m.form === '' ? '∅' : scholar(m.form), gloss: plainGloss(m.gloss, m.kind === 'stem') }));

/** The word with the most to take apart. */
function longest(sections: readonly SketchSection[]): Sentence | undefined {
  let best: { cell: Cell; english: Rich; n: number } | undefined;
  for (const s of sections)
    for (const t of s.tables)
      for (const r of s.id === 'verbs' || s.id === 'nouns' ? t.rows : [])
        r.cells.forEach((cell, k) => {
          const n = cell.morphs.filter((m) => m.form !== '').length;
          if (n >= 3 && (!best || n > best.n)) best = { cell, n, english: quoted(`${t.caption}: ${[r.label, t.columns[k]].filter(Boolean).join(', ')}`) };
        });
  return best && { words: [{ parts: parts(best.cell.morphs.filter((m) => m.form !== ''), best.cell.form), say: best.cell.form }], english: best.english };
}

export const grammar = query('tongues', (w: World, { lect, year }: { lect: LectId; year: number }): Part[] => {
  const { sections } = sketch(w.tongues.speech(lect, year));
  const of = (...ids: SketchSection['id'][]): SketchSection[] => ids.flatMap((id) => sections.filter((s) => s.id === id));
  const out: Part[] = [];
  const [sentence] = of('sentence');
  if (sentence)
    out.push({
      t: 'gloss', head: 'How a sentence is said', text: sentence.text.map(quoted),
      sentences: sentence.examples.map((e) => ({ words: e.words.map((x) => ({ parts: parts(x.morphs, x.form), say: x.form })), english: [`“${e.en}”`] })),
    });
  const built = of('nouns', 'verbs', 'adjectives', 'words', 'numbers');
  const apart = longest(sections);
  // One table of each kind first: a reader who looks at two of them has seen a noun and a verb.
  const tables = built.flatMap((s) => s.tables.map((t, k) => ({ t, k }))).sort((a, b) => Number(a.k > 0) - Number(b.k > 0)).map((x) => x.t);
  out.push({
    t: 'endings', head: 'How a word is built', text: built.flatMap((s) => s.text.map(quoted)), ...(apart ? { apart } : {}),
    tables: tables.map((t) => ({ caption: quoted(t.caption), columns: t.columns, rows: t.rows.map((r) => ({ label: r.label, cells: r.cells.map((c) => scholar(c.form)) })) })),
    origins: of('origins').flatMap((s) => s.origins.map((o) => {
      const [left, ...rest] = originLine(o).split(': ');
      return { left: left!.replaceAll('*', ''), text: quoted(rest.join(': ')) };
    })),
  });
  // Two examples for each thing that is odd, in the sentence that says what is odd.
  const odd: Rich[] = [];
  let shown = 0;
  for (const text of of('odd').flatMap((s) => s.text)) {
    if (!text.startsWith('*')) {
      odd.push(quoted(text));
      shown = 0;
    } else if (odd.length > 0 && shown++ < 2) odd[odd.length - 1]!.push(' ', ...quoted(text));
  }
  if (odd.length > 0) out.push({ t: 'prose', head: 'What is odd', text: odd });
  return out;
});

/** Every word of a language in a year, by what it is about. */
export const dictionary = query('tongues', (w: World, { lect, year }: { lect: LectId; year: number }): { field: string; words: Ref[] }[] => {
  const t = new Teller(w, year);
  const { annals } = w.tongues;
  const fields = new Map<string, Ref[]>();
  for (let c = 0; c < SIZE; c++) {
    const lexeme = annals.wordAt(lect, c, year);
    if (lexeme < 0) continue;
    const r = t.word(lexeme, lect, year, true, c);
    const list = fields.get(FIELD[c]!);
    if (list) list.push(r);
    else fields.set(FIELD[c]!, [r]);
  }
  return [...fields].map(([field, words]) => ({ field, words: words.sort((a, b) => (a.means! < b.means! ? -1 : 1)) }));
});

