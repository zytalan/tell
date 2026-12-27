/**
 * What lies on the desk, what the hand is on, and what is written. A line in the notebook shows at once: the page writes it into its
 * own copy of the desk and tells the engine behind it, which has the last word. Only what changes the drawings or the sign list
 * (pieces joined, signs put together or taken apart) waits for the engine.
 */
import { batch, computed, signal } from '@preact/signals';
import type { Trial } from '../../../desk/follow.ts';
import type { FullRow } from '../../../desk/rows.ts';
import type { Hand, KnownId, MoundId, Notebook, PieceId, SpecimenId, TypeId, Value, Weight } from '../../../desk/types.ts';
import type { Action, DeskView, ScriptView } from '../../../game/types.ts';
import { aText } from '../../../text/kinds.ts';
import type { Genre } from '../../../text/types.ts';
import { bare } from '../../../tongue/phon/ipa.ts';
import type { Form } from '../../../tongue/types.ts';
import { address, go, point, type Digging } from '../../router.ts';
import { act, desk, lookAtDesk, undo, view } from '../play.ts';
import { corpusOf, figureOf, keyOf, sumsOf, typesOf, type Corpus, type Sum } from './corpus.ts';
import { believed, notebookOf, shownIn, type Tried } from './reading.ts';
import type { Appearing } from './ear.ts';
import type { FromScales, Likes, Near, Seen, ToScales } from './scales.worker.ts';
import { soundsIn } from './typed.ts';

// ---------------------------------------------------------------------------------------------------------------
// Where one is
// ---------------------------------------------------------------------------------------------------------------

export const SHEETS = ['text', 'signs', 'words', 'told', 'laws', 'order', 'student'] as const;
export type SheetName = (typeof SHEETS)[number];
export type Card = { t: 'sign'; type: TypeId } | { t: 'word'; word: string };

export interface Place {
  sheet: SheetName;
  piece?: PieceId;
  card?: Card;
}

const whole = (s: string | undefined): number | undefined => (s !== undefined && /^\d+$/.test(s) ? Number(s) : undefined);

/** `piece/12/word/3.4.5`, `signs/sign/7`, `sign/7`: the sheet or the piece first, then the card. */
export function placeOf(thing: readonly string[] | undefined): Place {
  const out: Place = { sheet: 'text' };
  const rest = [...(thing ?? [])];
  while (rest.length > 0) {
    const word = rest.shift()!;
    if (word === 'piece') {
      const n = whole(rest.shift());
      if (n !== undefined) out.piece = n;
    } else if (word === 'sign') {
      const n = whole(rest.shift());
      if (n !== undefined) out.card = { t: 'sign', type: n };
    } else if (word === 'word') {
      const w = rest.shift() ?? '';
      if (/^\d+(\.\d+)*$/.test(w)) out.card = { t: 'word', word: w.replace(/\./g, '-') };
    } else if ((SHEETS as readonly string[]).includes(word)) out.sheet = word as SheetName;
  }
  return out;
}

export function thingOf(p: Place): string[] {
  const out: string[] = p.sheet === 'text' ? (p.piece === undefined ? [] : ['piece', String(p.piece)]) : [p.sheet];
  if (p.card?.t === 'sign') out.push('sign', String(p.card.type));
  if (p.card?.t === 'word') out.push('word', p.card.word.replace(/-/g, '.'));
  return out;
}

const digging = computed((): Digging | undefined => (address.value.page === 'dig' ? address.value : undefined));
const place = computed((): Place => placeOf(digging.value?.thing));
export const sheet = computed((): SheetName => place.value.sheet);

/** The piece under the lamp stays there while another sheet lies in the middle. */
const lamp = signal<PieceId | undefined>(undefined);
const picked = signal<number | undefined>(undefined);

const words = (s: ScriptView): number => s.texts.reduce((n, t) => n + t.words.length, 0);
const main = computed((): ScriptView | undefined => [...(desk.value?.scripts ?? [])].sort((a, b) => words(b) - words(a))[0]);
const scriptOfPiece = (d: DeskView, piece: PieceId | undefined): ScriptView | undefined => (piece === undefined ? undefined : d.scripts.find((s) => s.texts.some((t) => t.piece === piece)));

/** What is asked for is there: a sign may have been put into another, a word may have fallen apart with it. */
export const card = computed((): Card | undefined => {
  const c = place.value.card;
  const d = desk.value;
  if (!c || !d) return undefined;
  if (c.t === 'sign') return (d.signs.types[c.type]?.members.length ?? 0) > 0 ? c : undefined;
  return typesOf(c.word).every((t) => (d.signs.types[t]?.members.length ?? 0) > 0) ? c : undefined;
});

/** The script at hand: that of the open card, else the one that was asked for, else that of the piece under the lamp, else the one with most to read. */
export const script = computed((): ScriptView | undefined => {
  const d = desk.value;
  if (!d) return undefined;
  const c = card.value;
  const type = c?.t === 'sign' ? c.type : c ? typesOf(c.word)[0] : undefined;
  const no = type === undefined ? picked.value : d.signs.types[type]?.script;
  return d.scripts.find((s) => s.script === no) ?? scriptOfPiece(d, place.value.piece ?? lamp.value) ?? main.value;
});

/** What the student takes the texts for, by the last night that was spent on each script: `piece/block`. */
export const kinds = computed((): ReadonlyMap<string, { kind: Genre; sure: number }> => {
  const last = new Map((view.value?.student.done ?? []).flatMap((r) => (r.found?.texts ? [[r.script, r.found.texts] as const] : [])));
  return new Map([...last.values()].flatMap((texts) => texts.map((t) => [`${t.piece}/${t.block}`, t] as const)));
});

/** The same in a sentence. */
export function takenFor(piece: PieceId, block: number): string | undefined {
  const x = kinds.value.get(`${piece}/${block}`);
  return x && `The student ${x.sure >= 0.7 ? 'takes it for' : 'thinks it may be'} ${aText(x.kind)}.`;
}

export const piece = computed((): PieceId | undefined => {
  const d = desk.value;
  if (!d) return undefined;
  const asked = place.value.piece ?? lamp.value;
  if (asked !== undefined && (d.evidence.pieces[asked]?.blocks.length ?? 0) > 0) return asked;
  // A joined piece lies under the number of its first part.
  const head = asked === undefined ? undefined : headOf(d, asked);
  return head ?? longest(script.value) ?? d.scripts[0]?.texts[0]?.piece ?? d.evidence.pieces.find((p) => p.blocks.length > 0)?.id;
});

const longest = (s: ScriptView | undefined): PieceId | undefined => s && [...s.texts].sort((a, b) => b.words.length - a.words.length)[0]?.piece;

/** Pieces that were laid together, all of them, the first with the text. */
export function together(d: DeskView, id: PieceId): PieceId[] {
  const out = [id];
  for (const p of out) for (const [a, b] of d.joins) for (const [x, y] of [[a, b], [b, a]] as const) if (x === p && !out.includes(y)) out.push(y);
  return out.sort((a, b) => a - b);
}
const headOf = (d: DeskView, id: PieceId): PieceId | undefined => together(d, id).find((p) => d.evidence.pieces[p]!.blocks.length > 0);

/** Go to another place on the desk; what is not named stays. A card that is put away is named as undefined. */
export function open(to: { sheet?: SheetName; piece?: PieceId; card?: Card | undefined }, quietly = false): void {
  const a = digging.peek();
  if (!a) return;
  const now = place.peek();
  const next: Place = { ...now, ...(to as Partial<Place>) };
  if (to.piece !== undefined) {
    next.sheet = 'text';
    lamp.value = to.piece;
    picked.value = undefined;
    // A card of another script does not lie beside this text.
    const d = desk.peek();
    const s = d && scriptOfPiece(d, to.piece);
    if (!('card' in to) && s && s.script !== script.peek()?.script) delete next.card;
  } else if (next.sheet === 'text' && next.piece === undefined && lamp.peek() !== undefined) next.piece = lamp.peek()!;
  // Whoever takes up a word that does not stand in the text before them gets a text in which it does.
  if (next.sheet === 'text' && to.piece === undefined && to.card) {
    const there = standsIn(to.card, next.piece ?? piece.peek());
    if (there !== undefined) next.piece = lamp.value = there;
  }
  if (next.sheet !== 'text') delete next.piece;
  if (next.card === undefined) delete next.card;
  trial.value = undefined;
  tried.value = undefined;
  const thing = thingOf(next);
  if (quietly) point({ thing });
  else go({ ...a, place: 'desk', thing });
}

/** The piece on which a word or a sign stands oftenest; undefined if it stands on this one too, or nowhere. */
function standsIn(c: Card, now: PieceId | undefined): PieceId | undefined {
  const d = desk.peek();
  const type = c.t === 'sign' ? c.type : typesOf(c.word)[0]!;
  const s = d?.scripts.find((x) => x.script === d.signs.types[type]?.script);
  if (!s) return undefined;
  const k = corpusFor(s);
  const on = new Map<PieceId, number>();
  if (c.t === 'word') for (const u of k.words.get(c.word)?.uses ?? []) on.set(k.texts[u.text]!.piece, (on.get(k.texts[u.text]!.piece) ?? 0) + 1);
  else for (const [p, ids] of k.signs.get(type)?.pieces ?? []) on.set(p, ids.length);
  if (now !== undefined && on.has(now)) return undefined;
  return [...on].sort((a, b) => b[1] - a[1] || a[0] - b[0])[0]?.[0];
}

export function openScript(no: number): void {
  const s = desk.peek()?.scripts.find((x) => x.script === no);
  if (!s) return;
  const p = longest(s);
  batch(() => {
    if (sheet.peek() === 'text' && p !== undefined) open({ piece: p, card: undefined });
    else {
      open({ card: undefined });
      if (p !== undefined) lamp.value = p;
    }
    picked.value = no;
  });
}

/** Lays a piece under the lamp and leaves in the middle what lies there. */
export const underLamp = (id: PieceId): void => void (lamp.value = id);

/** Up to this width things lie under each other, and the card is a drawer. */
export const NARROW = 760;
/** How wide the window is. */
export const width = signal(typeof innerWidth === 'number' ? innerWidth : 1440);

// ---------------------------------------------------------------------------------------------------------------
// Under the pointer
// ---------------------------------------------------------------------------------------------------------------

/** What lights up everywhere: the thing under the pointer, else that of the card. */
export interface Lit {
  type?: TypeId;
  word?: string;
}
export const pointed = signal<Lit | undefined>(undefined);
export const lit = computed((): Lit => {
  if (pointed.value) return pointed.value;
  const c = card.value;
  return c?.t === 'sign' ? { type: c.type } : c ? { word: c.word } : {};
});
/** The sign the voice has come to, while something is said that lies along the row. */
export const sung = signal<TypeId | undefined>(undefined);
/** The place in the text the keys are on. */
export interface Spot {
  piece: PieceId;
  block: number;
  word: number;
  sign: number;
}
export const spot = signal<Spot | undefined>(undefined);

// ---------------------------------------------------------------------------------------------------------------
// Cards, notebook, readings
// ---------------------------------------------------------------------------------------------------------------

const cards = new WeakMap<ScriptView, Corpus>();
export function corpusFor(s: ScriptView): Corpus {
  let c = cards.get(s);
  if (!c) cards.set(s, (c = corpusOf(s)));
  return c;
}
export const corpus = computed((): Corpus | undefined => (script.value ? corpusFor(script.value) : undefined));

export const notebook = computed((): Notebook | undefined => (desk.value ? notebookOf(desk.value) : undefined));
/** An equation and sounds that are being looked at before anything is written. */
export const trial = signal<Trial | undefined>(undefined);
export const tried = signal<Tried | undefined>(undefined);
export const belief = computed(() => (desk.value && notebook.value ? believed(desk.value.evidence, notebook.value, trial.value, tried.value) : undefined));

/** Sounds one has been told or has written, for reading what is typed. */
export const heard = computed((): ReadonlySet<number> => {
  const d = desk.value;
  if (!d) return new Set();
  return soundsIn([...d.evidence.words.map((w) => w.form), ...d.evidence.mounds.flatMap((m) => m.name ?? []), ...d.values.flatMap((v) => (v.value.t === 'sound' ? [v.value.form] : []))]);
});

/** What a sign says as a number. */
const says = (n: Notebook) => (t: TypeId): number | undefined => {
  const v = n.values.get(t)?.value;
  return v?.t === 'num' ? v.n : undefined;
};

let added: { n: Notebook; by: Map<ScriptView, Map<number, Sum[]>> } | undefined;
/** Figures of the texts of a script that are sums of others, by the number of the text. */
export function sumsOfScript(s: ScriptView): Map<number, Sum[]> {
  const n = notebook.value;
  if (!n) return new Map();
  if (added?.n !== n) added = { n, by: new Map() };
  let out = added.by.get(s);
  if (!out) {
    added.by.set(s, (out = new Map()));
    if ([...n.values.values()].some((v) => v.value.t === 'num'))
      for (const [i, t] of corpusFor(s).texts.entries()) {
        const x = sumsOf(t, says(n));
        if (x.length > 0) out.set(i, x);
      }
  }
  return out;
}
export const sums = computed((): Map<number, Sum[]> => (script.value ? sumsOfScript(script.value) : new Map()));

export const figureAt = (text: number, word: number): number | undefined => {
  const w = corpus.peek()?.texts[text]?.words[word];
  const n = notebook.peek();
  return w && n && figureOf(w, says(n));
};

/** What the student took a sign for, where they were asked. */
export const eye = signal<ReadonlyMap<TypeId, Seen>>(new Map());
export const shown = computed(() => {
  const [c, n] = [corpus.value, notebook.value];
  if (!c || !n) return new Map<string, never>();
  return shownIn(c, n, new Map([...eye.value].map(([t, s]) => [t, new Map(s.beside)])));
});

export const typeName = (t: TypeId): string => desk.peek()?.signs.types[t]?.name ?? '?';

// ---------------------------------------------------------------------------------------------------------------
// The scales, in a worker of their own
// ---------------------------------------------------------------------------------------------------------------

let scales: Worker | undefined;
let laid: DeskView['evidence'] | undefined;
let asked = 0;
const waiting = new Map<number, (m: FromScales) => void>();

type Question = Exclude<ToScales, { t: 'desk' }>;
function ask<T extends FromScales>(m: Question extends infer Q ? (Q extends Question ? Omit<Q, 'id'> : never) : never): Promise<T | undefined> {
  const d = desk.peek();
  if (!d || typeof Worker === 'undefined') return Promise.resolve(undefined);
  if (!scales) {
    scales = new Worker(new URL('./scales.worker.ts', import.meta.url), { type: 'module' });
    scales.onmessage = ({ data }: MessageEvent<FromScales>) => {
      waiting.get(data.id)?.(data);
      waiting.delete(data.id);
    };
  }
  if (laid !== d.evidence) {
    laid = d.evidence;
    scales.postMessage({ t: 'desk', evidence: d.evidence, signs: d.signs, texts: d.scripts.map((s) => [s.script, s.texts]) } satisfies ToScales);
  }
  const id = ++asked;
  return new Promise((done) => {
    waiting.set(id, done as (m: FromScales) => void);
    scales!.postMessage({ ...m, id });
  });
}

const withoutTexts = (n: Notebook): Notebook => ({ ...n, joins: [] });
export const weigh = (script: number, n: Notebook): Promise<Weight[] | undefined> => ask<{ id: number; weights: Weight[] }>({ t: 'weigh', script, notebook: withoutTexts(n) }).then((x) => x?.weights);
export const tryOut = (script: number, n: Notebook): Promise<Weight | undefined> => ask<{ id: number; weight: Weight }>({ t: 'try', script, notebook: withoutTexts(n) }).then((x) => x?.weight);
/** The rows of a script, put together from all its pieces. */
export const rowsFor = (script: number): Promise<FullRow[] | undefined> => ask<{ id: number; rows: FullRow[] }>({ t: 'rows', script }).then((x) => x?.rows);
/** Which words one knows would appear if signs said something new. */
export const soundOut = (script: number, had: ReadonlyMap<TypeId, Form>, gets: ReadonlyMap<TypeId, Form>): Promise<Appearing | undefined> => ask<{ id: number; appearing: Appearing }>({ t: 'sound', script, had, gets }).then((x) => x?.appearing);
/** Which signs of two scripts look alike, pair by pair. */
export const likesOf = (pairs: [TypeId, TypeId][]): Promise<Likes | undefined> => ask<{ id: number; likes: Likes }>({ t: 'likes', pairs }).then((x) => x?.likes);
export const lookAlikes = (type: TypeId): Promise<Near | undefined> => ask<{ id: number; near: Near }>({ t: 'alike', type }).then((x) => x?.near);
/** Signs the student is looking at. */
export const looking = signal<ReadonlySet<TypeId>>(new Set());
export async function askEye(type: TypeId): Promise<void> {
  looking.value = new Set([...looking.peek(), type]);
  const x = await ask<{ id: number; seen: Seen }>({ t: 'eye', type });
  batch(() => {
    looking.value = new Set([...looking.peek()].filter((t) => t !== type));
    if (x) eye.value = new Map([...eye.peek(), [type, x.seen]]);
  });
}

/** The notebook with sounds that are only being tried written in. */
export function withTried(n: Notebook, t: Tried): Notebook {
  const values = new Map(n.values);
  for (const [type, form] of t) values.set(type, { value: { t: 'sound', form }, hand: 'pencil' });
  return { ...n, values };
}

// ---------------------------------------------------------------------------------------------------------------
// Writing
// ---------------------------------------------------------------------------------------------------------------

type Lists = Pick<DeskView, 'values' | 'meanings' | 'endings' | 'equations' | 'laws' | 'facts' | 'pairs'>;
interface Step {
  what: string;
  /** The lists as they were. Without them the engine has to say how the desk looks. */
  before?: Lists;
  /** How many actions of the engine it was. */
  actions: number;
}
/** What was done since the season began, or since the page was opened: the last of it can be taken back first. */
export const past = signal<readonly Step[]>([]);
/** Why the last thing could not be done. */
export const refused = signal('');

/** A sign and all that stand beside it in other scripts: a value holds for all of them. */
export function fellowsOf(d: Pick<DeskView, 'pairs'>, type: TypeId): TypeId[] {
  const out = [type];
  for (const x of out) for (const [a, b] of d.pairs ?? []) for (const y of a === x ? [b] : b === x ? [a] : []) if (!out.includes(y)) out.push(y);
  return out;
}
function valued(d: Pick<DeskView, 'pairs' | 'values'>, type: TypeId, v: { value: Value; hand: Hand } | undefined): DeskView['values'] {
  const all = fellowsOf(d, type);
  return [...d.values.filter((x) => !all.includes(x.type)), ...(v ? all.map((t) => ({ type: t, value: v.value, hand: v.hand })) : [])];
}

/** What a line does to the lists of the desk. Undefined: only the engine knows. */
export function noted(d: DeskView, a: Action): DeskView | undefined {
  switch (a.t) {
    case 'value':
      return { ...d, values: valued(d, a.type, a.value && { value: a.value, hand: a.hand ?? 'ink' }) };
    case 'pair': {
      // As the engine does it: what is laid beside a sign now takes the place of what lay there from the same script, and of two
      // values the one in ink holds, else that of the first.
      const from = (t: TypeId): number | undefined => d.signs.types[t]?.script;
      const anew = new Set(a.pairs.flatMap(([x, y]) => [`${x} ${from(y)}`, `${y} ${from(x)}`]));
      let next: DeskView = { ...d, pairs: (d.pairs ?? []).filter(([x, y]) => !anew.has(`${x} ${from(y)}`) && !anew.has(`${y} ${from(x)}`)) };
      for (const [x, y] of a.pairs) {
        const [p, q] = [next.values.find((v) => v.type === x), next.values.find((v) => v.type === y)];
        next = { ...next, pairs: [...next.pairs!, [x, y]] };
        const holds = p && (p.hand === 'ink' || q?.hand !== 'ink') ? p : q;
        if (holds) next = { ...next, values: valued(next, x, holds) };
      }
      return next;
    }
    case 'unpair':
      return { ...d, pairs: (d.pairs ?? []).filter((p) => !p.includes(a.type)) };
    case 'meaning': {
      const rest = d.meanings.filter((m) => m.word !== a.word);
      if (a.means === undefined) return { ...d, meanings: rest };
      return { ...d, meanings: [...rest, { word: a.word, means: a.means, hand: a.hand ?? 'ink' }], equations: d.equations.filter((q) => q.word !== a.word || q.hand === 'ink') };
    }
    case 'ending': {
      const rest = d.endings.filter((m) => m.ending !== a.ending);
      return { ...d, endings: a.does === undefined ? rest : [...rest, { ending: a.ending, does: a.does }] };
    }
    case 'equate':
      return { ...d, meanings: d.meanings.filter((m) => m.word !== a.word || m.hand === 'ink'), equations: [...d.equations.filter((q) => q.word !== a.word), { word: a.word, ...(a.known === undefined ? {} : { known: a.known }), ...(a.mound === undefined ? {} : { mound: a.mound }), hand: a.hand ?? 'ink' }] };
    case 'unequate':
      return { ...d, equations: d.equations.filter((q) => q.word !== a.word) };
    case 'laws':
      return { ...d, laws: [...d.laws.filter((l) => l.from !== a.from || l.to !== a.to), ...a.rules.map((rule) => ({ from: a.from, to: a.to, rule }))] };
    case 'fact':
      return { ...d, facts: [...d.facts, a.fact] };
    case 'unfact':
      return { ...d, facts: d.facts.filter((_, i) => i !== a.index) };
    default:
      return undefined;
  }
}

/** One after the other: what is taken back must have been done before. */
let queue: Promise<unknown> = Promise.resolve();
const inTurn = <T>(f: () => Promise<T>): Promise<T> => {
  const p = queue.then(f);
  queue = p.catch(() => undefined);
  return p;
};

/** Writes several lines as one step. */
export function write(what: string, actions: readonly Action[]): Promise<boolean> {
  const d = desk.peek();
  if (!d || actions.length === 0) return Promise.resolve(false);
  refused.value = '';
  let next: DeskView | undefined = d;
  for (const a of actions) next = next && noted(next, a);
  const { values, meanings, endings, equations, laws, facts, pairs = [] } = d;
  const step: Step = { what, actions: 0, ...(next ? { before: { values, meanings, endings, equations, laws, facts, pairs } } : {}) };
  batch(() => {
    if (next) desk.value = next;
    trial.value = undefined;
    tried.value = undefined;
    past.value = [...past.peek(), step];
  });
  return inTurn(async () => {
    for (const a of actions) {
      const o = await act(a);
      if (!o.ok) {
        refused.value = o.why;
        past.value = past.peek().filter((s) => s !== step || s.actions > 0);
        await lookAtDesk();
        return false;
      }
      step.actions++;
    }
    if (!next) await lookAtDesk();
    return true;
  });
}

/** The last step is taken back. After the page was opened anew only the engine still knows what it was. */
export function takeBack(): Promise<void> {
  refused.value = '';
  const step = past.peek().at(-1);
  if (step?.before) {
    batch(() => {
      desk.value = { ...desk.peek()!, ...step.before! };
      past.value = past.peek().slice(0, -1);
      trial.value = undefined;
      tried.value = undefined;
    });
  } else if (step) past.value = past.peek().slice(0, -1);
  return inTurn(async () => {
    for (let k = step ? step.actions : 1; k > 0; k--) {
      const o = await undo();
      if (!o.ok) {
        refused.value = o.why;
        break;
      }
    }
    if (!step?.before || refused.peek() !== '') await lookAtDesk();
  });
}

// ---------------------------------------------------------------------------------------------------------------
// What is written
// ---------------------------------------------------------------------------------------------------------------

export const setValue = (type: TypeId, value: Value | undefined, hand: Hand): Promise<boolean> =>
  write(value ? `the value of ${typeName(type)}` : `${typeName(type)} without a value`, [{ t: 'value', type, ...(value ? { value, hand } : {}) }]);

/** An equation with the sounds it gives to the signs. A pencil leaves alone what stands there in ink. */
export function equate(word: string, q: { known?: KnownId; mound?: MoundId }, cut: readonly (Form | undefined)[], hand: Hand): Promise<boolean> {
  const n = notebook.peek()!;
  const done = new Set<TypeId>();
  const values = typesOf(word).flatMap((type, i): Action[] => {
    const form = cut[i];
    if (form === undefined || form === '' || done.has(type)) return [];
    done.add(type);
    const old = n.values.get(type);
    if (old?.hand === 'ink' && (hand === 'pencil' || (old.value.t === 'sound' && old.value.form === bare(form)))) return [];
    return [{ t: 'value', type, value: { t: 'sound', form: bare(form) }, hand }];
  });
  return write('the equation', [{ t: 'equate', word, ...q, hand }, ...values]);
}

/** A sign is the same as another. */
export const merge = (into: TypeId, type: TypeId): Promise<boolean> => write(`${typeName(type)} put to ${typeName(into)}`, [{ t: 'merge', into, type }]);
export const split = (type: TypeId, specimens: SpecimenId[]): Promise<boolean> => write(`drawings taken out of ${typeName(type)}`, [{ t: 'split', type, specimens }]);

export { keyOf, typesOf };
