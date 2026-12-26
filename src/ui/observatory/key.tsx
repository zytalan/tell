/** The key of the map: what the colours of this layer stand for, no more than fits in its corner. */
import { useMemo } from 'preact/hooks';
import type { FilmModel, NamesModel } from '../../worker/queries/atlas.ts';
import { useAsk } from '../client.ts';
import { hrefOf } from '../parts/thing.tsx';
import type { Layer } from '../router.ts';
import { night } from '../settings.ts';
import { swatchOf } from './swatches.ts';

const MOST = 7;

/** What is counted, where the words beside a colour do not say so themselves. */
const HEADS: Partial<Record<Layer, string>> = { languages: 'Peoples of each family', families: 'Peoples of each family', faiths: 'Peoples under each chief god', population: 'People on 50 by 50 km' };

interface Entry {
  label: number;
  text: string;
  count?: number;
  /** The sheet about it. */
  href?: string;
}

export function Key({ film, year, layer }: { film: FilmModel; year: number; layer: Layer }) {
  const { value: names } = useAsk('names', { year: Math.floor(year / 100) * 100 });
  const dark = night();
  const entries = useMemo(() => entriesOf(film, year, layer, names), [film, Math.floor(year / 25), layer, names]);
  if (!names && layer !== 'nothing' && layer !== 'population')
    return (
      <ul class="key lettering">
        <li class="quiet soon">The names are being looked up.</li>
      </ul>
    );
  if (entries.length === 0) return null;
  const shown = entries.slice(0, MOST);
  const rest = entries.length - shown.length;
  return (
    <ul class="key lettering" aria-label="Key">
      {HEADS[layer] && <li class="quiet">{HEADS[layer]}</li>}
      {shown.map((e) => {
        const [r, g, b] = swatchOf(film, layer, e.label, dark);
        return (
          <li key={e.label}>
            <svg width="22" height="12" aria-hidden="true">
              <rect x="0.5" y="0.5" width="21" height="11" fill={`rgb(${r} ${g} ${b} / ${layer === 'population' ? 0.62 : 0.42})`} stroke={`rgb(${r} ${g} ${b})`} stroke-width="1" />
            </svg>
            <span>
              {e.href ? <a href={e.href}>{e.text}</a> : e.text}
              {e.count !== undefined && `, ${e.count}`}
            </span>
          </li>
        );
      })}
      {rest > 0 && <li>and {rest} more</li>}
    </ul>
  );
}

function entriesOf(film: FilmModel, year: number, layer: Layer, names: NamesModel | undefined): Entry[] {
  const speaking = film.peoples.flatMap((p, id) => (p.born <= Math.max(0, year) && p.silent >= year ? [id] : []));
  const tally = (of: (id: number) => number): [number, number][] => {
    const n = new Map<number, number>();
    for (const id of speaking) n.set(of(id), (n.get(of(id)) ?? 0) + 1);
    return [...n].sort((a, b) => b[1] - a[1] || a[0] - b[0]);
  };
  const now = <T extends { from: number; id: number }>(list: T[]): number => (list.filter((x) => x.from <= year).at(-1) ?? list[0])?.id ?? -1;
  switch (layer) {
    case 'languages':
    case 'families': {
      const text = new Map(names?.families);
      return tally((id) => now(film.peoples[id]!.family)).flatMap(([label, count]) => (text.has(label) ? [{ label, text: text.get(label)!, count }] : []));
    }
    case 'writing':
      return year >= film.end ? [] : (names?.scripts ?? []).map(([label, text]) => ({ label, text, href: hrefOf('script', label) }));
    case 'faiths': {
      const text = new Map(names?.gods);
      return tally((id) => now(film.peoples[id]!.faith)).flatMap(([label, count]) => (text.has(label) ? [{ label, text: text.get(label)!, count }] : []));
    }
    case 'population':
      return ['30', '100', '300', '1 000', '3 000'].map((n, i) => ({ label: i + 1, text: `${n} or more` })).reverse();
    default:
      return [];
  }
}
