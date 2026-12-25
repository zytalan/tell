/** What is known of a mound before anybody has dug: what a day of walking showed. */
import type { MoundView, View } from '../../../game/types.ts';
import { count, inWords, listed, upper } from '../words.tsx';

const LIES: Record<MoundView['lies'], string> = {
  open: 'It lies open.', forest: 'It lies under trees, and one sees little.', silt: 'The river has laid its silt over the lower part.', sand: 'Sand has blown over it.', fields: 'There are fields on it.', broken: 'The sea has broken off a part.',
};
const BUILT: Record<MoundView['built'], string> = { brick: 'mud brick', stone: 'stone', daub: 'clay and wattle', timber: 'timber' };

export function Walked({ v, m }: { v: View; m: MoundView }) {
  const all = m.surface.wares.reduce((n, w) => n + w.sherds, 0);
  const most = [...m.surface.wares].sort((a, b) => b.sherds - a.sherds).slice(0, 3);
  return (
    <section class="walked">
      <h2>What a day of walking showed</h2>
      <p>
        {upper(count(Math.round(m.area), 'hectare'))}, {m.height.toFixed(1)} m high, houses of {BUILT[m.built]}. {LIES[m.lies]}{' '}
        {all === 0 ? 'No sherds on the surface.' : `${all === 1 ? 'One sherd' : `${upper(inWords(all))} sherds`} of the commonest kinds: ${listed(most.map((w) => `${inWords(w.sherds)} of ${v.wares[w.ware]!.title}`))}.`}{' '}
        {m.surface.scratched ? 'Something with scratches on it lay about.' : 'Nothing with writing on it.'}
      </p>
    </section>
  );
}
