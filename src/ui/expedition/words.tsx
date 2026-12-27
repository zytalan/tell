/** Names and sentences of the player's side: how a mound is called on the map, how numbers are said, foreign words in a sentence. */
import type { MoundId } from '../../desk/types.ts';
import type { ContextView, LayerId, LayerView, MoundView, PieceView, Said, ThingView, View } from '../../game/types.ts';
import type { Form } from '../../tongue/types.ts';
import { nameCase, scholar } from '../../tongue/phon/ipa.ts';
import { Hear } from '../parts/hear.tsx';
import { HearHer } from './voice.tsx';

/** A name as one writes it on a map, without the marks of the notebook. The catch in the throat is set as a proper apostrophe. */
export const named = (form: Form): string => nameCase(form).replace(/'/g, '\u2019');
export const nameOf = (m: Pick<MoundView, 'name'>): string => named(m.name);

/** The word as it was taken down, with every mark. */
export const taken = (form: Form): string => scholar(form);

const SMALL = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'];
export const inWords = (n: number): string => SMALL[n] ?? String(n);
export const upper = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);

/** "one piece", "31 pieces" */
export const count = (n: number, one: string, many = `${one}s`): string => `${inWords(n)} ${n === 1 ? one : many}`;
export const metres = (x: number): string => `${x.toFixed(1)}\u00a0m`;
export const listed = (xs: readonly string[]): string => (xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs.at(-1)}`);

/** What the speaker calls a thing they say by heart, to be put into a sentence: "what one says while one washes one’s hands". What they add to it is left out. */
export const byHeart = (says: string): string => {
  const first = says.split(/\.(?:\s|$)/)[0]!;
  return first.charAt(0).toLowerCase() + first.slice(1);
};

const NTH = ['first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth', 'ninth', 'tenth', 'eleventh', 'twelfth'];
/** "the ninth row", "row 34": beyond twelve one does not count in words any more. */
export const nth = (n: number, of: string): string => (NTH[n - 1] ? `the ${NTH[n - 1]} ${of}` : `${of} ${n}`);

/** Columns have letters and rows numbers, as in every excavation: K 9, and after Z comes AA. */
export function columnName(x: number): string {
  let out = '';
  for (let n = x + 1; n > 0; n = Math.floor((n - 1) / 26)) out = String.fromCharCode(65 + ((n - 1) % 26)) + out;
  return out;
}
export const squareName = (square: number, w: number): string => `${columnName(square % w)}\u2009${Math.floor(square / w) + 1}`;

/** `4/VII` without the mound, where the mound is known. */
export const numeral = (l: Pick<LayerView, 'label'>): string => l.label.slice(l.label.indexOf('/') + 1);
/** What a layer is called: by its number, and by the player's name if it has one. */
export const layerName = (l: LayerView): string => (l.name ? `${numeral(l)}, ${l.name}` : numeral(l));

export const moundOf = (v: View, id: MoundId): MoundView => v.mounds[id]!;
/** The engine counts mounds; whoever has dug in them calls them by their names. */
export const withNames = (text: string, v: Pick<View, 'mounds'>): string => text.replace(/\bmound (\d+)\b/gi, (all, no: string) => (v.mounds[Number(no) - 1] ? nameOf(v.mounds[Number(no) - 1]!) : all));

const byId = new WeakMap<readonly LayerView[], Map<LayerId, LayerView>>();
/** A layer by its number. The list of the view has gaps: a layer from which everything was taken away is struck off. */
export function layerOf(v: Pick<View, 'layers'>, id: LayerId): LayerView | undefined {
  let map = byId.get(v.layers);
  if (!map) byId.set(v.layers, (map = new Map(v.layers.map((l) => [l.id, l]))));
  return map.get(id);
}
/** The numeral of a layer by its number, for places where only that is wanted. */
export const numeralOf = (v: Pick<View, 'layers'>, id: LayerId): string => {
  const l = layerOf(v, id);
  return l ? numeral(l) : '';
};

/** Plain text as a compositor sets it: curly quotes, one sign for three points, a dash that is a dash. */
export const typeset = (s: string): string =>
  s
    .replace(/\.\.\./g, '\u2026')
    .replace(/(^|[\s(\u2014\u2013])"/g, '$1\u201c')
    .replace(/"/g, '\u201d')
    .replace(/(^|[\s(\u201c])'(?=\w)/g, '$1\u2018')
    .replace(/'/g, '\u2019')
    .replace(/ - /g, ' \u2013 ');

/** A sentence of the engine with its foreign words set in italics, each to be heard. */
export function Sentence({ of, names, quiet }: { of: Said; names?: boolean; quiet?: boolean }) {
  return (
    <>
      {of.text.split(/(\{\d+\})/).map((part, i) => {
        const at = /^\{(\d+)\}$/.exec(part)?.[1];
        if (at === undefined) return part;
        const form = of.said?.[Number(at)] ?? '';
        const written = names === false ? taken(form) : named(form);
        return (
          <span key={i} class="heard">
            {names === false ? <i class="word">{written}</i> : <span title={taken(form)}>{written}</span>}
            {!quiet && (names === false ? <Hear say={[form]} what={written} /> : <HearHer say={[form]} what={written} />)}
          </span>
        );
      })}
    </>
  );
}

/** What stood there, as one would say it in passing: "burnt rooms", "the graves". */
export function whatStood(c: ContextView): string {
  const burnt = c.ash === 'much' ? 'burnt ' : '';
  switch (c.shows) {
    case 'small rooms':
      return `${burnt}rooms`;
    case 'great walls':
      return burnt ? 'burnt building' : 'great building';
    case 'thick wall':
      return 'thick wall';
    case 'gap in the wall':
      return 'gate';
    case 'graves':
      return 'graves';
    case 'heap of rubbish':
      return 'rubbish heap';
    case 'quay':
      return 'quay';
    case 'workshop floors':
      return `${burnt}workshops`;
    case 'rows of bins':
      return `${burnt}storerooms`;
    default:
      return c.ash === 'much' ? 'ashes' : 'upper earth';
  }
}

const THINGS: Record<PieceView['support'], string> = {
  tablet: 'clay tablet', potsherd: 'potsherd', vessel: 'vessel', stela: 'stone slab', wall: 'building stone', rock: 'rock face', statue: 'piece of a statue', seal: 'seal', bronze: 'bronze', lead: 'lead sheet', coin: 'coin', cylinder: 'clay cylinder',
} as Record<PieceView['support'], string>;
/** "Burnt clay tablet, broken, 6 cm" */
export function pieceName(p: PieceView): string {
  const what = THINGS[p.support] ?? p.support;
  return upper(`${p.burnt ? 'burnt ' : ''}${what}${p.broken ? ', broken' : ''}, ${p.size} cm`);
}
/** Where a piece was found, in a line. */
export function pieceFrom(v: View, p: PieceView): string {
  const m = moundOf(v, p.mound);
  const c = p.context === undefined ? undefined : v.contexts[p.context];
  const l = c && layerOf(v, c.layer);
  return `${nameOf(m)}, ${l ? `layer ${numeral(l)}, ` : ''}${squareName(p.square, m.w)}, ${c ? `${metres(p.depth)} deep` : 'on the surface'}`;
}

/** Things a digger finds, one and many. What is not here is called by its own name. */
const FOUND: Record<string, [string, string]> = {
  arrow: ['arrowhead', 'arrowheads'], ash: ['patch of ash', 'patches of ash'], box: ['chest', 'chests'], charcoal: ['patch of charcoal', 'patches of charcoal'], corpse: ['body', 'bodies'], foundation: ['foundation deposit', 'foundation deposits'], grain: ['bin of grain', 'bins of grain'],
  image: ['small figure', 'small figures'], knife: ['knife', 'knives'], mouse: ['mouse', 'mice'], spindle: ['spindle whorl', 'spindle whorls'], weight: ['weight', 'weights'], wall: ['wall', 'walls'],
};
/** "Five jars, smashed." and what else there is to say about the way they lay. */
export function thingName(x: ThingView): string {
  const [one, many] = FOUND[x.thing] ?? [x.thing, `${x.thing}s`];
  return `${upper(count(x.count, one, many))}, ${x.state}.${x.note ? ` ${x.note}` : ''}`;
}
