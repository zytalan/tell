/**
 * Everything a language of this world can have a word for: the tables of this folder joined into one dictionary, and the
 * few lookups the other stages need.
 */
import type { ConceptId, Tech } from '../../history/types.ts';
import { BEASTS, HERDING, HUNTING } from './animals.ts';
import { BODY, LIFE, SICKNESS } from './body.ts';
import { FIRE, LAND, SKY, SPACE, WATER } from './nature.ts';
import { KIN, PEOPLE, TRADES } from './people.ts';
import { FIELDS } from './types.ts';
import type { Concept, Country, Field, Institution, Need } from './types.ts';

export * from './types.ts';

export const CONCEPTS: readonly Concept[] = [
  ...LAND, ...WATER, ...SKY, ...FIRE, ...SPACE,
  ...BODY, ...LIFE, ...SICKNESS,
  ...KIN, ...PEOPLE, ...TRADES,
  ...BEASTS, ...HERDING, ...HUNTING,
];

const BY_ID: ReadonlyMap<string, Concept> = new Map(CONCEPTS.map((c) => [c.id, c]));

export const hasConcept = (id: ConceptId): boolean => BY_ID.has(id);

export function concept(id: ConceptId): Concept {
  const c = BY_ID.get(id);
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
