/** The layers of a mound as a key to the section, and one of them with everything that lay in it. */
import { useEffect, useMemo, useState } from 'preact/hooks';
import type { ContextView, LayerId, LayerView, MoundView, View } from '../../../game/types.ts';
import { act } from '../play.ts';
import { Pieces } from '../teams.tsx';
import { count, inWords, layerOf, metres, numeral, numeralOf, squareName, thingName, upper, whatStood } from '../words.tsx';
import { over, picked } from './state.ts';
import { strataOf } from './strata.ts';

const contextsOf = (v: View, l: LayerView): ContextView[] => l.contexts.map((id) => v.contexts[id]!);

/** What a layer is, in two or three words, from the square that says most about it. */
function gist(cs: readonly ContextView[]): string {
  const says = cs.find((c) => c.ash === 'much' && c.shows) ?? cs.find((c) => c.shows && c.shows !== 'open ground') ?? cs.find((c) => c.shows) ?? cs[0];
  if (!says) return '';
  if (says.shows && says.shows !== 'open ground') return whatStood(says);
  if (says.shows === 'open ground') return says.floors > 0 ? 'open ground' : says.soil;
  return says.soil;
}

const thickness = (cs: readonly ContextView[]): string => {
  const all = cs.map((c) => c.bottom - c.top);
  const [a, b] = [Math.min(...all), Math.max(...all)];
  return b - a < 0.15 ? metres(b) : `${a.toFixed(1)} to ${metres(b)}`;
};

export function Layers({ v, m }: { v: View; m: MoundView }) {
  const here = picked.value;
  const layer = here === undefined ? undefined : layerOf(v, here);
  const strata = useMemo(() => strataOf(v, m), [v.contexts, m.pits]);
  if (layer && layer.mound === m.id && layer.contexts.length > 0) return <Layer v={v} m={m} l={layer} strata={strata} />;
  if (strata.length === 0) return null;
  return (
    <section class="layers-of">
      <h2>Layers</h2>
      <ol>
        {strata.map((id) => {
          const l = layerOf(v, id)!;
          const cs = contextsOf(v, l);
          const pieces = cs.reduce((n, c) => n + c.pieces.length, 0);
          return (
            <li key={id} class={over.value === id ? 'on' : undefined}>
              <button type="button" onPointerEnter={() => (over.value = id)} onPointerLeave={() => (over.value = undefined)} onFocus={() => (over.value = id)} onBlur={() => (over.value = undefined)} onClick={() => (picked.value = id)}>
                <b>{numeral(l)}</b>
                <span>
                  {l.name ? <i>{l.name}</i> : upper(gist(cs))}
                  {pieces > 0 && <em>{count(pieces, 'piece')}</em>}
                </span>
                <small>{thickness(cs)}</small>
              </button>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

function Layer({ v, m, l, strata }: { v: View; m: MoundView; l: LayerView; strata: readonly LayerId[] }) {
  const [why, setWhy] = useState('');
  useEffect(() => setWhy(''), [l.id]);
  const cs = contextsOf(v, l).sort((a, b) => a.square - b.square);
  const pieces = cs.flatMap((c) => c.pieces);
  const sherds = l.sherds.reduce((n, s) => n + s.count, 0);
  const at = strata.indexOf(l.id);
  const step = (d: number): void => {
    const to = strata[at + d];
    if (to !== undefined) picked.value = to;
  };
  const move = (c: ContextView, to: string): void => {
    void act({ t: 'relink', context: c.id, layer: to === 'new' ? 'new' : Number(to) }).then((o) => {
      setWhy(o.ok ? '' : o.why);
      // One follows the earth, not the number.
      if (o.ok && to !== 'new' && cs.length === 1) picked.value = Number(to);
    });
  };
  return (
    <section class="layer">
      <p class="back">
        <button type="button" onClick={() => (picked.value = undefined)}>
          All layers
        </button>
        <span>
          <button type="button" disabled={at <= 0} onClick={() => step(-1)}>
            Above
          </button>
          <button type="button" disabled={at >= strata.length - 1} onClick={() => step(1)}>
            Below
          </button>
        </span>
      </p>
      <h2>
        <b>{numeral(l)}</b>
        <input
          key={l.id}
          aria-label={`Name of layer ${numeral(l)}`}
          placeholder={gist(cs)}
          defaultValue={l.name ?? ''}
          maxLength={60}
          onChange={(e) => void act({ t: 'call', layer: l.id, name: e.currentTarget.value })}
          onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
        />
      </h2>
      {cs.map((c) => (
        <Context key={c.id} v={v} m={m} l={l} c={c} strata={strata} move={(to) => move(c, to)} />
      ))}
      {why && (
        <p class="refused" role="alert">
          {why}
        </p>
      )}
      <Pieces v={v} ids={pieces} />
      {sherds > 0 && (
        <p class="quiet">
          {upper(count(sherds, 'sherd'))}:{' '}
          {[...l.sherds]
            .sort((a, b) => b.count - a.count)
            .slice(0, 4)
            .map((s) => `${s.count} of ${v.wares[s.ware]!.title}`)
            .join(', ')}
          {l.sherds.length > 4 ? ', and others' : ''}.
        </p>
      )}
    </section>
  );
}

/** One layer in one square: what it is made of, what lay in it, and why it is held to be this layer. */
function Context({ v, m, l, c, strata, move }: { v: View; m: MoundView; l: LayerView; c: ContextView; strata: readonly LayerId[]; move: (to: string) => void }) {
  const pit = m.pits.find((p) => p.square === c.square)!;
  const place = pit.contexts.indexOf(c.id);
  const order = (id: number | undefined): number => (id === undefined ? -1 : strata.indexOf(v.contexts[id]!.layer));
  // Only layers that can lie between its neighbours in this square come into question.
  const [lo, hi] = [order(pit.contexts[place - 1]), place + 1 < pit.contexts.length ? order(pit.contexts[place + 1]) : strata.length];
  const could = strata.filter((id, i) => i > lo && i < hi && id !== l.id);
  const { link } = c;
  const why = link.why
    .map((s) => s.replace(new RegExp(`\\b${m.no}/`, 'g'), '').replace(/square (\d+)$/, (_, q: string) => squareName(Number(q), m.w)))
    .join(', ');
  return (
    <div class="context">
      <p class="earth">
        <b>{squareName(c.square, m.w)}</b> {c.top.toFixed(1)} to {metres(c.bottom)}
        {c.through ? '' : ', and further down'}
      </p>
      <p>
        {upper(c.soil)}
        {c.shows ? `, ${c.shows}` : ''}
        {c.ash === 'none' ? '' : `, ${c.ash} ash`}
        {c.floors > 0 ? `, ${count(c.floors, 'floor')}` : ''}
        {c.goes.length > 0 ? `. The building goes on to the ${c.goes.join(' and ')}` : ''}.
      </p>
      {c.things.length > 0 && (
        <ul>
          {c.things.map((x, i) => (
            <li key={i}>{thingName(x)}</li>
          ))}
        </ul>
      )}
      {(link.by === 'player' || l.contexts.length > 1 || link.sure < 0.75 || could.length > 0) && (
        <p class="link">
          {link.by === 'player' ? 'Put here by you.' : `${link.sure >= 0.75 ? 'The foreman is sure' : link.sure >= 0.5 ? 'The foreman believes it' : 'The foreman does not know'}: ${why}.`}{' '}
          {link.other !== undefined && link.other !== l.id && could.includes(link.other) && (
            <button type="button" onClick={() => move(String(link.other))}>
              It is {numeralOf(v, link.other)}
            </button>
          )}
          {l.contexts.length > 1 && (
            <button type="button" onClick={() => move('new')}>
              Take it out
            </button>
          )}
          {could.length > 0 && (
            <label>
              Put it to{' '}
              <select value="" onChange={(e) => e.currentTarget.value && move(e.currentTarget.value)}>
                <option value="">…</option>
                {could.map((id) => (
                  <option key={id} value={String(id)}>
                    {numeralOf(v, id)} {layerOf(v, id)!.name ?? gist(contextsOf(v, layerOf(v, id)!))}
                  </option>
                ))}
              </select>
            </label>
          )}
        </p>
      )}
    </div>
  );
}

/** "Eight layers, 26.6 m" for the line under the name of the mound. */
export const soFar = (v: View, m: MoundView): string => {
  if (m.pits.length === 0) return m.walked > 0 ? 'Walked, nothing dug.' : 'Nothing has been dug here.';
  const deep = Math.max(...m.pits.map((p) => Math.max(p.whole, p.sounding)));
  const pieces = v.pieces.filter((p) => p.mound === m.id).length;
  return `${upper(count(m.layers.length, 'layer'))} in ${count(m.pits.length, 'square')}, ${metres(deep)} at the deepest${pieces > 0 ? `, ${inWords(pieces)} ${pieces === 1 ? 'piece' : 'pieces'} with writing` : ''}.`;
};
