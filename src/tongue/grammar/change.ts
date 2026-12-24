/** One change of grammar, recorded with its year, turns one grammar into the next. Replaying them gives the grammar of any year. */
import type { CaseId, Exponent, Features, Grammar, GrammarChange, Slot, Typology } from '../types.ts';

/** What a case is there for: roles of `meaning.ts`, and S, A, P, R for the arguments of the verb, `of` for the owner. */
const WORK: Readonly<Record<CaseId, readonly string[]>> = {
  nom: ['S', 'A'],
  acc: ['P'],
  erg: ['A'],
  abs: ['S', 'P'],
  gen: ['of'],
  dat: ['R', 'for'],
  loc: ['at', 'in-time'],
  abl: ['from', 'because'],
  all: ['to'],
  ins: ['with', 'by'],
  com: ['along'],
  voc: ['voc'],
};
/** Work that a case does as long as no other is there for it. */
const BESIDES: Partial<Record<CaseId, readonly string[]>> = { dat: ['to'], loc: ['during'], ins: ['price'] };

const CORE: readonly CaseId[] = ['nom', 'acc', 'erg', 'abs'];

export const casesOf = (g: Grammar): CaseId[] => [...new Set(g.slots.filter((s) => s.pos === 'n').flatMap((s) => s.exponents.flatMap((e) => (e.when.case ? [e.when.case] : []))))];

export const covers = (e: Exponent, when: Partial<Features>): boolean => Object.entries(when).every(([k, v]) => e.when[k as keyof Features] === v);

const same = (a: Partial<Features>, b: Partial<Features>): boolean => Object.keys(a).length === Object.keys(b).length && Object.entries(a).every(([k, v]) => b[k as keyof Features] === v);

function renumbered(slots: Slot[]): Slot[] {
  const next = new Map<string, number>();
  return slots
    .slice()
    .sort((a, b) => (a.pos < b.pos ? -1 : a.pos > b.pos ? 1 : a.side < b.side ? -1 : a.side > b.side ? 1 : a.rank - b.rank))
    .map((s) => {
      const key = s.pos + s.side;
      const rank = (next.get(key) ?? 0) + 1;
      next.set(key, rank);
      return s.rank === rank ? s : { ...s, rank };
    });
}

function fused(g: Grammar, c: Extract<GrammarChange, { t: 'fuse' }>): Grammar {
  let slots = g.slots;
  const there = slots.find((s) => s.id === c.slot && s.pos === c.pos);
  if (there) slots = slots.map((s) => (s === there ? { ...s, exponents: [...s.exponents.filter((e) => !same(e.when, c.exponent.when) || e.cls !== c.exponent.cls), c.exponent] } : s));
  else {
    const side = c.side ?? 'suffix';
    const rank = c.rank !== undefined ? c.rank - 0.5 : slots.length + 1;
    slots = renumbered([...slots, { id: c.slot, pos: c.pos, side, rank, exponents: [c.exponent] }]);
  }
  // A new marker takes the place of an older one for the same thing in another slot.
  slots = slots.flatMap((s) => {
    if (s.id === c.slot || s.pos !== c.pos || !s.exponents.some((e) => same(e.when, c.exponent.when) && e.cls === c.exponent.cls)) return [s];
    const exponents = s.exponents.filter((e) => !(same(e.when, c.exponent.when) && e.cls === c.exponent.cls));
    return exponents.length > 0 ? [{ ...s, exponents }] : [];
  });
  const kase = c.pos === 'n' ? c.exponent.when.case : undefined;
  if (!kase) return { ...g, slots: renumbered(slots) };
  const roleCase = { ...g.roleCase };
  for (const r of WORK[kase]) roleCase[r] = kase;
  for (const r of BESIDES[kase] ?? []) roleCase[r] ??= kase;
  return { ...g, slots: renumbered(slots), roleCase, typ: { ...g.typ, align: alignment(g.typ.align, kase) } };
}

/** Once a case marks an argument of the verb, the alignment is no longer a matter of taste. */
function alignment(now: Typology['align'], kase: CaseId): Typology['align'] {
  if (kase === 'acc') return now === 'neutral' ? 'nom-acc' : now;
  if (kase === 'erg') return now === 'neutral' || now === 'nom-acc' ? (now === 'neutral' ? 'erg-abs' : 'split-past') : now;
  return now;
}

function lost(g: Grammar, c: Extract<GrammarChange, { t: 'lose' }>): Grammar {
  if (c.slot.startsWith('affix.')) {
    const affixes = { ...g.affixes };
    delete affixes[c.slot.slice(6)];
    return { ...g, affixes };
  }
  const slots = renumbered(
    g.slots.flatMap((s) => {
      if (s.id !== c.slot || s.pos !== c.pos) return [s];
      const exponents = c.when ? s.exponents.filter((e) => !covers(e, c.when!)) : [];
      return exponents.length > 0 ? [{ ...s, exponents }] : [];
    }),
  );
  const next: Grammar = { ...g, slots };
  const left = new Set(casesOf(next));
  const roleCase: Grammar['roleCase'] = {};
  for (const [role, kase] of Object.entries(g.roleCase)) {
    if (kase === undefined) continue;
    if (left.has(kase)) roleCase[role] = kase;
    else if (c.into && left.has(c.into)) roleCase[role] = c.into;
  }
  const typ = { ...g.typ };
  if (typ.govern !== 'bare' && !left.has(typ.govern)) typ.govern = c.into && left.has(c.into) ? c.into : 'bare';
  if (casesOf(g).some((k) => CORE.includes(k)) && !CORE.some((k) => left.has(k))) typ.align = 'neutral';
  if (!slots.some((s) => s.pos === 'v' && s.exponents.some((e) => e.when.subj))) typ.drop = 'no';
  if (!slots.some((s) => s.pos === 'n')) typ.agree = 'no';
  return { ...next, roleCase, typ };
}

/**
 * The grammar after a change. Pure: shares what did not change with the old one. A word-forming affix falls silent with
 * `{ t: 'lose', slot: 'affix.<pattern>' }`.
 */
export function applyGrammarChange(grammar: Grammar, change: GrammarChange, year: number): Grammar {
  switch (change.t) {
    case 'param':
      return { ...grammar, typ: { ...grammar.typ, [change.key]: change.value } };
    case 'fuse':
      return fused(grammar, change);
    case 'lose':
      return lost(grammar, change);
    case 'wear': {
      const { slot, pos, when } = change;
      const thin = (e: Exponent): Exponent => (e.morph < 0 || (when && !covers(e, when)) ? e : { ...e, worn: [...(e.worn ?? []), year] });
      return { ...grammar, slots: grammar.slots.map((s) => (s.id === slot && s.pos === pos ? { ...s, exponents: s.exponents.map(thin) } : s)) };
    }
    case 'level':
      return { ...grammar, levellings: [...grammar.levellings, { year, pos: change.pos, keep: change.keep }] };
    case 'affix':
      return { ...grammar, affixes: { ...grammar.affixes, [change.pattern]: change.affix } };
    case 'func':
      return grammar;
  }
}
