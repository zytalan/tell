/** One word through time, drawn to be printed, and the words of other languages laid under the same sounds. */
import { useMemo, useState } from 'preact/hooks';
import { framed } from '../frame.ts';
import type { Part, PathRow } from '../../worker/queries/rich.ts';
import { yearText } from '../numbers.ts';
import { useWidth } from './drawings.tsx';
import { Hear, say, saying } from './hear.tsx';
import { hrefOf, Thing, Word, Words } from './thing.tsx';
import { enters, weave } from './weave.ts';

type Of<T extends Part['t']> = Extract<Part, { t: T }>;

export function Path({ of, year }: { of: Of<'path'>; year: number }) {
  const { ref, width } = useWidth(428);
  const w = useMemo(() => weave(of.strands, width), [of, width]);
  const [over, setOver] = useState(-1);
  const wide = width >= 680;

  // Its whole way can be listened to: every stage at which it sounded different, from the first to the last.
  const line = useMemo(() => {
    const own = new Set(of.strands.at(-1)!.rows);
    const out: { say: string; slot: number }[] = [];
    w.slots.forEach((s, slot) => {
      const row = s.rows.find((r) => own.has(r));
      if (row && row.say !== out.at(-1)?.say) out.push({ say: row.say, slot });
    });
    return out;
  }, [w]);
  const now = saying.value?.key === 'path' ? line[saying.value.word]?.slot ?? -1 : -1;
  const shown = now >= 0 ? now : over;

  // The reader's year on the ruler.
  const next = w.slots.findIndex((s) => s.year >= year);
  const here = next > 0 ? w.slots[next - 1]!.y + ((year - w.slots[next - 1]!.year) / (w.slots[next]!.year - w.slots[next - 1]!.year)) * (w.slots[next]!.y - w.slots[next - 1]!.y) : next === 0 && w.slots[0]!.year === year ? w.slots[0]!.y : undefined;
  return (
    <div class="path">
      <p class="tools">
        <button type="button" class="more" onClick={() => void say(line.map((x) => x.say), 'path', 'word')}>
          {now >= 0 ? 'Stop' : 'Hear it through time'}
        </button>
        {!framed && (
          <button type="button" class="more" onClick={() => window.print()}>
            Print this sheet
          </button>
        )}
      </p>
      <div ref={ref} class="wide">
      <div class={`weave${wide ? ' broad' : ''}`} style={{ height: `${w.height}px`, width: `${w.width}px` }} onMouseLeave={() => setOver(-1)}>
        <svg width={w.width} height={w.height} viewBox={`0 0 ${w.width} ${w.height}`} role="img" aria-label="The sounds of the word as threads, from its first form to its last">
          <line x1={w.ruler.left} x2={w.ruler.left} y1={w.slots[0]!.y} y2={w.slots.at(-1)!.y} stroke="var(--ink-2)" stroke-width="0.8" />
          {w.ruler.ticks.map((t) => (
            <line key={t.y} x1={w.ruler.left - (t.long ? 7 : 3.5)} x2={w.ruler.left} y1={t.y} y2={t.y} stroke="var(--ink-2)" stroke-width={t.long ? 0.9 : 0.6} />
          ))}
          {w.slots.map((s, i) => (
            <g key={i}>
              {s.rows.some((r) => r.border) && i > 0 && <line x1={w.ruler.left} x2={w.width} y1={s.y - w.big * 0.86 - 6} y2={s.y - w.big * 0.86 - 6} stroke="var(--hair)" stroke-width="0.8" />}
              <line x1={w.ruler.left - 3} x2={w.ruler.left + 5} y1={s.y} y2={s.y} stroke="var(--ink)" stroke-width="1" />
              {(i === 0 || w.slots[i - 1]!.year !== s.year) && (
                <text class="year" x={w.ruler.left - 9} y={s.y + 4} text-anchor="end">
                  {yearText(s.year)}
                </text>
              )}
            </g>
          ))}
          {here !== undefined && <path d={`M${w.ruler.left + 1.5} ${here}l8 -4.5v9z`} fill="var(--ink)" />}
          {w.threads.map((t, i) => (
            <path key={i} d={t.d} fill="none" class={t.loud ? 'thread loud' : 'thread'} />
          ))}
          {w.ends.map((e, i) => (
            <line key={i} x1={e.x - 5} x2={e.x + 5} y1={e.y} y2={e.y} class="lost" />
          ))}
          {shown >= 0 && w.slots[shown] && <Whole of={w.slots[shown]!.rows} w={w} />}
          {w.letters.map((l, i) => (
            <text key={i} x={l.x} y={l.y + (l.full ? w.big : w.small) * 0.3} text-anchor="middle" class={l.full ? 'letter-full' : 'letter-new'} style={{ fontSize: `${l.full ? w.big : w.small}px` }}>
              {l.stress && (l.full || l.stress === 'moved') && <tspan class={l.stress === 'moved' ? 'fresh' : undefined}>ˈ</tspan>}
              <tspan class={l.fresh ? 'fresh' : undefined}>{l.ipa}</tspan>
            </text>
          ))}
        </svg>
        {w.slots.map((s, i) => (
          <div key={i} class={`event${shown === i ? ' on' : ''}`} style={{ top: `${s.y - 13}px`, left: `${w.text.left}px`, width: `${w.text.width}px` }} onMouseEnter={() => setOver(i)}>
            {s.rows.map((r, k) => (
              <Event key={k} row={r} named={enters(s.rows, k)} wide={wide} />
            ))}
          </div>
        ))}
      </div>
      </div>
      {of.text.map((t, i) => (
        <p key={i} class="legend">
          <Words text={t} />
        </p>
      ))}
    </div>
  );
}

/** The word as it was at a point of its way, all of it, for whoever points there. */
function Whole({ of, w }: { of: readonly PathRow[]; w: ReturnType<typeof weave> }) {
  const slot = w.slots.findIndex((s) => s.rows === of);
  const there = new Set(w.letters.filter((l) => l.slot === slot && l.ipa).map((l) => Math.round(l.x)));
  // Letters of rows that are not written out stand on the ends of their threads.
  const y = w.slots[slot]!.y;
  const spots = w.threads.flatMap((t) => {
    const end = /(-?[\d.]+)$/.exec(t.d)![1]!;
    if (Math.abs(Number(end) - y) > 0.6) return [];
    const x = t.d.includes('C') ? Number(/([\d.]+) [\d.]+$/.exec(t.d)![1]) : Number(/^M([\d.]+)/.exec(t.d)![1]);
    return [x];
  }).sort((a, b) => a - b);
  const letters = of.flatMap((r) => (r.full ? [] : r.letters.filter((l) => !l.fresh)));
  const free = spots.filter((x) => !there.has(Math.round(x)));
  return (
    <>
      {letters.slice(0, free.length).map((l, i) => (
        <text key={i} x={free[i]} y={y + w.small * 0.3} text-anchor="middle" class="letter-new" style={{ fontSize: `${w.small}px` }}>
          {l.ipa}
        </text>
      ))}
    </>
  );
}

function Event({ row, named, wide }: { row: PathRow; named: boolean; wide: boolean }) {
  return (
    <p>
      <span class="form">
        <i class="word">{row.word}</i>
        <Hear say={[row.say]} what={row.word} id={`${row.year} ${row.say}`} />
      </span>
      <span class="what">
        {named && (
          <>
            <Thing of={row.border!} class="lect" />{' '}
          </>
        )}
        {row.law === undefined ? (
          <Words text={(wide && row.more) || row.text} />
        ) : (
          <a class="plain" href={hrefOf('law', row.law, Math.max(0, row.year))}>
            <Words text={(wide && row.more) || row.text} />
          </a>
        )}
      </span>
    </p>
  );
}

// ---------------------------------------------------------------------------------------------------------------
// The same word elsewhere
// ---------------------------------------------------------------------------------------------------------------

export function Reflexes({ of }: { of: Of<'reflexes'> }) {
  const [all, setAll] = useState(false);
  const rows = all || of.rows.length <= of.show + 2 ? of.rows : of.rows.slice(0, of.show);
  // Cells before and behind the old word are only there if something stands in them.
  const used = (k: number): boolean => (k > 0 && k <= of.letters.length) || rows.some((r) => r.cells[k] !== '');
  const columns = Array.from({ length: of.letters.length + 2 }, (_, k) => k).filter(used);
  const told = rows.some((r) => r.means);
  const loans = rows.findIndex((r) => r.how === 'borrowed');
  return (
    <>
      <div class="wide">
        <table class="reflexes">
          <thead>
            <tr>
              <th scope="row">
                <Word of={of.from} />
              </th>
              {columns.map((k) => (
                <th key={k} scope="col" class="ipa">
                  {of.letters[k - 1] ?? ''}
                </th>
              ))}
              {told && <td />}
            </tr>
          </thead>
          <tbody>
            {rows.map((r, i) => (
              <>
                {i === loans && (
                  <tr key="loans" class="between">
                    <td colSpan={columns.length + 2}>Borrowed</td>
                  </tr>
                )}
                <tr key={r.word.id} class={r.how}>
                  <th scope="row">
                    <Thing of={r.language} />
                  </th>
                  {columns.map((k) => (
                    <td key={k} class="ipa">
                      <Thing of={{ ...r.word, text: r.cells[k]! }} class="plain" />
                    </td>
                  ))}
                  {told && <td class="means">{r.means && `“${r.means}”`}</td>}
                </tr>
              </>
            ))}
          </tbody>
        </table>
      </div>
      {of.rows.length > rows.length || all ? (
        <button type="button" class="more" onClick={() => setAll(!all)}>
          {all ? 'Fewer' : `${of.rows.length - rows.length} more`}
        </button>
      ) : null}
      {of.text.map((t, i) => (
        <p key={i}>
          <Words text={t} />
        </p>
      ))}
    </>
  );
}
