/** Signs and scripts as drawings: every sign is drawn stroke by stroke as the tool of its time left it. */
import { useState } from 'preact/hooks';
import type { Drawn, Part, Ref } from '../../worker/queries/rich.ts';
import { spaced, yearText } from '../numbers.ts';
import { useWidth } from './drawings.tsx';
import { hrefOf, subject, Thing, Words } from './thing.tsx';

type Of<T extends Part['t']> = Extract<Part, { t: T }>;

/** Height of the box in which the worker draws a sign. */
const BOX = 400;

const Ink = ({ of }: { of: Drawn }) => (of.pen ? <path d={of.d} class="line" stroke-width={of.pen} /> : <path d={of.d} />);

/** A sign as large as asked for; `size` is the height of its box in pixels. */
export function Glyph({ of, size, room }: { of: Drawn; size: number; room?: number }) {
  // A broad sign is made smaller rather than run into its neighbour.
  const high = room === undefined ? size : Math.min(size, (room / of.width) * BOX);
  const wide = (of.width / BOX) * high;
  return (
    <svg class="glyph" width={wide} height={high} viewBox={`0 0 ${of.width} ${BOX}`} aria-hidden="true">
      <Ink of={of} />
    </svg>
  );
}

const Paragraphs = ({ text }: { text: Of<'signs'>['text'] }) => (
  <>
    {text.map((t, i) => (
      <p key={i}>
        <Words text={t} />
      </p>
    ))}
  </>
);

function More({ all, rest, set }: { all: boolean; rest: number; set: (all: boolean) => void }) {
  if (!all && rest <= 0) return null;
  return (
    <button type="button" class="more" onClick={() => set(!all)}>
      {all ? 'Fewer' : `${rest} more`}
    </button>
  );
}

// ---------------------------------------------------------------------------------------------------------------
// From picture to letter
// ---------------------------------------------------------------------------------------------------------------

type Column = Of<'shapes'>['columns'][number];

/** As many columns as there is room for: the first, the last, and every one that begins a script stay. */
export function columnsFor(all: readonly Column[], most: number): number[] {
  const out = all.map((_, i) => i);
  while (out.length > most) {
    let at = -1;
    let least = Infinity;
    for (const must of [true, false]) {
      for (let k = 1; k < out.length - 1; k++) {
        if (must && all[out[k]!]!.script) continue;
        const gap = all[out[k + 1]!]!.year - all[out[k - 1]!]!.year;
        if (gap < least) [at, least] = [k, gap];
      }
      if (at > 0) break;
    }
    if (at < 0) break;
    out.splice(at, 1);
  }
  return out;
}

const SIDE = { left: 78, right: 46, cell: 49 };

/** The plate every handbook of writing has: on the left the thing drawn, on the right the letter, and between them the years. */
export function Shapes({ of }: { of: Of<'shapes'> }) {
  const { ref, width } = useWidth(428);
  const [all, setAll] = useState(false);
  const wide = width >= 640;
  const rows = all || wide || of.rows.length <= of.show + 2 ? of.rows : of.rows.slice(0, of.show);
  const columns = columnsFor(of.columns, Math.max(3, Math.floor((width - SIDE.left - SIDE.right) / SIDE.cell)));
  const n = columns.length;
  const cell = Math.min(108, (width - SIDE.left - SIDE.right) / n);
  const size = Math.min(58, cell * 0.74);
  const step = size + (wide ? 26 : 19);
  const x = (k: number): number => SIDE.left + cell * k;

  // The names of the scripts stand over the columns with which they begin. One that would run across the line of the next
  // script stands a row higher, so that no line goes through a name.
  const names: { k: number; row: number; text: string; script: Ref; from: number }[] = [];
  for (let k = n - 1; k >= 0; k--) {
    const { script } = of.columns[columns[k]!]!;
    if (!script) continue;
    const text = script.text.replace(/^the writing of /, '');
    const long = text.length * 7.4 + 8;
    const from = Math.min(x(k) + 5, width - long);
    names.push({ k, row: names.reduce((r, m) => (x(m.k) < from + long ? Math.max(r, m.row + 1) : r), 0), text, script, from });
  }
  const high = Math.max(...names.map((m) => m.row));
  const roof = 27 + high * 19;
  const top = roof + 24;
  const foot = top + rows.length * step;

  // Which tool the signs of each column were made with, once for as many columns as it was in use.
  const tools: { from: number; to: number; text: string }[] = [];
  columns.forEach((c, k) => {
    const last = tools.at(-1);
    if (last?.text === of.columns[c]!.tool) last.to = k;
    else tools.push({ from: k, to: k, text: of.columns[c]!.tool });
  });
  return (
    <>
      <div ref={ref}>
        <svg class="drawing shapes" width={width} height={foot + 24} viewBox={`0 0 ${width} ${foot + 24}`} role="group" aria-label={of.head}>
          {names.map((m) => (
            <g key={m.k}>
              <line x1={x(m.k)} x2={x(m.k)} y1={8 + (high - m.row) * 19} y2={foot} class={m.k === 0 ? 'hair' : 'border'} />
              <Link to={m.script}>
                <text x={m.from} y={21 + (high - m.row) * 19} class="name">
                  {m.text}
                </text>
              </Link>
            </g>
          ))}
          {columns.map((c, k) => (
            <text key={c} x={x(k) + cell / 2} y={roof + 14} text-anchor="middle">
              {yearText(of.columns[c]!.year)}
            </text>
          ))}
          {rows.map((r, i) => {
            const y = top + i * step;
            return (
              <g key={r.sign.id}>
                <line x1="0" x2={width} y1={y} y2={y} class="hair" />
                {/* Two words take two lines: the column is no broader than one. */}
                {(r.first.length > 11 ? r.first.split(' ') : [r.first]).map((word, j, words) => (
                  <text key={j} x="0" y={y + step / 2 + 5 + (j - (words.length - 1) / 2) * 17} class="thing">
                    {word}
                  </text>
                ))}
                <Link to={r.sign}>
                  <rect x={SIDE.left} y={y} width={width - SIDE.left} height={step} class="touch" />
                  {columns.map((c, k) => {
                    const g = r.glyphs[c];
                    if (!g) return null;
                    const tall = Math.min(size, ((cell * 0.86) / g.width) * BOX);
                    const w = (g.width / BOX) * tall;
                    return (
                      <svg key={c} x={x(k) + (cell - w) / 2} y={y + (step - tall) / 2} width={w} height={tall} viewBox={`0 0 ${g.width} ${BOX}`} class="glyph">
                        <Ink of={g} />
                      </svg>
                    );
                  })}
                  <text x={width} y={y + step / 2 + 6} text-anchor="end" class={r.sign.caps ? 'caps' : 'word'}>
                    {r.sign.text}
                  </text>
                </Link>
              </g>
            );
          })}
          <line x1="0" x2={width} y1={foot} y2={foot} class="hair" />
          {tools.map((t) => (
            <g key={t.from}>
              <line x1={x(t.from) + 5} x2={x(t.to + 1) - 5} y1={foot + 5} y2={foot + 5} class="border" />
              <text x={(x(t.from) + x(t.to + 1)) / 2} y={foot + 19} text-anchor="middle">
                {t.text}
              </text>
            </g>
          ))}
        </svg>
      </div>
      <More all={all} rest={wide ? 0 : of.rows.length - rows.length} set={setAll} />
      <Paragraphs text={of.text} />
    </>
  );
}

function Link({ to, children }: { to: Ref; children: preact.ComponentChildren }) {
  return subject.value === `${to.to} ${to.id}` ? <g>{children}</g> : <a href={hrefOf(to.to as 'sign', to.id)}>{children}</a>;
}

// ---------------------------------------------------------------------------------------------------------------
// All signs
// ---------------------------------------------------------------------------------------------------------------

/** Signs in rows with what they are read as below them. */
export function SignTable({ of }: { of: Of<'signs'> }) {
  const [all, setAll] = useState(false);
  const count = of.groups.reduce((n, g) => n + g.signs.length, 0);
  let left = all || count <= of.show + 12 ? Infinity : of.show;
  return (
    <>
      <Paragraphs text={of.text} />
      {of.groups.map((g) => {
        if (left <= 0) return null;
        const signs = g.signs.slice(0, left);
        left -= signs.length;
        return (
          <div key={g.name} class="group">
            {g.name && <h3>{g.name}</h3>}
            <ul class={`signs${signs.some((s) => s.note) ? ' noted' : ''}`}>
              {signs.map((s) => (
                <li key={s.ref.id}>
                  <Thing of={{ to: 'sign', id: s.ref.id }} class="cell">
                    <span class="stand">
                      <Glyph of={s.glyph} size={38} room={50} />
                    </span>
                    {s.sounds && <span class="word">{s.sounds}</span>}
                    {s.words && <span class="caps">{s.words}</span>}
                    {s.note && <small>{s.note}</small>}
                  </Thing>
                </li>
              ))}
            </ul>
          </div>
        );
      })}
      <More all={all && count > of.show + 12} rest={left === Infinity ? 0 : count - of.show} set={setAll} />
    </>
  );
}

/** What the figures count, and some numbers written out. */
export function Figures({ of }: { of: Of<'figures'> }) {
  return (
    <>
      <Paragraphs text={of.text} />
      <ul class="signs figures">
        {of.units.map((u) => (
          <li key={u.n}>
            <Thing of={{ to: 'sign', id: u.sign.id }} class="cell">
              <span class="stand">
                <Glyph of={u.glyph} size={38} room={50} />
              </span>
              <span>{spaced(u.n)}</span>
            </Thing>
          </li>
        ))}
      </ul>
      <table class="samples">
        <tbody>
          {of.samples.map((s) => (
            <tr key={s.n}>
              <th scope="row">{s.n}</th>
              <td>
                {s.glyphs.map((g, i) => (
                  <Glyph key={i} of={g} size={24} />
                ))}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
}

// ---------------------------------------------------------------------------------------------------------------
// One sign
// ---------------------------------------------------------------------------------------------------------------

/** One sign on its way: first and last drawing large beside each other, then every stage of it with what happened. */
export function Strokes({ of }: { of: Of<'strokes'> }) {
  const { ref, width } = useWidth(428);
  const [first, last] = [of.rows[0]!, of.rows.at(-1)!];
  const wide = width >= 640;
  const big = wide ? 190 : 128;
  const size = wide ? 92 : 62;
  return (
    <div ref={ref} class={`strokes${wide ? ' wide' : ''}`}>
      <div class="ends" aria-hidden="true">
        <figure>
          <Glyph of={first.glyph} size={big} room={width * 0.38} />
          <figcaption>{yearText(first.year)}</figcaption>
        </figure>
        {of.rows.length > 1 && (
          <>
            <span class="way" />
            <figure>
              <Glyph of={last.glyph} size={big} room={width * 0.38} />
              <figcaption>{yearText(last.year)}</figcaption>
            </figure>
          </>
        )}
      </div>
      <ol>
        {of.rows.map((r, i) => (
          <li key={i} class={r.border ? 'border' : undefined}>
            <span class="left">{yearText(r.year)}</span>
            <span class="stand">
              <Glyph of={r.glyph} size={size} room={size * 1.3} />
            </span>
            <span class="told">
              {r.border && (
                <small>
                  <Thing of={r.border} />
                </small>
              )}
              <span>
                <Words text={r.text} />
              </span>
              {r.tool && <small class="tool">{r.tool}</small>}
            </span>
          </li>
        ))}
      </ol>
      <Paragraphs text={of.text} />
    </div>
  );
}
