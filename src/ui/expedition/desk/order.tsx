/** What came before what: the layers with the scripts in them, the row of the pottery, and what one has noted. */
import { useMemo, useState } from 'preact/hooks';
import type { Fact } from '../../../desk/types.ts';
import { weighOrder } from '../../../desk/weigh.ts';
import { seriate } from '../../../game/seriation.ts';
import type { DeskView, LayerView, View } from '../../../game/types.ts';
import { desk, view } from '../play.ts';
import { nameOf, numeral } from '../words.tsx';
import { inSentence, Scale } from './scale.tsx';
import { NARROW, open, openScript, script, width, write } from './state.ts';

interface Bed {
  l: LayerView;
  /** Pieces with writing, by the number of their script; -1 for those that belong to none. */
  pieces: Map<number, number[]>;
}

/** Per mound its layers from the top down, with the written pieces in them. */
function beds(d: DeskView, v: View): { mound: number; layers: Bed[] }[] {
  const scriptOf = new Map<number, number>();
  for (const s of d.scripts) for (const t of s.texts) if (!scriptOf.has(t.piece)) scriptOf.set(t.piece, s.script);
  const of = new Map<number, Bed>(v.layers.map((l) => [l.id, { l, pieces: new Map() }]));
  for (const p of v.pieces) {
    if (p.context === undefined || !scriptOf.has(p.id)) continue;
    const bed = of.get(v.contexts[p.context]!.layer);
    const s = scriptOf.get(p.id)!;
    if (bed) (bed.pieces.get(s) ?? bed.pieces.set(s, []).get(s)!).push(p.id);
  }
  const mounds = [...new Set(v.layers.map((l) => l.mound))].sort((a, b) => a - b);
  return mounds.map((mound) => ({ mound, layers: fromTop(v, mound).map((id) => of.get(id)!).filter(Boolean) })).filter((m) => m.layers.some((b) => b.pieces.size > 0));
}

/** The layers of a mound as they lie, the topmost first: by the mean depth of what was met of them. */
function fromTop(v: View, mound: number): number[] {
  const deep = (l: LayerView): number => l.contexts.reduce((a, c) => a + v.contexts[c]!.top, 0) / Math.max(1, l.contexts.length);
  return v.layers.filter((l) => l.mound === mound).sort((a, b) => deep(a) - deep(b)).map((l) => l.id);
}

/** Columns that can be told apart. */
const MOST = 6;

export function OrderSheet() {
  const d = desk.value;
  const v = view.value;
  const list = useMemo(() => (d && v ? beds(d, v) : []), [d?.scripts, v?.layers, v?.pieces]);
  if (!d || !v) return null;
  const inGround = (script: number): number => list.reduce((n, m) => n + m.layers.reduce((k, b) => k + (b.pieces.get(script)?.length ?? 0), 0), 0);
  const scripts = d.scripts.filter((s) => inGround(s.script) > 0);
  // Scripts of a piece or two would make the table so broad that nothing can be seen in it: they share one column.
  const few = scripts.length > MOST ? scripts.filter((s) => inGround(s.script) <= 2) : [];
  const columns = [...scripts.filter((s) => !few.includes(s)).map((s) => ({ name: s.name, scripts: [s.script] })), ...(few.length > 0 ? [{ name: 'others', scripts: few.map((s) => s.script) }] : [])];
  return (
    <article class="order-sheet">
      <header>
        <h1>What came before what</h1>
        <p class="quiet">What lies deeper is older, if nobody dug it up again.</p>
      </header>
      <section>
        <h2>Scripts in the layers</h2>
        <div class="beds" role="table" style={{ '--scripts': columns.length }}>
          <div role="row" class="top">
            <span role="columnheader" />
            <span role="columnheader" />
            {columns.map((c) => (
              <span key={c.name} role="columnheader">
                {c.scripts.length > 1 ? (
                  c.name
                ) : (
                  <button type="button" aria-current={c.scripts[0] === script.value?.script ? 'true' : undefined} onClick={() => openScript(c.scripts[0]!)}>
                    {c.name}
                  </button>
                )}
              </span>
            ))}
          </div>
          {list.map((m) =>
            m.layers
              .filter((b, i, all) => b.pieces.size > 0 || all[i - 1]?.pieces.size || all[i + 1]?.pieces.size)
              .map((b, i) => (
                <div key={b.l.id} role="row" class={i === 0 ? 'first' : undefined}>
                  <span role="cell">{i === 0 ? nameOf(v.mounds[m.mound]!) : ''}</span>
                  <span role="cell" class="lettering">
                    {numeral(b.l)}
                    {b.l.name ? ` ${b.l.name}` : ''}
                  </span>
                  {columns.map((c) => {
                    const ps = c.scripts.flatMap((s) => b.pieces.get(s) ?? []);
                    return (
                      <span key={c.name} role="cell">
                        {ps.length > 0 && (
                          <button type="button" title={`${ps.length} ${ps.length === 1 ? 'piece' : 'pieces'} in ${c.scripts.length > 1 ? 'other scripts' : `script ${c.name}`}`} onClick={() => open({ piece: ps[0]! })}>
                            <span class="blot" style={{ width: `${Math.round(5 + Math.sqrt(ps.length) * 5)}px`, height: `${Math.round(5 + Math.sqrt(ps.length) * 5)}px` }} />
                            {ps.length}
                          </button>
                        )}
                      </span>
                    );
                  })}
                </div>
              )),
          )}
        </div>
      </section>
      <Pottery d={d} v={v} />
      <Facts d={d} />
    </article>
  );
}

/** Kinds of pottery come, grow common and go. Layers that share their kinds are of one time: Petrie's strips of card. */
function Pottery({ d, v }: { d: DeskView; v: View }) {
  const row = useMemo(() => {
    const mounds = [...new Set(v.layers.map((l) => l.mound))];
    return seriate(v.layers, mounds.map((m) => fromTop(v, m)));
  }, [v.layers]);
  const written = useMemo(() => {
    const out = new Map<number, Set<string>>();
    for (const s of d.scripts)
      for (const t of s.texts) {
        const c = v.pieces[t.piece]!.context;
        const l = c === undefined ? undefined : v.contexts[c]!.layer;
        if (l !== undefined) (out.get(l) ?? out.set(l, new Set()).get(l)!).add(s.name);
      }
    return out;
  }, [d.scripts, v.pieces]);
  const [all, setAll] = useState(false);
  if (row.rows.length < 3) return null;
  const rows = [...row.rows].reverse().filter((r) => all || written.has(r.layer));
  // The commonest kinds; the rest would only make the strips narrow.
  const common = new Map<number, number>();
  for (const r of row.rows) for (const s of r.shares) common.set(s.ware, Math.max(common.get(s.ware) ?? 0, s.share));
  const wares = [...row.wares].reverse().filter((w) => (common.get(w.ware) ?? 0) > 0.12).slice(0, 14);
  // On a phone the strips get narrower: made smaller as a whole, nobody could read the names.
  const wide = width.value <= NARROW ? Math.max(9, Math.min(34, (width.value - 32 - 118 - 40) / wares.length)) : 34;
  const high = 15;
  const left = 118;
  const after = width.value <= NARROW ? 40 : 60;
  return (
    <section>
      <h2>The row of the pottery</h2>
      <p class="quiet">
        Layers by what their sherds have in common, the youngest above. {row.of > 0 ? `In ${row.agrees} of ${row.of} pairs it goes the way they lie in the ground.` : ''} The letters are the scripts found there.
      </p>
      <svg class="strips" viewBox={`0 0 ${left + wares.length * wide + after} ${rows.length * high + 8}`} style={{ maxWidth: `${left + wares.length * wide + after}px` }} role="img" aria-label="Layers in the order of their pottery">
        {rows.map((r, i) => (
          <g key={r.layer} transform={`translate(0 ${i * high + 4})`}>
            <text x="0" y={high - 4}>
              {nameOf(v.mounds[Number(r.label.split('/')[0]) - 1] ?? v.mounds[0]!)} {r.label.split('/')[1]}
            </text>
            {wares.map((w, k) => {
              const share = r.shares.find((s) => s.ware === w.ware)?.share ?? 0;
              return share > 0.004 && <rect key={w.ware} x={left + k * wide + wide / 2 - (share * wide * 1.15) / 2} width={share * wide * 1.15} y="1" height={high - 2}><title>{v.wares[w.ware]?.title}, {Math.round(share * 100)} of a hundred</title></rect>;
            })}
            <text x={left + wares.length * wide + 10} y={high - 4} class="writing">
              {[...(written.get(r.layer) ?? [])].join(' ')}
            </text>
          </g>
        ))}
      </svg>
      <p>
        <button type="button" class="link" onClick={() => setAll(!all)}>
          {all ? 'Only layers with writing' : `All ${row.rows.length} layers`}
        </button>
      </p>
    </section>
  );
}

const text = (f: Fact): string => (f.t === 'before' ? `${f.a} before ${f.b}` : f.t === 'year' ? `${f.what}: ${f.year < 0 ? `${-f.year} years ago` : `year ${f.year}`}` : f.text);

function Facts({ d }: { d: DeskView }) {
  const [a, setA] = useState('');
  const [b, setB] = useState('');
  const [why, setWhy] = useState('');
  const [note, setNote] = useState('');
  const w = useMemo(() => weighOrder(d.facts), [d.facts]);
  const field = (value: string, set: (x: string) => void, hint: string, wide = false) => (
    <input type="text" class={wide ? 'wide' : undefined} value={value} placeholder={hint} aria-label={hint} onInput={(e) => set(e.currentTarget.value)} />
  );
  return (
    <section class="facts">
      <h2>Noted</h2>
      {d.facts.length > 0 ? (
        <ul class="lines-of">
          {d.facts.map((f, i) => (
            <li key={i}>
              <span>
                {text(f)}
                {f.t !== 'note' && f.why && <span class="quiet">, {f.why}</span>}
              </span>
              <button type="button" class="link quiet" onClick={() => void write('striking out a note', [{ t: 'unfact', index: i }])}>
                Strike it out
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p class="quiet">Nothing yet. What is noted here goes into the chronicle at the end.</p>
      )}
      {w.of >= 3 && (
        <div class="weighed">
          <p>{inSentence(w)}</p>
          <Scale w={w} />
        </div>
      )}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (a.trim() && b.trim()) {
            void write('a note', [{ t: 'fact', fact: { t: 'before', a: a.trim(), b: b.trim(), why: why.trim() } }]);
            setA('');
            setB('');
            setWhy('');
          }
        }}
      >
        {field(a, setA, 'A king, a town')} came before {field(b, setB, 'another')}, because {field(why, setWhy, 'the reason', true)}
        <button type="submit" class="step" disabled={!a.trim() || !b.trim()}>
          Note it
        </button>
      </form>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (note.trim()) void write('a note', [{ t: 'fact', fact: { t: 'note', text: note.trim() } }]);
          setNote('');
        }}
      >
        {field(note, setNote, 'Anything else', true)}
        <button type="submit" class="step" disabled={!note.trim()}>
          Note it
        </button>
      </form>
    </section>
  );
}
