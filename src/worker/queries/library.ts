/**
 * Everything that was written in a world. Texts are planned town by town and composed one by one, when somebody asks for
 * them; what has been composed is kept for a while.
 *
 * Names in the English of a text are marked with what they name, so that the sheet can make links of them.
 */
import type { NameRef } from '../../history/types.ts';
import { ObjectMaker } from '../../ruin/object.ts';
import type { Find, SeenSign } from '../../ruin/types.ts';
import { nameCase } from '../../tongue/phon/index.ts';
import { makeCorpus } from '../../text/corpus.ts';
import { makeWriters, type Corpus, type Doc, type DocId, type DocPlan, type Names } from '../../text/index.ts';
import type { ObjectSpec } from '../../view/tablet/types.ts';
import type { World } from '../../world.ts';
import { glue, type Bit, type Kind, type Rich } from './rich.ts';
import { Teller } from './teller.ts';

/** A name in a text stands between these: what it names, what it is called, and the end. */
const [NAME, CALLED, OVER] = ['\ue000', '\ue001', '\ue002'];
const KINDS: Partial<Record<NameRef['t'], Kind>> = { person: 'person', settlement: 'town', polity: 'state', people: 'people', deity: 'god', landmark: 'landmark' };

export interface Library {
  corpus: Corpus;
  doc(id: DocId): Doc;
  /** Everything written at a town, in the order of time. */
  plansOf(town: number): readonly DocPlan[];
  /** What a text is called, without composing it in its language. */
  title(plan: DocPlan): string;
  /** The thing a text was written on, whole and as it was when it was made. */
  thing(id: DocId): ObjectSpec;
  /** Where each of its signs stands on it. */
  places(id: DocId): SeenSign[];
}

const libraries = new WeakMap<World, Library>();

export function libraryOf(w: World): Library {
  let out = libraries.get(w);
  if (!out) libraries.set(w, (out = furnish(w)));
  return out;
}

function furnish(w: World): Library {
  // Names are written as they were said when the text was: whoever composes one says first which.
  let teller = new Teller(w, 0);
  let comm = 0;
  const names: Names = (r) => {
    const { text, id } = called(teller, r, comm);
    const kind = KINDS[r.t];
    return kind ? `${NAME}${kind} ${id}${CALLED}${text}${OVER}` : text;
  };
  const writers = makeWriters(w.planet, w.history, names);
  const about = (plan: DocPlan): void => {
    if (teller.year !== plan.year) teller = new Teller(w, plan.year);
    comm = plan.versions[0]?.comm ?? w.chronicle.peopleOf(plan.at, plan.year);
  };
  const corpus = makeCorpus(
    {
      ...writers,
      compose(plan) {
        about(plan);
        return writers.compose(plan);
      },
    },
    w.tongues,
    w.scripts,
  );
  const maker = new ObjectMaker(corpus, w.scripts);
  const titles = new Map<DocId, string>();
  /** The object maker lays out what an expedition finds. This is the find nobody makes: everything, on the day it was written. */
  const unbroken = (id: DocId): Find => {
    const { support } = corpus.doc(id).plan;
    return { doc: id, support, outline: [0, 0, 1, 0, 1, 1, 0, 1], wear: 0.05, scars: [], erased: [] } as Pick<Find, 'doc' | 'support' | 'outline' | 'wear' | 'scars' | 'erased'> as Find;
  };
  return {
    corpus,
    doc: (id) => corpus.doc(id),
    plansOf: (town) => writers.plansOf(town),
    title(plan) {
      let title = titles.get(plan.id);
      if (title === undefined) {
        about(plan);
        titles.set(plan.id, (title = writers.compose(plan).title));
      }
      return title;
    },
    thing: (id) => maker.spec(unbroken(id)),
    places: (id) => maker.signs(unbroken(id)),
  };
}

function called(t: Teller, r: NameRef, comm: number): { text: string; id: number } {
  switch (r.t) {
    case 'person':
      return { text: nameCase(t.personForm(r.id).form), id: r.id };
    case 'settlement':
      return { text: t.town(r.id).text, id: r.id };
    case 'polity':
      return { text: t.state(r.id).text, id: r.id };
    case 'people':
      return { text: t.people(r.id).text, id: r.id };
    case 'deity':
      return { text: t.god(r.id).text, id: r.id };
    case 'landmark':
      return { text: t.landmark(r.id, comm).text, id: r.id };
    default:
      return { text: nameCase(t.form(r, r.t === 'month' ? r.comm : comm, t.year).form), id: 0 };
  }
}

/** The English of a text with links where names stand. */
export function linked(text: string): Rich {
  const out: Bit[] = [];
  // Quotation marks are bent, but not the stop that some names have in them.
  const bent = (s: string): string => s.replace(/'/g, '\u2019').replace(/(^|[\s(\u201c])"/g, '$1\u201c').replace(/"/g, '\u201d');
  text.split(NAME).forEach((piece, i) => {
    const at = piece.indexOf(CALLED);
    const end = piece.indexOf(OVER);
    if (i === 0 || at < 0 || end < 0) {
      if (piece) out.push(bent(piece));
      return;
    }
    const [kind, id] = piece.slice(0, at).split(' ');
    out.push({ to: kind as Kind, id: Number(id), text: piece.slice(at + 1, end) });
    if (end + 1 < piece.length) out.push(bent(piece.slice(end + 1)));
  });
  return out;
}

/** The same without links, for titles. */
export const bare = (text: string): string => text.replace(new RegExp(`${NAME}[^${CALLED}]*${CALLED}|${OVER}`, 'g'), '');

/** Some sentences on end: from the first that speaks of one of these events, or from the first behind the address. */
export function quote(doc: Doc, events: ReadonlySet<number>, most = 5): Rich {
  const said = doc.english;
  const spoken = doc.claims.filter((c) => c.event !== undefined && events.has(c.event)).map((c) => c.utt);
  let at = spoken.length > 0 ? Math.min(...spoken) : said.findIndex((s) => !s.endsWith(','));
  if (at < 0 || at >= said.length) at = 0;
  const out: string[] = [];
  let i = at;
  for (; i < said.length && out.length < most; i++) if (!out.includes(said[i]!)) out.push(said[i]!);
  // Too short to say anything: then what stands before it belongs to it.
  while (out.length < Math.min(3, most) && at > 0) out.unshift(said[--at]!);
  return glue('\u201c', ...linked(out.join(' ').replace(/,$/, '')), i < said.length ? '\u00a0\u2026\u201d' : '\u201d');
}
