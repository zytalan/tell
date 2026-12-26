/** From meanings to words: whole texts, line by line. */
import { Rng, clamp } from '../../kernel/index.ts';
import type { Clause, Utterance } from '../meaning.ts';
import type { Speech } from '../speech.ts';
import type { FuncId, RealiseOptions, WordToken } from '../types.ts';
import { clause, sameOne, subjectOf } from './clause.ts';
import { verbLast } from './found.ts';
import { habitsOf, marks, say, small, token, type Env, type Word } from './lookup.ts';
import { inRole, oblique, phrase } from './phrase.ts';
import { bent } from './traits.ts';

/** Several clauses that make one sentence. */
function sentence(env: Env, cs: readonly Clause[], join: 'and' | 'or' | 'but' | 'then' | undefined): Word[] {
  const { speech } = env;
  const out: Word[] = [];
  const chained = (join === undefined || join === 'and' || join === 'then') && verbLast(env.typ.order) && marks(env, 'v', 'nf', 'conv');
  cs.forEach((c, i) => {
    const next = cs[i + 1];
    const same = i > 0 && sameOne(subjectOf(cs[i - 1]!), subjectOf(c));
    if (i > 0 && !chained) {
      // "Took the town, burned the houses": where nothing hangs on it, many languages say no "and".
      const link: FuncId = `link:${join ?? 'and'}`;
      if (join === 'or' || join === 'but' || bent(speech, 'joined') > -0.3) out.push(...small(env, link));
    }
    if (chained && next) out.push(...clause(env, c, { kind: 'conv', same: same || sameOne(subjectOf(c), subjectOf(next)) && i > 0 }));
    else out.push(...clause(env, c, { kind: 'main', same: same && (chained || bent(speech, 'joined') > 0.1) }));
  });
  return out;
}

function words(env: Env, u: Utterance): Word[] {
  switch (u.t) {
    case 's':
      return sentence(env, u.cs, u.join);
    case 'item': {
      env.figures = true;
      const all = [...(u.np ? phrase(env, u.np) : []), ...(u.obl ?? []).flatMap((o) => oblique(env, o))];
      env.figures = false;
      return all;
    }
    case 'sum': {
      env.figures = true;
      const all = [...small(env, 'total'), ...phrase(env, u.np)];
      env.figures = false;
      return all;
    }
    case 'voc':
      return phrase(env, u.np, env.g.roleCase.voc);
    case 'cry': {
      const said = say(env, u.id);
      const cry = 'word' in said ? [said.word] : said.parts.slice();
      if (!u.to) return cry;
      const { R } = env.g.roleCase;
      const to = R ? phrase(env, u.to, R) : inRole(env, u.to, 'to');
      return verbLast(env.typ.order) ? [...to, ...cry] : [...cry, ...to];
    }
    case 'signs':
      return [];
  }
}

/** Says something in a language as it is spoken in some year. */
export function realise(utterances: readonly Utterance[], speech: Speech, options: RealiseOptions = {}): WordToken[] {
  const { grammar: g } = speech;
  const rng = options.salt === undefined ? undefined : Rng.of('say', options.salt);
  const env: Env = { speech, g, typ: g.typ, habits: habitsOf(speech), register: clamp(options.register ?? 0, 0, 1), known: new Set(), figures: false, clause };
  const out: WordToken[] = [];
  utterances.forEach((u, i) => {
    if (rng) env.rng = rng.fork(i);
    const line = words(env, u).map((w) => token(speech, w, i));
    const last = line[line.length - 1];
    if (last) last.end = true;
    out.push(...line);
  });
  return out;
}
