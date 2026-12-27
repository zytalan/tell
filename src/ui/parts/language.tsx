/** The drawings and tables of a language: its family, its sounds, its laws, its sentences taken apart. */
import { useState } from 'preact/hooks';
import type { Line, Part, Ref, Rich, Sentence, Step } from '../../worker/queries/rich.ts';
import { ask } from '../client.ts';
import { yearText } from '../numbers.ts';
import { ticks, useWidth } from './drawings.tsx';
import { Hear, say, saying } from './hear.tsx';
import { hrefOf, subject, Thing, Word, Words } from './thing.tsx';

type Of<T extends Part['t']> = Extract<Part, { t: T }>;

const Paragraphs = ({ text }: { text: readonly Rich[] }) => (
  <>
    {text.map((t, i) => (
      <p key={i}>
        <Words text={t} />
      </p>
    ))}
  </>
);

// ---------------------------------------------------------------------------------------------------------------
// The family
// ---------------------------------------------------------------------------------------------------------------

const ROW = 25;
const WEIGHT: Record<Line['role'], number> = { own: 2.4, line: 1.4, kin: 0.9 };

/** One line for each language, as long as it was spoken; it hangs from the line it branched off. Names stand on their lines. */
export function Family({ of, year }: { of: Of<'lines'>; year: number }) {
  const { ref, width } = useWidth(428);
  const x = (y: number): number => ((y - of.from) / Math.max(1, of.to - of.from)) * width;
  const y = (row: number): number => 20 + row * ROW;
  const foot = y(of.rows.length - 1) + 12;
  const inside = year >= of.from && year <= of.to;
  return (
    <>
      <div ref={ref}>
        <svg class="drawing family" width={width} height={foot + 20} viewBox={`0 0 ${width} ${foot + 20}`} role="group" aria-label={of.head}>
          {ticks(of.from, of.to, width).map((t) => (
            <g key={t}>
              <line x1={x(t)} x2={x(t)} y1={foot} y2={foot + 4} stroke="var(--ink-2)" stroke-width="0.8" />
              <text x={x(t)} y={foot + 16} text-anchor={x(t) < 14 ? 'start' : x(t) > width - 14 ? 'end' : 'middle'}>
                {yearText(t)}
              </text>
            </g>
          ))}
          <line x1="0" x2={width} y1={foot} y2={foot} stroke="var(--ink-2)" stroke-width="0.8" />
          {inside && <line x1={x(year)} x2={x(year)} y1="4" y2={foot} stroke="var(--accent)" stroke-width="1" />}
          {of.rows.map((r, i) => {
            const ink = r.role === 'kin' ? 'var(--ink-2)' : 'var(--ink)';
            return (
              <g key={r.ref.id}>
                {r.up >= 0 && <line x1={x(r.from)} x2={x(r.from)} y1={y(r.up)} y2={y(i) + WEIGHT[r.role] / 2} stroke={ink} stroke-width={Math.min(1.4, WEIGHT[r.role])} />}
                <line x1={x(r.from)} x2={x(r.to)} y1={y(i)} y2={y(i)} stroke={ink} stroke-width={WEIGHT[r.role]} />
                {/* Where nobody spoke it any more the line is stopped by a stroke. */}
                {r.end !== 'spoken' && <line x1={x(r.to)} x2={x(r.to)} y1={y(i) - 3.5} y2={y(i) + 3.5} stroke={ink} stroke-width="1" />}
              </g>
            );
          })}
          {of.rows.map((r, i) => {
            const long = r.ref.text.length * 6.6;
            const left = Math.max(1, Math.min(x(r.from) + 5, width - long));
            const name = (
              <text x={left} y={y(i) - 5} class={r.role === 'own' ? 'own' : undefined}>
                {r.ref.text}
              </text>
            );
            return `${r.ref.to} ${r.ref.id}` === subject.value ? <g key={r.ref.id}>{name}</g> : <a key={r.ref.id} href={hrefOf(r.ref.to as 'language', r.ref.id)}>{name}</a>;
          })}
        </svg>
      </div>
      <Paragraphs text={of.text} />
    </>
  );
}

// ---------------------------------------------------------------------------------------------------------------
// Sounds
// ---------------------------------------------------------------------------------------------------------------

const Letter = ({ ipa, form }: { ipa: string; form: string }) => (
  <button type="button" class={`letter ipa${saying.value?.key === form ? ' on' : ''}`} aria-label={`Hear ${ipa}`} onClick={() => void say([form])}>
    {ipa}
  </button>
);

const MOUTH = { wide: 176, high: 104, lean: 62, left: 44, top: 14 };

/** Consonants by where and how they are made; vowels where the tongue stands, in the outline phoneticians draw. */
export function SoundChart({ of }: { of: Of<'sounds'> }) {
  const { wide, high, lean, left, top } = MOUTH;
  const at = (height: number, back: number): { x: number; y: number } => {
    const edge = left + (1 - height / 6) * lean;
    return { x: edge + (left + wide - edge) * (back / 2), y: top + (1 - height / 6) * high };
  };
  const spots = new Map<string, typeof of.vowels>();
  for (const v of of.vowels) {
    const key = `${v.height} ${v.back}`;
    spots.set(key, [...(spots.get(key) ?? []), v]);
  }
  const [a, b, c, d] = [at(6, 0), at(6, 2), at(0, 2), at(0, 0)];
  // Languages without any sound of a place need no column for it.
  const used = of.places.map((_, k) => of.rows.some((r) => r.cells[k]!.length > 0));
  return (
    <>
      <table class="consonants">
        <thead>
          <tr>
            <th />
            {of.places.map((p, k) => used[k] && <th key={p} scope="col">{p}</th>)}
          </tr>
        </thead>
        <tbody>
          {of.rows.map((r) => (
            <tr key={r.name}>
              <th scope="row">{r.name}</th>
              {r.cells.map((cell, k) => used[k] && <td key={k}>{cell.map((s) => <Letter key={s.ipa} ipa={s.ipa} form={s.say} />)}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
      <div class="vowels">
        <div class="mouth" style={{ width: `${left + wide + 46}px`, height: `${high + 2 * top}px` }}>
          <svg width={left + wide + 46} height={high + 2 * top} aria-hidden="true">
            <path d={`M${a.x} ${a.y}L${b.x} ${b.y}L${c.x} ${c.y}L${d.x} ${d.y}Z`} fill="none" stroke="var(--hair)" stroke-width="0.8" />
            {[...spots.values()].map(([v]) => {
              const p = at(v!.height, v!.back);
              return <circle key={`${v!.height} ${v!.back}`} cx={p.x} cy={p.y} r="2.4" fill="var(--ink)" stroke="var(--sheet)" stroke-width="2" />;
            })}
          </svg>
          {[...spots.values()].map((vs) => {
            const p = at(vs[0]!.height, vs[0]!.back);
            return [false, true].map((round) => {
              const here = vs.filter((v) => v.round === round);
              return (
                here.length > 0 && (
                  <span key={`${p.x} ${p.y} ${round}`} class={round ? 'spot round' : 'spot'} style={{ left: `${p.x}px`, top: `${p.y}px` }}>
                    {here.map((v) => <Letter key={v.ipa} ipa={v.ipa} form={v.say} />)}
                  </span>
                )
              );
            });
          })}
        </div>
        <div>
          <Paragraphs text={of.text} />
        </div>
      </div>
    </>
  );
}

// ---------------------------------------------------------------------------------------------------------------
// Sound laws
// ---------------------------------------------------------------------------------------------------------------

/** A word after a change: what is new in it is set in the colour of the world, as scribes wrote what mattered in red. */
export const Changed = ({ steps }: { steps: readonly Step[] }) => (
  <span class="ipa">
    {steps.map((s, i) => (
      <span key={i}>
        {s.stress && <span class={s.stress === 'moved' ? 'fresh' : undefined}>ˈ</span>}
        <span class={s.fresh ? 'fresh' : undefined}>{s.ipa}</span>
      </span>
    ))}
  </span>
);

const FIRST = 9;

export function Laws({ of }: { of: Of<'laws'> }) {
  const [early, setEarly] = useState(false);
  const [all, setAll] = useState(false);
  const own = of.groups.at(-1)!;
  const before = of.groups.slice(0, -1);
  const n = before.reduce((s, g) => s + g.rows.length, 0);
  const shown = all || own.rows.length <= FIRST + 3 ? own.rows : own.rows.slice(0, FIRST);
  return (
    <>
      {n > 0 && (
        <button type="button" class="more first" onClick={() => setEarly(!early)}>
          {early ? 'Without its forebears' : `${n} changes before ${yearText(own.from)}, in its forebears`}
        </button>
      )}
      {early &&
        before.map((g) => (
          <div key={g.as.id} class="group">
            <h3>
              <Thing of={g.as} />, {yearText(g.from)} to {yearText(g.to)}
            </h3>
            <LawRows rows={g.rows} />
          </div>
        ))}
      {early && (
        <h3>
          {own.as.text}, {yearText(own.from)} to {yearText(own.to)}
        </h3>
      )}
      <LawRows rows={shown} />
      {shown.length < own.rows.length || all ? (
        <button type="button" class="more" onClick={() => setAll(!all)}>
          {all ? 'Fewer' : `${own.rows.length - shown.length} more`}
        </button>
      ) : null}
    </>
  );
}

const LawRows = ({ rows }: { rows: Of<'laws'>['groups'][number]['rows'] }) => (
  <ol class="rows laws">
    {rows.map((r, i) => (
      <li key={i}>
        {r.law === undefined ? (
          <span class="left">{yearText(r.year)}</span>
        ) : (
          <a class="left" href={hrefOf('law', r.law, Math.max(0, r.year))} title={r.name}>
            {yearText(r.year)}
          </a>
        )}
        <span>
          {r.gloss}
          {r.from && (
            <>
              {' '}
              <span class="quiet">
                Taken over from <Thing of={r.from} />.
              </span>
            </>
          )}
          {r.example && (
            <span class="example">
              <Changed steps={r.example.before} /> became{' '}
              <Thing of={r.example.ref} class="plain">
                <Changed steps={r.example.after} />
              </Thing>{' '}
              “{r.example.ref.means}”
              {r.law !== undefined && r.others && (
                <>
                  , and <a href={hrefOf('law', r.law, Math.max(0, r.year))}>other words</a>
                </>
              )}
            </span>
          )}
        </span>
      </li>
    ))}
  </ol>
);

// ---------------------------------------------------------------------------------------------------------------
// Side by side
// ---------------------------------------------------------------------------------------------------------------

export function Compare({ of }: { of: Of<'compare'> }) {
  const now = saying.value;
  return (
    <>
      <div class="wide">
        <table class="compare">
          <thead>
            <tr>
              <th />
              {of.columns.map((c, k) => {
                const words = of.rows.flatMap((r) => r.cells[k]?.refs.map((x) => x.say!) ?? []);
                return (
                  <th key={k} scope="col">
                    <Thing of={c.ref} />
                    <small>
                      {c.note} <Hear say={words} what={`one to ten in ${c.ref.text}`} mode="word" id={`count ${k}`} />
                    </small>
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {of.rows.map((r, i) => (
              <tr key={i}>
                <th scope="row">{r.left}</th>
                {r.cells.map((cell, k) => {
                  // Which of the words said so far is this one.
                  const begin = of.rows.slice(0, i).reduce((n, x) => n + (x.cells[k]?.refs.length ?? 0), 0);
                  return (
                    <td key={k} class={cell && !cell.kin ? 'far' : undefined}>
                      {cell
                        ? cell.refs.map((x, j) => (
                            <span key={j} class={now?.key === `count ${k}` && now.word === begin + j ? 'on' : undefined}>
                              {j > 0 && ' '}
                              <Thing of={x} />
                            </span>
                          ))
                        : '–'}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <Paragraphs text={of.text} />
    </>
  );
}

// ---------------------------------------------------------------------------------------------------------------
// Sentences and words taken apart
// ---------------------------------------------------------------------------------------------------------------

export function Interlinear({ of }: { of: Sentence }) {
  const key = of.words.map((w) => w.say).join(' ');
  const now = saying.value;
  const plain = of.english.map((b) => (typeof b === 'string' ? b : '')).join('');
  return (
    <div class="sentence">
      <p class="words">
        {of.words.map((w, i) => (
          <span key={i} class={`stack${now?.key === key && now.word === i ? ' on' : ''}`}>
            {w.parts.map((p, k) => (
              <span key={k} class="part">
                <i class="word">
                  {k > 0 && '-'}
                  {p.form}
                </i>
                <small>
                  {k > 0 && '-'}
                  {p.gloss}
                </small>
              </span>
            ))}
            {i === of.words.length - 1 && <Hear say={of.words.map((x) => x.say)} what={plain} mode={i > 0 ? 'sentence' : 'word'} />}
          </span>
        ))}
      </p>
      <p class="english">
        <Words text={of.english} />
      </p>
    </div>
  );
}

export function Sentences({ of }: { of: Of<'gloss'> }) {
  const [rules, setRules] = useState(false);
  return (
    <>
      {of.sentences.map((s, i) => (
        <Interlinear key={i} of={s} />
      ))}
      <p>
        {(rules ? of.text : of.text.slice(0, 3)).map((t, i) => (
          <span key={i}>
            <Words text={t} />{' '}
          </span>
        ))}
        {of.text.length > 3 && (
          <button type="button" class="more" onClick={() => setRules(!rules)}>
            {rules ? 'Less' : 'More'}
          </button>
        )}
      </p>
    </>
  );
}

export function Endings({ of }: { of: Of<'endings'> }) {
  const [all, setAll] = useState(false);
  return (
    <>
      {of.apart && <Interlinear of={of.apart} />}
      {(all ? of.tables : of.tables.slice(0, 2)).map((t, i) => {
        const named = t.rows.some((r) => r.label !== '');
        return (
        <div key={i} class="wide">
          <table class="paradigm">
            <caption>
              <Words text={t.caption} />
            </caption>
            <thead>
              <tr>
                {named && <th />}
                {t.columns.map((c) => <th key={c} scope="col">{c}</th>)}
              </tr>
            </thead>
            <tbody>
              {t.rows.map((r, k) => (
                <tr key={k}>
                  {named && <th scope="row">{r.label}</th>}
                  {r.cells.map((c, j) => (
                    <td key={j}>
                      <i class="word">{c}</i>
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        );
      })}
      {of.origins.length > 0 && (
        <>
          <h3>Where the endings come from</h3>
          <ol class="rows endings">
            {(all ? of.origins : of.origins.slice(0, 5)).map((o, i) => (
              <li key={i}>
                <i class="left word">{o.left}</i>
                <span>
                  <Words text={o.text} />
                </span>
              </li>
            ))}
          </ol>
        </>
      )}
      {all && <Paragraphs text={of.text} />}
      <button type="button" class="more" onClick={() => setAll(!all)}>
        {all ? 'Less about its words' : 'More about its words'}
      </button>
    </>
  );
}

// ---------------------------------------------------------------------------------------------------------------
// Words
// ---------------------------------------------------------------------------------------------------------------

const Entries = ({ words }: { words: readonly Ref[] }) => (
  <ul class="entries">
    {words.map((w) => (
      <li key={`${w.id} ${w.means}`}>
        <Word of={w} /> <span class="means">{w.means}</span>
      </li>
    ))}
  </ul>
);

/** A few words that every language has, and the whole dictionary for whoever wants to read in it. */
export function Glossary({ of }: { of: Of<'glossary'> }) {
  const [all, setAll] = useState<{ field: string; words: Ref[] }[]>();
  const [wanted, setWanted] = useState(false);
  const { lect, year, count } = of.all;
  const open = (): void => {
    setWanted(!wanted);
    if (!all) void ask('dictionary', { lect, year }).then(setAll);
  };
  return (
    <>
      {wanted && all ? (
        all.map((f) => (
          <div key={f.field} class="group">
            <h3>{f.field.charAt(0).toUpperCase() + f.field.slice(1)}</h3>
            <Entries words={f.words} />
          </div>
        ))
      ) : (
        <Entries words={of.words} />
      )}
      <button type="button" class="more" onClick={open}>
        {wanted ? 'Only these few' : `All ${count} words`}
      </button>
    </>
  );
}
