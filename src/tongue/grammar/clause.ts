/**
 * Clauses: who does what to whom, when, and how the speaker knows.
 *
 * A clause is planned in terms of what it says and put together in the order the language likes. Whatever an ending tells
 * is left to the ending; what no ending tells is told by a small word, if the language has the habit of telling it, and
 * otherwise not at all.
 */
import { concept, hasConcept } from '../concepts/index.ts';
import type { Clause, ConceptId, NP, Oblique, Role } from '../meaning.ts';
import type { CaseId, Features, FuncId } from '../types.ts';
import { verbLast } from './found.ts';
import { marks, say, small, tells, type Env, type How, type Said, type Word } from './lookup.ts';
import { adjective, audible, inRole, isPronoun, oblique, personOf, phrase, pronoun, recalls, spread } from './phrase.ts';
import { bent } from './traits.ts';

/** Adverbs that set the scene and stand apart from the verb. */
const SCENE = new Set<ConceptId>(['now', 'then', 'today', 'yesterday', 'tomorrow', 'long-ago', 'afterwards', 'formerly', 'suddenly', 'perhaps', 'once', 'at-once', 'daily', 'here', 'there']);
/** Adverbs that deny. */
const DENYING = new Set<ConceptId>(['never', 'not-yet']);
/** Verbs whose complement is less than a sentence even though it may have somebody of its own in it. */
const REDUCING = new Set<ConceptId>(['make', 'let', 'can', 'must', 'want', 'begin', 'finish']);

const THEY: NP = { t: 'np', head: { t: 'pro', p: 3 }, num: 'pl' };

/** The same person or thing, as far as the words tell. */
export function sameOne(x: NP | undefined, y: NP | undefined): boolean {
  if (!x || !y || x.and || y.and) return false;
  const [a, b] = [x.head, y.head];
  if (a.t === 'pro' && b.t === 'pro') return a.p === b.p && (x.num ?? 'sg') === (y.num ?? 'sg');
  if (a.t === 'c' && b.t === 'c') return a.id === b.id && !y.of && !y.rel && y.def !== false;
  if (a.t === 'name' && b.t === 'name') return JSON.stringify(a.ref) === JSON.stringify(b.ref);
  return a.t === 'gap' && b.t === 'gap';
}

/** What is done and nobody is named who does it is told from the side of what it is done to. */
const suffered = (c: Clause): boolean => c.voice === 'pass' || (c.voice !== 'caus' && !c.a && !c.s && c.p !== undefined && c.mood !== 'imp' && c.mood !== 'proh' && c.v !== 'be');

export const subjectOf = (c: Clause): NP | undefined => (suffered(c) ? (c.p ?? c.r ?? c.s) : c.voice === 'caus' && c.causer ? c.causer : (c.a ?? c.s));

const isGap = (x: NP | undefined): boolean => x?.head.t === 'gap';
const unnamed = (x: NP | undefined): boolean => x === undefined || (x.head.t === 'pro' && x.head.p === 3 && !x.dem);

/** "I have a dog" where people say "at me is a dog". */
const owns = (env: Env, c: Clause): boolean => c.v === 'have' && env.typ.have === 'at' && c.p !== undefined;

// ---------------------------------------------------------------------------------------------------------------
// Voice
// ---------------------------------------------------------------------------------------------------------------

/** The clause in the voices the language has. */
function voiced(env: Env, c: Clause): { c: Clause; around?: 'pass' } {
  if (c.voice === 'caus') {
    const causer = c.causer ?? (c.s ? c.a : undefined);
    if (!causer) return { c: { ...c, voice: undefined } };
    const { causer: _, voice: _v, a, s, p, r, obl, adv, ...rest } = c;
    const doer = c.causer ? (a ?? s) : s;
    if (!marks(env, 'v', 'voice', 'caus')) {
      const inner: Clause = { t: 'clause', v: c.v, ...(p ? { a: doer, p } : { s: doer }), ...(r ? { r } : {}), ...(obl ? { obl } : {}), ...(adv ? { adv } : {}) };
      return { c: { ...rest, v: 'make', a: causer, comp: inner } };
    }
    // Whoever is made to do it is acted on, or receives, where something else is acted on already.
    return { c: { ...c, causer: undefined, a: causer, s: undefined, p: p ?? doer, r: p ? doer : r } };
  }
  if (!suffered(c)) return { c };
  let { p, r } = c;
  let by = c.obl?.find((o) => o.role === 'by');
  const rest = c.obl?.filter((o) => o !== by) ?? [];
  // "Everyone who erases my name, may his name be erased": the one named first is the owner of what suffers.
  if (!by && c.a && p?.of && isPronoun(p.of) && p.of.head.t === 'pro' && p.of.head.p === 3) p = { ...p, of: c.a };
  else if (!by && c.a) by = { role: 'by', np: c.a };
  if (!p && r) [p, r] = [r, undefined];
  p ??= c.s;
  if (marks(env, 'v', 'voice', 'pass') || env.typ.passive === 'yes') {
    const told: Clause = { ...c, a: undefined, s: p, p: undefined, r, obl: by ? [...rest, by] : rest };
    return marks(env, 'v', 'voice', 'pass') ? { c: { ...told, voice: 'pass' } } : { c: { ...told, voice: undefined }, around: 'pass' };
  }
  return { c: { ...c, voice: undefined, a: by?.np ?? THEY, s: undefined, p, r, obl: rest } };
}

// ---------------------------------------------------------------------------------------------------------------
// The verb
// ---------------------------------------------------------------------------------------------------------------

/** Endings of a finite verb, as far as the language has endings of the kind. */
function verbal(env: Env, c: Clause, neg: boolean, subject: { p: number; num: string } | undefined, object: { p: number; num: string } | undefined): Features {
  const has = (k: keyof Features, v?: string): boolean => marks(env, 'v', k, v);
  const f: Features = {};
  if (c.voice === 'pass' || c.voice === 'caus') f.voice = c.voice;
  if (neg && has('neg')) f.neg = 'neg';
  if (subject && has('subj')) f.subj = `${subject.p}${subject.num}` as Features['subj'];
  if (object && has('obj')) f.obj = `${object.p}${object.num}` as Features['obj'];
  if (c.mood === 'imp' || c.mood === 'proh') {
    if (has('mood', 'imp')) f.mood = 'imp';
    delete f.subj;
    return f;
  }
  if (c.mood === 'opt') {
    if (has('mood', 'opt')) f.mood = 'opt';
    return f;
  }
  const tense = c.tense === 'timeless' ? 'pres' : c.tense;
  if (tense && has('tense')) f.tense = tense;
  if (has('aspect')) {
    // Without a past, what is done is told as done.
    const aspect = c.aspect ?? (tense === 'past' && !has('tense', 'past') ? 'done' : undefined);
    if (aspect && has('aspect', aspect)) f.aspect = aspect;
  }
  if (c.evid && has('evid', c.evid)) f.evid = c.evid;
  return f;
}

/** Small words for what no ending of the verb tells. */
function helpers(env: Env, c: Clause, f: Features): Word[] {
  if (c.mood === 'imp' || c.mood === 'proh' || c.mood === 'opt') return [];
  const { tense } = env.typ;
  if (c.tense === 'fut' && !marks(env, 'v', 'tense', 'fut') && (tense === 'fut' || tense === 'both')) return small(env, 'fut');
  const past = c.tense === 'past' || c.aspect === 'done';
  if (past && !marks(env, 'v', 'tense', 'past') && f.aspect !== 'done' && (tense === 'past' || tense === 'both')) return small(env, 'done');
  return [];
}

// ---------------------------------------------------------------------------------------------------------------
// The clause
// ---------------------------------------------------------------------------------------------------------------

/** Cases of those who act, are, and are acted on. An agent without an ending may have a small word: "by the man". */
function core(env: Env, transitive: boolean, past: boolean): { subject?: CaseId; object?: CaseId; by: boolean } {
  const { g, typ } = env;
  const ergative = typ.align === 'erg-abs' || (typ.align === 'split-past' && past);
  const { S, A, P } = g.roleCase;
  const object = ergative ? (P === 'abs' ? P : undefined) : P === 'abs' ? undefined : P;
  if (!transitive) return { subject: S, object, by: false };
  if (!ergative) return { subject: A === 'nom' ? A : undefined, object, by: false };
  const agent = A === 'nom' ? undefined : A;
  return { subject: agent, object, by: agent === undefined };
}

export function clause(env: Env, given: Clause, how: How): Word[] {
  const outer = env.antecedent;
  if (how.of) env.antecedent = how.of;
  const words = said(env, given, how);
  env.antecedent = outer;
  return words;
}

function said(env: Env, given: Clause, how: How): Word[] {
  const { typ, g } = env;
  const { c, around } = voiced(env, given);
  const ov = verbLast(typ.order);
  const command = c.mood === 'imp' || c.mood === 'proh';

  // Who and what.
  let subject = c.a ?? c.s;
  let object = c.v === 'be' ? undefined : c.p;
  let pred = c.v === 'be' ? c.pred : undefined;
  let place: Oblique | undefined;
  const having = owns(env, c);
  if (having) {
    [subject, object] = [c.p, undefined];
    place = { role: 'at', np: c.a ?? c.s ?? THEY };
  }
  if (c.v === 'be' && !pred && c.p) pred = c.p;
  const be = c.v === 'be' || having;
  const transitive = object !== undefined;
  const past = c.tense === 'past' || c.aspect === 'done';
  const cases = core(env, transitive, past);

  // What is asked for.
  const asks = c.mood === 'q' ? c.ask : undefined;
  let asked: Word[] | undefined;
  let open: 'subject' | 'object' | 'receiver' | 'pred' | undefined;
  if (asks === 'who' || asks === 'what') {
    if (be && !pred && !having) open = 'pred';
    else if (unnamed(subject) && !(asks === 'what' && subject !== undefined && unnamed(object))) open = 'subject';
    else if (unnamed(object) && !be) open = 'object';
    else open = c.r && unnamed(c.r) ? 'receiver' : 'subject';
  } else if (asks === 'how-many') env.counting = object ?? subject;
  const question = (kase?: CaseId): Word[] => small(env, `ask:${asks!}`, 'n', kase ? { case: kase } : {});

  // The verb, with what goes with it.
  const participle = how.kind === 'rel' && typ.relMark === 'participle' && marks(env, 'v', 'nf', 'ptcp');
  const finite = how.kind !== 'bare' && how.kind !== 'conv' && !participle;
  const way = be ? undefined : c.v === 'have' ? holding(env) : say(env, c.v);
  const parts = way && 'parts' in way ? way.parts : undefined;
  let neg = c.neg === true || (c.mood === 'proh' && !(typ.forbid === 'yes' && env.speech.word('f:proh') >= 0));
  if (parts?.some((w) => w.func === 'neg')) neg = !neg;
  const concord = bent(env.speech, 'concord') > -0.7;
  if (concord && ((c.adv ?? []).some((a) => DENYING.has(a)) || [subject, object, c.r, ...(c.obl ?? []).map((o) => o.np)].some((x) => x?.count === 'no'))) neg = true;
  const obl = c.obl ? c.obl.slice() : [];
  const turned = parts?.find((w) => w.func?.startsWith('adp:'));
  if (turned && object && !isGap(object)) {
    // "Attack the town" is "go against the town".
    obl.unshift({ role: turned.func!.slice(4) as Role, np: object });
    object = undefined;
  }
  const person = open === 'subject' ? { p: 3, num: 'sg' } : subject ? personOf(env, subject) : { p: 3, num: 'sg' };
  const patient = object && !isGap(object) && open !== 'object' && (isPronoun(object) || object.def !== false) ? personOf(env, object) : undefined;
  const f: Features = finite
    ? verbal(env, around ? { ...c, tense: undefined } : c, neg && !around, person, patient)
    : {
        ...(c.voice === 'pass' || c.voice === 'caus' ? { voice: c.voice } : {}),
        ...(neg && marks(env, 'v', 'neg') ? { neg: 'neg' as const } : {}),
        ...(participle ? { nf: 'ptcp' as const } : how.kind === 'conv' ? { nf: 'conv' as const } : marks(env, 'v', 'nf', 'inf') ? { nf: 'inf' as const } : {}),
      };

  // Who acts.
  let S: Word[] = [];
  let weak: Word[] = [];
  let heard = false;
  let P: Word[] = [];
  let objectHeard = false;
  if (object && open !== 'object') {
    P = phrase(env, object, cases.object);
    objectHeard = audible(env, P, cases.object);
  } else if (open === 'object') P = question(cases.object);
  const byOrder = typ.order === 'SVO' || typ.order === 'OVS';
  if (subject && open !== 'subject') {
    const pro = isPronoun(subject);
    const left =
      (command && (!pro || subject.head.t !== 'pro' || subject.head.p === 2)) ||
      (!finite && how.same === true) ||
      isGap(subject) ||
      (pro && finite && typ.drop === 'yes' && tells(env, `${person.p}${person.num}`, f) && env.register < 0.8 && (person.p !== 3 || !transitive || objectHeard || byOrder)) ||
      (how.same === true && how.kind !== 'rel' && (pro || !transitive || objectHeard || byOrder));
    if (!left) {
      const kase = participle && g.roleCase.of && how.kind === 'rel' ? g.roleCase.of : cases.subject;
      S = phrase(env, subject, kase);
      heard = audible(env, S, kase);
      if (cases.by) {
        const by = small(env, 'adp:by');
        S = typ.adp === 'post' ? [...S, ...by] : [...by, ...S];
        heard ||= by.length > 0;
      }
      const verbFirst = typ.order === 'VSO' || typ.order === 'VOS';
      if (pro && finite && !be && !cases.by && (typ.weak === 'after' || verbFirst)) [weak, S] = [S, []];
    }
  } else if (open === 'subject') S = question(cases.subject);
  if (object && isGap(object)) {
    // "The man saw", said of a letter or of somebody who saw a man? Where neither order nor ending tells, a pronoun does.
    P = byOrder || participle || heard || (cases.object !== undefined && marks(env, 'n', 'case', cases.object)) || S.length + weak.length === 0 ? [] : pronoun(env, 3, personOf(env, object).num, cases.object);
  }

  const R = open === 'receiver' ? receiver(env, undefined, question) : c.r ? receiver(env, c.r, question) : [];

  // Predicates of "be".
  let X: Word[] = [];
  const less = obl.find((o) => o.role === 'like');
  if (open === 'pred') X = question();
  else if (place) X = inOwner(env, place.np);
  else if (pred) {
    if (pred.t === 'np') X = phrase(env, pred);
    else if (pred.t === 'where') X = oblique(env, pred.at);
    else X = quality(env, pred.id, pred.degree, less?.np, subject);
    if (pred.t === 'adj' && (pred.degree === 'more' || pred.degree === 'most') && less) obl.splice(obl.indexOf(less), 1);
  }

  // The verb with its train.
  const zero = be && typ.copula === 'zero' && (c.tense ?? 'pres') !== 'past' && c.tense !== 'fut' && !command && c.mood !== 'opt' && X.length > 0 && !around;
  const before: Word[] = [];
  const after: Word[] = [];
  let verb: Word[] = [];
  if (be) {
    const cop = small(env, 'cop', 'v', f);
    if (!zero) verb = cop.length > 0 ? cop : toBe(env, f);
  } else {
    const rest = parts?.filter((w) => w.func !== 'neg' && w !== turned) ?? [];
    const { words } = spread(env, !parts ? way! : rest.length === 1 ? { word: rest[0]! } : { parts: rest }, (w) => ({ ...w, as: 'v', features: around ? (marks(env, 'v', 'nf', 'ptcp') ? { nf: 'ptcp' } : {}) : f }));
    verb = words;
    if (around) {
      // "He is killed": killed is what he is.
      const is = small(env, 'cop', 'v', verbal(env, c, neg, person, undefined));
      verb = ov ? [...verb, ...is] : [...is, ...verb];
    }
  }
  const no: Word[] = neg && !(marks(env, 'v', 'neg') && !zero) ? small(env, 'neg') : c.mood === 'proh' && !neg ? small(env, 'proh') : [];
  const help = finite ? helpers(env, c, f) : [];
  if (typ.neg === 'before' || (c.mood === 'proh' && !neg && !ov)) before.push(...no);
  else if (typ.neg === 'after') after.push(...no);
  const last = typ.neg === 'final' && !(c.mood === 'proh' && !neg && !ov) ? no : [];
  if (ov) after.push(...help);
  else before.unshift(...help);

  // Adverbs, times and places.
  const scene: Word[] = [];
  const near: Word[] = [];
  for (const a of c.adv ?? []) {
    const { words } = spread(env, say(env, a), (w) => w);
    (SCENE.has(a) ? scene : near).push(...words);
  }
  const rest: Word[][] = [];
  for (const o of obl) {
    if ((asks === 'where' && o.role === 'at') || (asks === 'when' && o.role === 'in-time') || (asks === 'why' && o.role === 'because')) continue;
    const words = oblique(env, o);
    if (o.role === 'in-time') scene.push(...words);
    else rest.push(words);
  }
  if (asks && !open && asks !== 'how-many') asked = small(env, `ask:${asks}` as FuncId);

  // Clauses inside.
  const comp = c.comp ? complement(env, c, subject, ov) : undefined;

  const V = ov ? [...near, ...before, ...verb, ...after] : [...before, ...verb, ...after];
  const D = ov ? [] : near;
  const pronounFirst = typ.weak === 'before';
  const VS = weak.length === 0 ? V : pronounFirst ? [...weak, ...V] : [...V, ...weak];

  // A question word opens the sentence or stands where the answer would.
  let front: Word[] = [];
  if (typ.ask === 'first' && asks) {
    if (open === 'subject') [front, S] = [S, []];
    else if (open === 'object') [front, P] = [P, []];
    else if (open === 'pred') [front, X] = [X, []];
    else if (asked) [front, asked] = [asked, undefined];
    else if (asks === 'how-many' && object) [front, P] = [P, []];
  }
  if (asked) rest.unshift(asked);

  const others = rest.flat();
  const free = env.rng !== undefined && how.kind === 'main' && !asks && !command;
  // Where endings tell who does what, the order may tell what is new.
  const swap = free && S.length > 0 && P.length > 0 && objectHeard && env.rng!.fork('scramble').chance(0.16);
  const early = scene.length > 0 && (ov || typ.order === 'SVO' ? !(free && !ov && env.rng!.fork('scene').chance(0.4)) : free && env.rng!.fork('scene').chance(0.35));
  const inside = comp?.inside ?? [];

  let body: Word[];
  if (be) {
    // What is not known yet stands last: "in the house is grain".
    const news = place !== undefined || (pred?.t === 'where' && subject !== undefined && !isPronoun(subject) && subject.def === false);
    const [one, two] = news ? [X, S] : [S, X];
    switch (typ.order) {
      case 'SOV':
        body = [...others, ...one, ...two, ...VS];
        break;
      case 'SVO':
        body = [...one, ...VS, ...two, ...D, ...others];
        break;
      case 'OVS':
        body = [...X, ...VS, ...S, ...others];
        break;
      case 'VSO':
        body = verb.length > 0 ? [...VS, ...one, ...two, ...D, ...others] : [...VS, ...X, ...S, ...D, ...others];
        break;
      case 'VOS':
        body = [...VS, ...X, ...S, ...D, ...others];
        break;
    }
  } else {
    const verbFronted = env.register > 0.6 && how.kind === 'main' && typ.order === 'SOV' && !command && (P.length === 0 || objectHeard);
    switch (verbFronted ? 'VSO' : typ.order) {
      case 'SOV':
        body = swap ? [...P, ...S, ...others, ...R, ...inside, ...VS] : [...S, ...others, ...R, ...P, ...inside, ...VS];
        break;
      case 'OVS':
        body = [...R, ...P, ...inside, ...VS, ...S, ...others];
        break;
      case 'SVO':
        body = swap ? [...P, ...VS, ...S, ...R, ...D, ...others] : [...S, ...VS, ...P, ...R, ...D, ...others];
        break;
      case 'VSO':
        body = swap ? [...VS, ...P, ...S, ...R, ...D, ...others] : [...VS, ...S, ...P, ...R, ...D, ...others];
        break;
      case 'VOS':
        body = [...VS, ...P, ...S, ...R, ...D, ...others];
        break;
    }
  }
  body = early ? [...front, ...scene, ...body] : [...front, ...body, ...scene];
  body.push(...last);
  if (comp && comp.after.length > 0) body.push(...comp.after);

  // What frames the whole.
  if (c.mood === 'opt' && !marks(env, 'v', 'mood', 'opt')) body = ov ? [...body, ...small(env, 'opt')] : [...small(env, 'opt'), ...body];
  if (c.mood === 'q' && !asks) {
    if (typ.q === 'initial') body = [...small(env, 'q'), ...body];
    else if (typ.q === 'final') body.push(...small(env, 'q'));
  }
  if (c.evid === 'heard' && typ.hearsay === 'yes' && !marks(env, 'v', 'evid', 'heard')) body = ov ? [...body, ...small(env, 'heard')] : [...small(env, 'heard'), ...body];
  if (how.kind === 'rel' && typ.relMark === 'word') body = typ.rel === 'NRel' ? [...small(env, 'rel'), ...body] : [...body, ...small(env, 'rel')];
  if (asks === 'how-many') env.counting = undefined;

  for (const { link, c: inner } of c.sub ?? []) {
    const { words, first } = linked(env, link, inner, subject);
    body = first ? [...words, ...body] : [...body, ...words];
  }
  return body;
}

/** The one who receives or is spoken to. */
function receiver(env: Env, np: NP | undefined, question: (kase?: CaseId) => Word[]): Word[] {
  const { R } = env.g.roleCase;
  if (R) {
    const words = np ? phrase(env, np, R) : question(R);
    if (audible(env, words, R)) return words;
  }
  if (np) return inRole(env, np, 'to');
  const to = small(env, 'adp:to');
  return env.typ.adp === 'post' ? [...question(), ...to] : [...to, ...question()];
}

/** The one at whom something is: "to me", or "at me". */
function inOwner(env: Env, np: NP): Word[] {
  const { R } = env.g.roleCase;
  if (R) {
    const words = phrase(env, np, R);
    if (audible(env, words, R)) return words;
  }
  return inRole(env, np, 'at');
}

/** "Have", or what comes nearest to it. */
function holding(env: Env): Said {
  const own = small(env, 'have', 'v');
  return own[0] ? { word: own[0] } : say(env, 'hold');
}

/** Some verb that can stand for "be". */
function toBe(env: Env, features: Features): Word[] {
  for (const id of ['stay', 'dwell', 'sit', 'stand']) {
    const said = env.speech.word(id) >= 0 ? say(env, id) : undefined;
    if (said && 'word' in said) return [{ ...said.word, features }];
  }
  return [];
}

/** "High", "very high", "higher than the wall", "best of all". */
function quality(env: Env, id: ConceptId, degree: 'more' | 'most' | 'very' | undefined, than: NP | undefined, subject: NP | undefined): Word[] {
  const { typ } = env;
  const f: Features = typ.agree === 'yes' && subject && marks(env, 'n', 'num') ? { num: personOf(env, subject).num } : {};
  const it = adjective(env, id, f);
  if (!degree) return it;
  if (degree === 'very') return typ.adj === 'AN' ? [...small(env, 'very'), ...it] : [...it, ...small(env, 'very')];
  const all: NP = { t: 'np', head: { t: 'c', id: 'thing' }, count: 'all', num: 'pl' };
  const other = than ?? (degree === 'most' ? all : undefined);
  // "From the wall high" where the verb comes last, "more high than the wall" where it does not.
  if (verbLast(typ.order)) return [...(other ? inRole(env, other, 'from') : small(env, 'more')), ...it];
  return [...small(env, 'more'), ...it, ...(other ? inRole(env, other, 'like') : [])];
}

/** What is said, known or wanted. */
function complement(env: Env, c: Clause, subject: NP | undefined, ov: boolean): { inside: Word[]; after: Word[] } {
  const { typ } = env;
  const inner = c.comp!;
  const frame = hasConcept(c.v) ? concept(c.v).frame : undefined;
  if (frame === 'want-to' || REDUCING.has(c.v)) {
    const who = subjectOf(inner);
    const same = who === undefined || sameOne(subject, who) || sameOne(c.p, who);
    const short = marks(env, 'v', 'nf', 'inf') || typ.want === 'bare';
    // Whoever wants is named once: "I want see her", or, where the verb shows the person, "I-want I-see her".
    const words = clause(env, short || who ? inner : { ...inner, s: subject }, { kind: short ? 'bare' : 'sub', same });
    return ov ? { inside: words, after: [] } : { inside: [], after: words };
  }
  const words = clause(env, inner, { kind: 'sub' });
  const that = bent(env.speech, 'reported') > -0.2 ? small(env, 'link:that') : [];
  // Long speeches come after the verb, unless the language puts everything before what it belongs to.
  if (ov && typ.rel === 'RelN') return { inside: [...words, ...that], after: [] };
  return { inside: [], after: ov ? words : [...that, ...words] };
}

/** Links whose clause comes first because it happens first or has to be true first. */
const LEADING = new Set(['when', 'if', 'after', 'although', 'while', 'as']);
const CHAINING = new Set(['when', 'after', 'while']);

/** A clause that depends on another, with the word that ties it: before or after it, as adpositions stand. */
function linked(env: Env, link: string, c: Clause, subject: NP | undefined): { words: Word[]; first: boolean } {
  const first = LEADING.has(link) || verbLast(env.typ.order);
  if (CHAINING.has(link) && marks(env, 'v', 'nf', 'conv')) return { words: clause(env, c, { kind: 'conv', same: sameOne(subject, subjectOf(c)) }), first: true };
  const words = clause(env, c, { kind: 'sub' });
  const tie = small(env, `link:${link}`);
  return { words: env.typ.adp === 'post' ? [...words, ...tie] : [...tie, ...words], first };
}
