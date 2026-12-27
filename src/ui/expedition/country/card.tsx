/** What is known of a mound before anybody has dug: what a day of walking showed, and what a team found that walked it with a drawing board. */
import type { MoundView, View } from '../../../game/types.ts';
import { peak } from '../mound/start.ts';
import { count, inWords, listed, metres, upper } from '../words.tsx';

/** The numbers of the questions in the Institute's letter that name a mound. */
export const askedAbout = (v: View, m: MoundView): number[] => v.questions.flatMap((q, i) => (q.text.said?.includes(m.name) ? [i + 1] : []));

const LIES: Record<MoundView['lies'], string> = {
  open: 'It lies open.', forest: 'It lies under trees, and one sees little.', silt: 'The river has laid its silt over the lower part.', sand: 'Sand has blown over it.', fields: 'There are fields on it.', broken: 'The sea has broken off a part.',
};
const BUILT: Record<MoundView['built'], string> = { brick: 'mud brick', stone: 'stone', daub: 'clay and wattle', timber: 'timber' };

/** Three strokes and one across, as somebody might scratch them into a pot: beside the names of mounds where such things lay about. */
export const Scratches = () => <path d="M1.4 9.6L4.2 1.6M4.9 9.9L7.6 2.1M8.2 9.4L10 4.4M1.2 6.4L10.2 5.2" />;

/** The three wares of which most lay about. Two potters' lines that look alike in a sherd are one heap on the sorting table. */
function commonest(v: View, m: MoundView): { title: string; sherds: number }[] {
  const by = new Map<string, number>();
  for (const w of m.surface.wares) by.set(v.wares[w.ware]!.title, (by.get(v.wares[w.ware]!.title) ?? 0) + w.sherds);
  return [...by].map(([title, sherds]) => ({ title, sherds })).sort((a, b) => b.sherds - a.sherds).slice(0, 3);
}

export function Walked({ v, m }: { v: View; m: MoundView }) {
  const all = m.surface.wares.reduce((n, w) => n + w.sherds, 0);
  const most = commonest(v, m);
  const grass = v.pieces.filter((p) => p.mound === m.id && p.context === undefined).length;
  const higher = v.mounds.filter((x) => peak(x) > peak(m)).length;
  const rank = higher === 0 ? `, the highest of the ${inWords(v.mounds.length)}` : higher === v.mounds.length - 1 ? `, the lowest of the ${inWords(v.mounds.length)}` : '';
  return (
    <section class="walked">
      <h2>What a day of walking showed</h2>
      <p>
        {upper(count(Math.round(m.area), 'hectare'))}, {metres(peak(m))} high{rank}. Houses of {BUILT[m.built]}. {LIES[m.lies]}{' '}
        {all === 0 ? 'No sherds on the surface.' : `${all === 1 ? 'One sherd' : `${upper(inWords(all))} sherds`} of the commonest kinds: ${listed(most.map((w) => `${inWords(w.sherds)} of ${w.title}`))}.`}{' '}
        {m.surface.scratched ? 'Something with scratches on it lay about.' : 'Nothing with writing on it.'}
      </p>
      {m.walked > 0 && (
        <p>
          Since then a team has walked over it with a drawing board{m.walked === 1 ? '' : m.walked === 2 ? ' twice' : ` ${inWords(m.walked)} times`}, and brought {grass === 0 ? 'nothing with writing' : count(grass, 'piece with writing', 'pieces with writing')} from the grass.
        </p>
      )}
    </section>
  );
}
