/** The abbreviations of glosses, after the Leipzig rules: capitals for grammar, plain words for meanings. */
import type { ConceptId } from '../../history/types.ts';
import type { Features, FuncId } from '../types.ts';

const VALUES: Record<string, string> = {
  pl: 'PL',
  sg: 'SG',
  def: 'DEF',
  indef: 'INDEF',
  past: 'PST',
  pres: 'PRS',
  fut: 'FUT',
  done: 'PFV',
  ongoing: 'PROG',
  habitual: 'HAB',
  imp: 'IMP',
  opt: 'OPT',
  seen: 'DIR',
  heard: 'HRS',
  guessed: 'INFR',
  pass: 'PASS',
  caus: 'CAUS',
  neg: 'NEG',
  inf: 'INF',
  ptcp: 'PTCP',
  conv: 'CVB',
};

/** "1SG" for the one who acts, "1SG.O" for the one acted on, "1SG.POSS" for an owner. */
export function featureLabel(when: Partial<Features>): string {
  const out: string[] = [];
  for (const [key, value] of Object.entries(when)) {
    if (value === undefined) continue;
    if (key === 'cls') out.push(`CL${value}`);
    else if (key === 'case') out.push(String(value).toUpperCase());
    else if (key === 'subj') out.push(String(value).toUpperCase());
    else if (key === 'obj') out.push(`${String(value).toUpperCase()}.O`);
    else if (key === 'poss') out.push(`${String(value).toUpperCase()}.POSS`);
    else out.push(VALUES[String(value)] ?? String(value).toUpperCase());
  }
  return out.join('.');
}

const FUNCS: Record<string, string> = {
  neg: 'not',
  proh: 'PROH',
  q: 'Q',
  cop: 'be',
  have: 'have',
  'art:def': 'the',
  'art:indef': 'a',
  'dem:this': 'this',
  'dem:that': 'that',
  rel: 'REL',
  gen: 'of',
  opt: 'may',
  fut: 'will',
  done: 'already',
  heard: 'they.say',
  more: 'more',
  very: 'very',
  total: 'total',
  ord: 'ORD',
  'link:that': 'that',
};

/** A role in English, for adpositions. */
const ROLES: Record<string, string> = {
  along: 'with',
  'in-time': 'in',
  during: 'during',
  price: 'in.exchange.for',
  because: 'because.of',
  by: 'by',
};

export function funcLabel(func: FuncId): string {
  const known = FUNCS[func];
  if (known) return known;
  const [kind, rest = ''] = func.split(/:(.*)/s) as [string, string?];
  switch (kind) {
    case 'adp':
      return ROLES[rest] ?? rest.replaceAll('-', '.');
    case 'pro':
      return rest.toUpperCase();
    default:
      return rest.replaceAll('-', '.');
  }
}

/** The meaning of a word in one word: 'burn-down' > 'burn.down', 'to-rain' > 'rain'. */
export function conceptLabel(id: ConceptId): string {
  if (id.startsWith('f:')) return funcLabel(id.slice(2) as FuncId);
  return id.replace(/^to-/, '').replaceAll('-', '.');
}

const CASES: Record<string, [title: string, work: string]> = {
  nom: ['nominative', 'the one who acts or is'],
  acc: ['accusative', 'what is acted on'],
  erg: ['ergative', 'the one who does something to something'],
  abs: ['absolutive', 'what is acted on, or simply is'],
  gen: ['genitive', 'the owner'],
  dat: ['dative', 'the one who receives'],
  loc: ['locative', 'the place where'],
  abl: ['ablative', 'the place from which'],
  all: ['allative', 'the place to which'],
  ins: ['instrumental', 'the tool'],
  com: ['comitative', 'company'],
  voc: ['vocative', 'the one who is called'],
};
export const caseTitle = (c: string): string => CASES[c]?.[0] ?? c;

const WHO: Record<string, string> = { '1sg': 'I', '2sg': 'you', '3sg': 'he, she, it', '1pl': 'we', '2pl': 'you all', '3pl': 'they' };
const WHOM: Record<string, string> = { '1sg': 'me', '2sg': 'you', '3sg': 'him, her, it', '1pl': 'us', '2pl': 'you all', '3pl': 'them' };
const WHOSE: Record<string, string> = { '1sg': 'my', '2sg': 'your', '3sg': 'his, her, its', '1pl': 'our', '2pl': 'your, of several', '3pl': 'their' };
const TITLES: Record<string, string> = {
  sg: 'one',
  pl: 'several',
  def: 'known',
  indef: 'new',
  past: 'past',
  pres: 'now',
  fut: 'future',
  done: 'done',
  ongoing: 'under way',
  habitual: 'as a habit',
  imp: 'command',
  opt: 'wish',
  seen: 'seen',
  heard: 'by hearsay',
  guessed: 'by inference',
  pass: 'passive',
  caus: 'causative',
  neg: 'not',
  inf: 'infinitive',
  ptcp: 'participle',
  conv: 'converb',
};

/** What a marker says, in the words of a grammar book: 'accusative', 'past', 'my'. */
export function featureTitle(when: Partial<Features>): string {
  return Object.entries(when)
    .map(([key, value]) => {
      const v = String(value);
      if (key === 'case') return caseTitle(v);
      if (key === 'subj') return WHO[v] ?? v;
      if (key === 'obj') return WHOM[v] ?? v;
      if (key === 'poss') return WHOSE[v] ?? v;
      if (key === 'cls') return `class ${v}`;
      return TITLES[v] ?? v;
    })
    .join(', ');
}

/** What a case is for, in a few words. */
export const caseWork = (c: string): string => CASES[c]?.[1] ?? '';
