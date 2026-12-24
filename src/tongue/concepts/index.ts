/**
 * Everything a language of this world can have a word for: the tables of this folder joined into one dictionary, and the
 * few lookups the other stages need.
 */
import type { ConceptId, Tech } from '../../history/types.ts';
import { GIVING, MAKING } from './action.ts';
import { BEASTS, HERDING, HUNTING } from './animals.ts';
import { BODY, LIFE, SICKNESS } from './body.ts';
import { CLOTH, CRAFT, STONES } from './craft.ts';
import { DISASTER, FAITH, MUSIC, WRITING } from './faith.ts';
import { FOOD } from './food.ts';
import { ADVERB, CRY, FUNCTION } from './function.ts';
import { HOUSE, VESSELS } from './house.ts';
import { FEELING, MIND, SPEECH } from './mind.ts';
import { MOTION, POSTURE } from './motion.ts';
import { ALIASES } from './lists.ts';
import { FIRE, LAND, SKY, SPACE, WATER } from './nature.ts';
import { NUMBER } from './number.ts';
import { KIN, PEOPLE, TRADES } from './people.ts';
import { FARMING, PLANTS } from './plants.ts';
import { CHARACTER, COLOUR, QUALITY } from './quality.ts';
import { LAW, RULE } from './state.ts';
import { TIME } from './time.ts';
import { TRADE, TRAVEL } from './trade.ts';
import { WAR } from './war.ts';
import { FIELDS } from './types.ts';
import type { Concept, Country, Field, Institution, Need } from './types.ts';

export * from './types.ts';
export { DERIVATIONS, GRAM_PATHS } from './gram.ts';
export * from './lists.ts';

export const CONCEPTS: readonly Concept[] = [
  ...LAND, ...WATER, ...SKY, ...FIRE, ...SPACE,
  ...BODY, ...LIFE, ...SICKNESS,
  ...KIN, ...PEOPLE, ...TRADES,
  ...BEASTS, ...HERDING, ...HUNTING,
  ...PLANTS, ...FARMING, ...FOOD,
  ...HOUSE, ...VESSELS, ...CRAFT, ...STONES, ...CLOTH,
  ...TRAVEL, ...TRADE, ...WAR, ...RULE, ...LAW,
  ...FAITH, ...WRITING, ...MUSIC, ...DISASTER,
  ...TIME, ...NUMBER, ...COLOUR, ...QUALITY, ...CHARACTER,
  ...FEELING, ...MIND, ...SPEECH,
  ...GIVING, ...MOTION, ...POSTURE, ...MAKING,
  ...ADVERB, ...CRY, ...FUNCTION,
];

const BY_ID: ReadonlyMap<string, Concept> = new Map(CONCEPTS.map((c) => [c.id, c]));

export const hasConcept = (id: ConceptId): boolean => BY_ID.has(id);

/** The dictionary id for a name used by another stage. */
export const conceptId = (id: string): ConceptId => (BY_ID.has(id) ? id : (ALIASES[id] ?? id));

export function concept(id: ConceptId): Concept {
  const c = BY_ID.get(id) ?? BY_ID.get(ALIASES[id] ?? '');
  if (!c) throw new Error(`no such concept: ${id}`);
  return c;
}

export const byField: Readonly<Record<Field, readonly Concept[]>> = Object.fromEntries(
  FIELDS.map((f) => [f, CONCEPTS.filter((c) => c.field === f)]),
) as unknown as Record<Field, readonly Concept[]>;

/** The concepts people have a use for who know these techniques, have these institutions and live in such country. */
export function available(
  techs: Iterable<Tech>,
  institutions: Iterable<Institution>,
  landscape: Iterable<Country>,
): Concept[] {
  const have = new Set<Need>([...techs, ...institutions]);
  const near = new Set(landscape);
  return CONCEPTS.filter((c) => (!c.needs || have.has(c.needs)) && (!c.where || c.where.some((w) => near.has(w))));
}
