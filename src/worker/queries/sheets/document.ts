/** One text: the thing it is written on, who wrote it to whom, what it says word by word, and what in it is not so. */
import { inForce } from '../../../script/draft.ts';
import type { SignToken } from '../../../script/types.ts';
import type { Claim, Doc, DocPlan, Genre, Support } from '../../../text/index.ts';
import { nameCase, scholar } from '../../../tongue/phon/index.ts';
import type { World } from '../../../world.ts';
import { plainGloss } from '../grammar.ts';
import { bare, libraryOf, linked } from '../library.ts';
import { an, count, grouped, upper } from '../prose.ts';
import { patient, type Quiet, type Steps } from '../query.ts';
import { glue, listed, rich, type Paper, type Part, type Ref, type Rich, type SaidLine, type SheetModel, type TextWord } from '../rich.ts';
import { gloss, Teller } from '../teller.ts';
import { signIn, wearing } from '../writing.ts';
import { USUAL } from '../../../view/tablet/body.ts';
import { marked } from './places.ts';

export const THING: Record<Support, string> = {
  tablet: 'clay tablet', cylinder: 'clay cylinder', potsherd: 'piece of a broken pot', vessel: 'jar', stela: 'standing stone', wall: 'stone of a wall', rock: 'rock face', statue: 'statue', seal: 'seal stone', bronze: 'sheet of bronze',
  lead: 'sheet of lead', bone: 'bone', wood: 'wooden board', papyrus: 'sheet of papyrus', skin: 'skin', leaf: 'palm leaf', coin: 'coin', ring: 'ring',
};
export const PLACE: Record<DocPlan['place'], string> = { palace: 'the palace', temple: 'a temple', house: 'a house', market: 'the market', gate: 'the town gate', tomb: 'a tomb', workshop: 'a workshop', school: 'a school', open: 'under the open sky' };

/** Over a list of other texts from such a place. */
const ALSO: Record<DocPlan['place'], string> = { palace: 'Also written in the palace', temple: 'Also written in the temples', house: 'Also written in the houses', market: 'Also written at the market', gate: 'Also set up at the gate', tomb: 'Also written for the tombs', workshop: 'Also written in the workshops', school: 'Also written in the school', open: 'Also written under the open sky' };

/** One and many of each kind of text. */
export const GENRE: Record<Genre, [one: string, many: string]> = {
  receipt: ['receipt', 'receipts'], 'ration-list': ['ration list', 'ration lists'], inventory: ['inventory', 'inventories'], contract: ['contract', 'contracts'], 'letter-royal': ['letter of a king', 'letters of kings'],
  'letter-private': ['private letter', 'private letters'], 'letter-merchant': ['merchant\u2019s letter', 'merchants\u2019 letters'], 'king-list': ['king list', 'king lists'], annals: ['book of annals', 'books of annals'],
  'royal-inscription': ['royal inscription', 'royal inscriptions'], dedication: ['dedication', 'dedications'], treaty: ['treaty', 'treaties'], law: ['law', 'laws'], boundary: ['boundary stone', 'boundary stones'], epitaph: ['epitaph', 'epitaphs'],
  curse: ['curse', 'curses'], hymn: ['hymn', 'hymns'], lament: ['lament', 'laments'], myth: ['tale of the gods', 'tales of the gods'], omen: ['omen', 'omens'], school: ['school text', 'school texts'], label: ['label', 'labels'],
  graffito: ['scribble on a wall', 'scribbles on walls'], prayer: ['prayer', 'prayers'], proverb: ['collection of proverbs', 'collections of proverbs'], recipe: ['recipe', 'recipes'], 'last-word': ['last message', 'last messages'],
};

const ROUND: ReadonlySet<Support> = new Set<Support>(['cylinder', 'vessel', 'seal', 'ring']);
/** What cannot be carried away stands where it was made. */
const FIXED: Partial<Record<Support, string>> = { rock: 'by', stela: 'in', wall: 'in', statue: 'in' };

const TOWN = 65536;

export function hasDocument(w: World, id: number): boolean {
  const town = Math.floor(id / TOWN);
  return town < w.history.settlements.length && libraryOf(w).plansOf(town)[id % TOWN] !== undefined;
}

export const paperRef = (w: World, plan: DocPlan): Ref => ({ to: 'document', id: plan.id, text: bare(libraryOf(w).title(plan)) });
export const paper = (w: World, plan: DocPlan): Paper => ({ ref: paperRef(w, plan), year: plan.year, what: `${THING[plan.support]}, ${PLACE[plan.place]}` });

export function documentSheet(reader: Teller, id: number): SheetModel {
  const w = reader.world;
  const library = libraryOf(w);
  const doc = library.doc(id);
  const { plan } = doc;
  // Names as they were when it was written, whatever year the reader has come from.
  const t = reader.in(plan.year);

  const { width, height } = USUAL[plan.support];
  const parts: Part[] = [{ t: 'later', head: '', ask: { query: 'object', args: { doc: id } }, size: [width, height] }, says(t, doc), { t: 'later', head: 'Word by word', ask: { query: 'wording', args: { doc: id } } }];
  const near = beside(t, plan);
  if (near) parts.push(near);
  const place = marked(w, [w.history.settlements[plan.at]!.cell], 1400);
  return { kind: 'document', id, title: bare(doc.title), opening: opening(t, doc), parts, ...(place ? { place } : {}), life: [plan.year, plan.year + 1] };
}

/** Everything on it has to be drawn once before it can be laid out, and that takes a second or two. */
function* drawing(w: World, { plan, versions }: Doc): Quiet<void> {
  for (const v of versions) {
    yield* wearing(w, w.scripts.scripts[v.script]!, plan.year, v.tool);
    for (const sign of new Set(v.lines.flatMap((l) => l.map((x) => x.sign)))) {
      signIn(w, w.scripts.sign(sign), plan.year, v.tool);
      yield;
    }
  }
}

/** The thing itself, as large as its text asked for. */
export const object = patient('scripts', function* (w: World, { doc: id }: { doc: number }): Steps<Part[]> {
  const library = libraryOf(w);
  const doc = library.doc(id);
  yield* drawing(w, doc);
  const { width, height } = library.thing(id);
  const { support } = doc.plan;
  return [{ t: 'object', doc: id, size: [Math.round(width), Math.round(height)], caption: [`${upper(THING[support])}, ${measure(width)} by ${measure(height)}.`], note: `The ${THING[support]} under a lamp`, round: ROUND.has(support) }];
});

/** Its text, word by word and sign by sign. */
export const wording = patient('scripts', function* (w: World, { doc: id }: { doc: number }): Steps<Part[]> {
  const doc = libraryOf(w).doc(id);
  yield* drawing(w, doc);
  return [words(new Teller(w, doc.plan.year), doc)];
});

const measure = (mm: number): string => (mm < 1000 ? `${mm < 100 ? Math.round(mm) : Math.round(mm / 10) * 10} mm` : `${(mm / 1000).toFixed(1)} m`);

function opening(t: Teller, doc: Doc): Rich[] {
  const { plan } = doc;
  const w = t.world;
  const thing = an(THING[plan.support]);
  const by = FIXED[plan.support];
  const where = by === 'in' && (plan.place === 'market' || plan.place === 'gate') ? 'at' : (by ?? 'from');
  const from = plan.place === 'open' ? rich`near ${t.town(plan.at)}` : rich`${where} ${PLACE[plan.place]} at ${t.town(plan.at)}`;
  const tongues = doc.versions.map((v) => t.language(v.lect));
  const scripts = [...new Set(doc.versions.map((v) => v.script))].map((s) => t.script(s));
  const out: Rich[] = [rich`${upper(thing)} ${from}, written in ${plan.year} in ${listed(tongues)}, in ${listed(scripts)}.`];

  const speaks = plan.voice?.t === 'person' ? t.person(plan.voice.id) : undefined;
  const { training, care } = plan.scribe;
  const hand = training > 0.85 ? 'a master of the signs' : training > 0.6 ? 'somebody who had been to school' : training > 0.35 ? 'somebody who had learned a little' : 'somebody who wrote by ear and forgot signs';
  const how = care > 0.75 ? ', with great care' : care < 0.3 ? ', in haste' : '';
  out.push(rich`${speaks ? rich`${speaks} speaks in it. ` : ''}It was put down by ${hand}${how}.`);

  if (plan.copyOf !== undefined) {
    const first = libraryOf(w).corpus.writers.plan(plan.copyOf);
    if (first) out.push(rich`It is a copy of ${paperRef(w, first)}${first.year < plan.year ? `, ${plan.year - first.year} years older` : ''}${first.at === plan.at ? '' : rich`, which was kept at ${t.town(first.at)}`}.`);
  }
  const old = plan.versions.find((v) => v.asOf !== undefined && v.asOf < plan.year - 60);
  if (old) out.push([`Its language was old when it was written: people had spoken so ${plan.year - old.asOf!} years before.`]);
  const flaws = doc.claims.filter((c) => c.honesty !== 'true' && c.truth);
  if (flaws.length > 0) out.push([`${upper(count(flaws.length, 'thing'))} in it ${flaws.length === 1 ? 'is' : 'are'} not as it says.`]);
  return out;
}

// ---------------------------------------------------------------------------------------------------------------
// What it says
// ---------------------------------------------------------------------------------------------------------------

const FLAW: Record<Exclude<Claim['honesty'], 'true'>, string> = { inflated: 'Too much', false: 'Not so', omits: 'Not said', legend: 'A legend' };

function says(t: Teller, doc: Doc): Part {
  const { events } = t.world.history;
  const lines: SaidLine[] = doc.english.map((e, i) => {
    const claims = doc.claims.filter((c) => c.utt === i);
    const told = claims.find((c) => c.event !== undefined && events[c.event]);
    const flaws = claims.flatMap((c) => (c.honesty === 'true' || !c.truth ? [] : [{ what: FLAW[c.honesty], truth: linked(upper(c.truth)) }]));
    return { text: linked(e), flaws, ...(told ? { event: { id: told.event!, year: events[told.event!]!.year } } : {}) };
  });
  return { t: 'says', head: 'What it says', lines, text: [] };
}

// ---------------------------------------------------------------------------------------------------------------
// Word by word
// ---------------------------------------------------------------------------------------------------------------

/** What the signs of one word were meant for, as the handbooks write it. Figures are added up as whoever reads them does. */
function readings(tokens: readonly SignToken[], placed: boolean): TextWord['read'] {
  const out: TextWord['read'] = [];
  let run = 0;
  tokens.forEach((t, i) => {
    const r = t.reading;
    if (r.t === 'num') {
      run = tokens[i - 1]?.reading.t !== 'num' ? r.n : placed ? run * 10 + r.n : run + r.n;
      if (tokens[i + 1]?.reading.t !== 'num') out.push({ text: grouped(run), as: 'num' });
    } else if (r.t === 'word') out.push({ text: gloss(r.concept), as: 'word' });
    else if (r.t === 'class') out.push({ text: gloss(r.field), as: 'class' });
    else if (r.t === 'sound') out.push({ text: r.form === '' ? '\u2013' : scholar(r.form), as: 'sound' });
  });
  return out;
}

function nameOf(t: Teller, w: Doc['versions'][number]['words'][number]): Ref | undefined {
  const n = w.name;
  switch (n?.t) {
    case 'person':
      return t.person(n.id);
    case 'settlement':
      return t.town(n.id);
    case 'polity':
      return t.state(n.id);
    case 'people':
      return t.people(n.id);
    default:
      return undefined;
  }
}

function words(t: Teller, doc: Doc): Part {
  const w = t.world;
  const { plan } = doc;
  // Where every sign stands on the object, by version, line and place in the line.
  const spots = new Map<string, [number, number, number, number]>();
  for (const s of libraryOf(w).places(plan.id)) spots.set(`${s.version} ${s.line} ${s.nth}`, [s.x, s.y, s.x + s.glyph.width * s.size, s.y + s.size]);
  return {
    t: 'words', head: 'Word by word', doc: plan.id,
    versions: doc.versions.map((v, version) => {
      const signs: Record<number, ReturnType<typeof signIn>> = {};
      const script = w.scripts.scripts[v.script]!;
      const placed = script.numerals.kind === 'positional';
      const upright = inForce(script.direction, plan.year)!.dir.startsWith('ttb');
      // Whoever is short of room writes on without a break, so that the lines on the object are not those of the text.
      let row = 0;
      let last: [across: number, size: number] | undefined;
      const lines = v.lines.map((line, n): TextWord[] => {
        const out: TextWord[] = [];
        for (let i = 0; i < line.length; ) {
          let j = i + 1;
          while (j < line.length && line[j]!.word === line[i]!.word) j++;
          const word = v.words[line[i]!.word];
          if (word) {
            const box: TextWord['box'] = [Infinity, Infinity, -Infinity, -Infinity];
            let begins: number | undefined;
            for (let k = i; k < j; k++) {
              const { sign } = line[k]!;
              signs[sign] ??= signIn(w, w.scripts.sign(sign), plan.year, v.tool);
              const s = spots.get(`${version} ${n} ${k}`);
              if (!s) continue;
              [box[0], box[1], box[2], box[3]] = [Math.min(box[0], s[0]), Math.min(box[1], s[1]), Math.max(box[2], s[2]), Math.max(box[3], s[3])];
              // Marks that ride on a sign stand higher or lower than it without beginning a line.
              const here: [number, number] = upright ? [(s[0] + s[2]) / 2, s[3] - s[1]] : [(s[1] + s[3]) / 2, s[3] - s[1]];
              if (!last || Math.abs(here[0] - last[0]) > Math.max(here[1], last[1]) * 0.8) begins ??= ++row;
              last = here;
            }
            const name = word.name && (nameOf(t, word) ?? nameCase(word.form));
            const parts = word.morphs.length === 0 ? [{ form: scholar(word.form), gloss: '' }] : word.morphs.map((m) => ({ form: m.form === '' ? '\u2205' : scholar(m.form), gloss: plainGloss(m.gloss, m.kind === 'stem') }));
            out.push({
              signs: line.slice(i, j).map((x) => x.sign), read: readings(line.slice(i, j), placed), form: scholar(word.form), say: word.form, parts, ...(name ? { name } : {}),
              box: box.map((x) => Math.round(x * 10) / 10) as TextWord['box'], ...(begins ? { row: begins } : {}),
            });
          }
          i = j;
        }
        return out;
      });
      return { language: t.language(v.lect), script: t.script(v.script), signs, lines };
    }),
  };
}

// ---------------------------------------------------------------------------------------------------------------
// Around it
// ---------------------------------------------------------------------------------------------------------------

/** What was written in the same place at about the same time. */
function beside(t: Teller, plan: DocPlan): Part | undefined {
  const w = t.world;
  const all = libraryOf(w).plansOf(plan.at);
  const at = plan.id % TOWN;
  const near: DocPlan[] = [];
  for (let d = 1; near.length < 6 && d < 60; d++)
    for (const p of [all[at - d], all[at + d]]) if (p && p.place === plan.place && Math.abs(p.year - plan.year) < 40 && near.length < 6) near.push(p);
  near.sort((a, b) => a.year - b.year || a.id - b.id);
  if (near.length === 0) return undefined;
  return { t: 'list', head: ALSO[plan.place], show: 6, rows: near.map((p) => ({ left: String(p.year), text: glue(paperRef(w, p), `, ${THING[p.support]}`) })) };
}
