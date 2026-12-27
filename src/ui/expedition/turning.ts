/** The page between two seasons: one or two sentences about what happened, made from what the player may know. */
import type { Season, View } from '../../game/types.ts';
import { ordinal } from '../../worker/play/standing.ts';
import { learnt } from './house/read.ts';
import { count, inWords, metres, nameOf, upper, whatStood } from './words.tsx';

export interface Turning {
  head: string;
  text: string[];
  on: string;
  /** Something has come that wants to be read before one goes on. */
  post?: string;
}

/** Where most of this summer's pieces come from: the layer, and what stood there. */
function richest(v: View, pieces: View['pieces']): { n: number; where: string } | undefined {
  const by = new Map<string, { n: number; where: string }>();
  for (const p of pieces) {
    const c = p.context === undefined ? undefined : v.contexts[p.context];
    const key = c ? `${c.layer}` : `m${p.mound}`;
    const at = nameOf(v.mounds[p.mound]!);
    const e = by.get(key) ?? { n: 0, where: c ? `the ${whatStood(c)} at ${at}` : `the surface of ${at}` };
    e.n++;
    by.set(key, e);
  }
  return [...by.values()].sort((a, b) => b.n - a.n)[0];
}

/** How deep the deepest trench of this summer's mounds is, where that is worth a sentence. */
function deepest(v: View): string | undefined {
  const pits = v.mounds.flatMap((m) => m.pits.map((p) => ({ m, p, d: Math.max(p.sounding, p.whole) })));
  const best = pits.sort((a, b) => b.d - a.d)[0];
  if (!best || best.d < 0.5) return undefined;
  return best.p.ground ? `At ${nameOf(best.m)} we stand on untouched ground, ${metres(best.d)} down.` : `At ${nameOf(best.m)} we are ${metres(best.d)} down and there is more below.`;
}

export function turning(v: View, to: Season): Turning {
  switch (to) {
    case 'autumn': {
      const mine = v.pieces.filter((p) => p.year === v.year);
      const most = richest(v, mine);
      const text =
        mine.length === 0
          ? ['Nothing with writing on it came up this summer.']
          : [`${upper(count(mine.length, 'piece'))} ${mine.length === 1 ? 'is' : 'are'} on the desk${most && mine.length > 1 ? `, ${most.n === mine.length ? 'all' : inWords(most.n)} of them from ${most.where}` : most ? `, from ${most.where}` : ''}.`];
      const down = deepest(v);
      return { head: 'Autumn', text: down ? [...text, down] : text, on: 'To the desk' };
    }
    case 'winter':
      // Whether anybody will open is not said here: in the first winter in which nobody does, the page is the same as in every other.
      return learnt(v) ? { head: 'Winter', text: ['There is nobody to visit.'], on: 'Go on' } : { head: 'Winter', text: [`There is time for ${inWords(v.evenings)} evenings at the house.`], on: 'Go to the house' };
    case 'spring': {
      const mine = v.speaker.evenings.filter((e) => e.when.year === v.year);
      const words = mine.reduce((n, e) => n + e.scene.told.words.length + e.scene.told.names.length, 0);
      return { head: 'Spring', text: [mine.length === 0 ? 'No evening was spent at the house.' : words > 0 ? `${upper(count(words, 'word'))} went into the notebook in ${count(mine.length, 'evening')}.` : `${upper(count(mine.length, 'evening'))} ${mine.length === 1 ? 'was' : 'were'} spent at the house.`], on: 'To the letters' };
    }
    case 'summer': {
      const post = v.letters.filter((l) => l.year === v.year - 1).length;
      return { head: `${ordinal(v.year)} summer`, text: [`There is money for ${v.money} team-weeks, and there are ${inWords(v.teams.length)} teams.`, ...(post > 0 ? [`${upper(count(post, 'letter'))} ${post === 1 ? 'has' : 'have'} come.`] : [])], on: 'Unfold the map', ...(post > 0 ? { post: post === 1 ? 'Read the letter' : 'Read the letters' } : {}) };
    }
    case 'answers':
      return { head: 'The digging is done', text: ['What is left are the answers, and one last text to be read aloud.'], on: 'To the questions' };
    case 'over':
      return { head: 'The end', text: ['What was found is laid beside what was.'], on: 'Look' };
  }
}
