/**
 * The other half of the text stage: a composition becomes words in the language of its writer and signs in the script of
 * his town, laid out as the stuff allows on which it is written. Everything is made when somebody asks for it.
 */
import { Lru } from '../kernel/index.ts';
import type { Tool, Script, Scripts, SignToken } from '../script/types.ts';
import type { Tongues, WordToken } from '../tongue/types.ts';
import { countedIn } from './counted.ts';
import { withRows } from './rows.ts';
import type { Composition, Corpus, Doc, DocId, DocPlan, DocVersion, Genre, Support, Writers } from './types.ts';

/** How old-fashioned and ornate the language is. */
const REGISTER: Partial<Record<Genre, number>> = {
  hymn: 0.9, myth: 0.85, prayer: 0.7, law: 0.7, lament: 0.75, 'royal-inscription': 0.65, treaty: 0.6, omen: 0.6, dedication: 0.55, curse: 0.5, boundary: 0.5, epitaph: 0.45, annals: 0.45, 'king-list': 0.4, proverb: 0.4, 'letter-royal': 0.35, recipe: 0.3, contract: 0.25, school: 0.4,
};
/** How much is left to word signs: accounts are for people who know what is meant, a hymn has to be sung. */
const TERSE: Partial<Record<Genre, number>> = {
  receipt: 1, 'ration-list': 1, inventory: 1, label: 0.95, omen: 0.8, 'king-list': 0.8, recipe: 0.75, contract: 0.65, annals: 0.6, 'royal-inscription': 0.6, dedication: 0.6, boundary: 0.6, treaty: 0.5, law: 0.5, 'letter-royal': 0.45, 'letter-merchant': 0.45, 'letter-private': 0.35, epitaph: 0.5, curse: 0.35,
  hymn: 0.2, myth: 0.25, prayer: 0.25, lament: 0.2, proverb: 0.3, graffito: 0.4, school: 0.5, 'last-word': 0.25,
};

/** Texts in which clerks draw what they count: accounts, and whatever holds lists like theirs. */
const LISTS: ReadonlySet<Genre> = new Set(['receipt', 'ration-list', 'inventory', 'label', 'contract', 'treaty', 'letter-merchant']);

/** Texts that bind somebody. */
const DEEDS: ReadonlySet<Genre> = new Set(['contract', 'treaty']);

/** Signs that fit on a line, and whether every item or sentence begins a new one. */
const LAYOUT: Record<Support, { signs: number; items: boolean }> = {
  tablet: { signs: 11, items: true }, cylinder: { signs: 14, items: false }, potsherd: { signs: 9, items: true }, vessel: { signs: 60, items: false }, stela: { signs: 22, items: false }, wall: { signs: 30, items: false }, rock: { signs: 18, items: false }, statue: { signs: 12, items: false },
  seal: { signs: 3, items: false }, bronze: { signs: 14, items: false }, lead: { signs: 16, items: false }, bone: { signs: 8, items: true }, wood: { signs: 16, items: true }, papyrus: { signs: 26, items: true }, skin: { signs: 24, items: true }, leaf: { signs: 36, items: false }, coin: { signs: 12, items: false },
  ring: { signs: 5, items: false },
};

const last = <T extends { from: number }>(list: readonly T[], year: number): T => {
  let out = list[0]!;
  for (const x of list) if (x.from <= year) out = x;
  return out;
};

/** What the signs are made with on a certain stuff, by people who have this script. */
export function toolFor(support: Support, script: Script, year: number): Tool {
  const own = last(script.tool, year).tool;
  const at = script.second && script.second.from <= year ? script.second.tool : undefined;
  const known = [own, ...(at ? [at] : []), ...script.tool.filter((t) => t.from <= year).map((t) => t.tool).reverse()];
  const pick = (fits: readonly Tool[]): Tool => known.find((t) => fits.includes(t)) ?? fits[0]!;
  switch (support) {
    case 'tablet':
    case 'cylinder':
      return pick(['point-clay', 'reed-clay']);
    case 'potsherd':
    case 'vessel':
      return pick(['pen', 'brush', 'point-clay']);
    case 'lead':
      return 'point-clay';
    case 'bone':
      return 'knife-wood';
    case 'papyrus':
    case 'skin':
      return pick(['pen', 'brush']);
    case 'wood':
      return pick(['knife-wood', 'brush', 'pen']);
    case 'leaf':
      return 'leaf-stylus';
    default:
      return 'chisel';
  }
}

/** So much one has to have learnt before one is trusted with ink. */
const INK = 0.45;

/** With what a document was written. Children scratch on their sherds with whatever is pointed. */
export const toolOf = (plan: DocPlan, script: Script): Tool => (plan.place === 'school' && plan.support === 'potsherd' && plan.scribe.training < INK ? 'point-clay' : toolFor(plan.support, script, plan.year));

/**
 * Breaks a text into lines, between words. Where every item begins a new line, one that is a little too long is squeezed
 * in and a longer one is shared out evenly; elsewhere lines are as full as they get.
 */
function lines(tokens: readonly SignToken[], words: readonly WordToken[], support: Support, room: (t: SignToken) => number): SignToken[][] {
  const { signs, items } = LAYOUT[support];
  const out: SignToken[][] = [];
  const size = (list: readonly SignToken[]): number => list.reduce((n, t) => n + room(t), 0);
  // Words with the mark that parts them from the next, and only what is longer than any line cut in two.
  const pieces: { tokens: SignToken[]; end: boolean }[] = [];
  for (let i = 0; i < tokens.length; ) {
    let j = i + 1;
    while (j < tokens.length && tokens[j]!.word === tokens[i]!.word) j++;
    let rest = tokens.slice(i, j);
    const last = pieces[pieces.length - 1];
    if (rest[0]!.word < 0) last?.tokens.push(...rest);
    else {
      while (size(rest) > signs * 1.4) {
        let k = 0;
        for (let n = 0; k < rest.length && (n < signs || room(rest[k]!) < 0.3); k++) n += room(rest[k]!);
        pieces.push({ tokens: rest.slice(0, k), end: false });
        rest = rest.slice(k);
      }
      const { word } = tokens[i]!;
      const next = j < tokens.length ? (tokens[j]!.word < 0 ? tokens[j + 1]?.word : tokens[j]!.word) : undefined;
      // An item may end with words for which nothing was written.
      if (rest.length > 0) pieces.push({ tokens: rest, end: next === undefined || words.slice(word, next).some((w) => w.end) });
    }
    i = j;
  }
  const lay = (list: readonly SignToken[][], width: number): void => {
    let line: SignToken[] = [];
    const next = (): void => {
      // A mark between two words has nothing to part at the end of a line.
      while (line.length > 0 && line[line.length - 1]!.word < 0) line.pop();
      if (line.length > 0) out.push(line);
      line = [];
    };
    for (const w of list) {
      if (line.length > 0 && size(line) + size(w) > width * 1.15) next();
      line.push(...w);
    }
    next();
  };
  if (!items) lay(pieces.map((p) => p.tokens), signs);
  else
    for (let i = 0; i < pieces.length; ) {
      let j = i;
      while (j < pieces.length - 1 && !pieces[j]!.end) j++;
      const item = pieces.slice(i, j + 1).map((p) => p.tokens);
      const all = item.reduce((n, w) => n + size(w), 0);
      lay(item, all <= signs * 1.35 ? all : all / Math.ceil(all / signs));
      i = j + 1;
    }
  return out;
}

export function makeCorpus(writers: Writers, tongues: Tongues, scripts: Scripts): Corpus {
  const known = new Lru<DocId, Doc>(400);

  const version = (plan: DocPlan, v: DocPlan['versions'][number], { utterances, english, lesson }: Composition): DocVersion | undefined => {
    const script = scripts.current(v.tradition, plan.year);
    if (!script) return undefined;
    const year = v.asOf ?? plan.year;
    const lect = tongues.lectOf(v.comm, year);
    const said = tongues.realise(utterances, lect, year, { salt: String(plan.id), register: REGISTER[plan.genre] ?? 0.1 });
    const signs = scripts.write(said, script.id, lect, year, plan.scribe, {
      terse: TERSE[plan.genre] ?? 0.5,
      ...(LISTS.has(plan.genre) || lesson ? { counted: countedIn(utterances, said), office: { town: plan.at, place: plan.place }, deed: DEEDS.has(plan.genre) } : {}),
      ...(lesson ? { lesson } : {}),
    });
    // A child leaves room at the edge, and its signs are large.
    const rows = utterances.some((u) => u.t === 'signs') ? withRows(utterances, { words: said, tokens: signs }, plan, scripts, script, lect, year, Math.round(0.8 * LAYOUT[plan.support].signs)) : undefined;
    const { words, tokens } = rows ?? { words: said, tokens: signs };
    // Only the script knows which signs stand in a row, so their line of the translation is written here.
    for (const [utt, line] of rows?.english ?? []) if (v === plan.versions[0]) english[utt] = line;
    // Marks sit on their letters, and small strokes stand close together.
    const room = (t: SignToken): number => (scripts.sign(t.sign).mark !== undefined ? 0.15 : t.reading.t === 'num' ? 0.4 : t.reading.t === 'mark' ? 0.3 : 1);
    return { lect, script: script.id, words, lines: lines(tokens, words, plan.support, room), tool: toolOf(plan, script) };
  };

  return {
    writers,
    doc(id) {
      let doc = known.get(id);
      if (!doc) {
        const plan = writers.plan(id);
        const text = writers.compose(plan);
        doc = { ...text, plan, versions: plan.versions.flatMap((v) => version(plan, v, text) ?? []) };
        known.set(id, doc);
      }
      return doc;
    },
  };
}
