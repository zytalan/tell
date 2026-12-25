/** A count beside what chance would give: a line from nothing, on it chance as a grey span and what was found as a black stroke. */
import type { Weight } from '../../../desk/types.ts';

/** Fewer than so many are not laid on the scales: they say what one wrote, and nothing about chance. */
export const FEW = 4;

const nice = (x: number): number => {
  const step = 10 ** Math.floor(Math.log10(Math.max(1, x)));
  return [1, 2, 3, 4, 5, 6, 8, 10].map((k) => k * step).find((k) => k >= x) ?? x;
};

export function Scale({ w, was }: { w: Weight; was?: number | undefined }) {
  const top = Math.max(1, Math.min(w.of, nice(Math.max(w.found, w.chance[1], was ?? 0, 4) * 1.5)));
  const at = (n: number): string => `${Math.round((Math.min(n, top) / top) * 10000) / 100}%`;
  return (
    <svg class="scale" width="100%" height="29" role="img" aria-label={`Found ${w.found}, by chance ${w.chance[0]} to ${w.chance[1]}`}>
      <line class="axis" x1="0" x2="100%" y1="11.5" y2="11.5" />
      <rect class="chance" x={at(w.chance[0])} y="7" height="9" style={{ width: `max(3px, ${((Math.min(top, w.chance[1]) - Math.min(top, w.chance[0])) / top) * 100}%)` }} />
      {was !== undefined && was !== w.found && <line class="was" x1={at(was)} x2={at(was)} y1="5" y2="18" />}
      <line class="found" x1={at(w.found)} x2={at(w.found)} y1="2" y2="21" />
      <text x="0" y="28.5">0</text>
      <text x="100%" y="28.5" text-anchor="end">
        {top}
      </text>
    </svg>
  );
}

const chance = ({ chance: [a, b] }: Weight): string => (Math.round(a) === Math.round(b) ? String(Math.round(a)) : `${Math.round(a)} to ${Math.round(b)}`);
/** "23 of 207 words sound like words you know." The scales give a name to what they count; a page wants a sentence. */
function said({ what, found, of }: Weight): string {
  if (what.startsWith('equations')) return `The rules explain ${found} of ${of} matched words.`;
  const rest = what.replace('lists whose total is', 'lists that end in').replace(' that ', ' ');
  return `${found} of ${of} ${rest}.`;
}

export const inSentence = (w: Weight): string => `${said(w)} Dealt out at random it would be ${chance(w)}.`;
/** The same of something that is only being tried. */
export const inWeight = (w: Weight): string => `Of ${w.of} words one could then read ${w.found === 0 ? 'none sounds like a word' : `${w.found} would sound like words`} you know, by chance ${chance(w)}.`;
