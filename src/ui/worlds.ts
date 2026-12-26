/**
 * The worlds that the first page offers. Which are worth an expedition is known to whoever makes the game, who keeps the
 * list in `src/game/offered.ts`; as long as there is none, these three stand in for it (`docs/notes/game.md`, "Worlds").
 */
export interface Offered {
  seed: string;
  /** What one finds there, in a sentence. */
  says: string;
}

const THREE: readonly Offered[] = [
  { seed: 'c', says: 'The easiest to begin with: there is writing in every mound.' },
  { seed: 'a', says: 'Two kinds of writing, one of them in letters.' },
  { seed: 'j', says: 'Letters beside syllables, and most of the writing in one mound.' },
];

/** A list of things with a seed and a sentence, whatever the sentence is called there. */
function listIn(module: Record<string, unknown>): Offered[] {
  for (const x of Object.values(module)) {
    if (!Array.isArray(x)) continue;
    const out = x.flatMap((w: Record<string, unknown>) => {
      const says = Object.entries(w ?? {}).find(([key, value]) => key !== 'seed' && typeof value === 'string')?.[1];
      return typeof w?.seed === 'string' && says ? [{ seed: w.seed, says: says as string }] : [];
    });
    if (out.length > 0) return out;
  }
  return [];
}

const [list] = Object.values(import.meta.glob<Record<string, unknown>>('../game/offered.ts', { eager: true }));
const known = list ? listIn(list) : [];

export const OFFERED: readonly Offered[] = known.length > 0 ? known : THREE;
