/** Letters, as a plain working page: what goes into print, and what has come. It will be replaced. */
import { useEffect, useRef, useState } from 'preact/hooks';
import type { LayerId, Publication } from '../../../game/types.ts';
import type { PlaceProps } from '../index.tsx';
import { act, busy, desk, lookAtDesk, wish } from '../play.ts';
import { count, nameOf, Sentence, taken, upper } from '../words.tsx';
import { strataOf } from '../mound/strata.ts';
import '../pages.css';

const FROM = { institute: 'From the Institute', rival: 'From a colleague', teacher: 'From a teacher', family: 'From the family', reader: 'From a reader' };
/** As one says it in print, and as a chance. */
const SURE: [number, string][] = [[0.95, 'beyond doubt'], [0.8, 'very likely'], [0.6, 'probably'], [0.4, 'perhaps'], [0.2, 'as a guess']];

export function Letters({ v }: PlaceProps) {
  const [why, setWhy] = useState('');
  const working = useRef(false);
  useEffect(() => void lookAtDesk().catch(() => undefined), [v]);
  // Somebody else works on what was printed. It takes them a while, and their letter comes when it comes.
  useEffect(() => {
    const [errand] = v.errands;
    if (!errand || working.current) return;
    working.current = true;
    void wish('errand', { errand })
      .then((found) => act({ t: 'post', found }))
      .finally(() => (working.current = false));
  }, [v.errands.length]);
  const print = (what: Publication): void => void act({ t: 'publish', what }).then((o) => setWhy(o.ok ? '' : o.why));
  return (
    <main class="page plain">
      <h1>Letters</h1>
      {v.may.publish === true && <Print v={v} print={print} why={why} />}
      {v.published.length > 0 && (
        <section>
          <h2>In print</h2>
          <ul>
            {v.published.map((p, i) => (
              <li key={i}>
                <Sentence of={p.text} quiet />, {p.what.sure >= 0.9 ? 'beyond doubt' : (SURE.find(([x]) => p.what.sure >= x - 0.1)?.[1] ?? 'as a guess')}. <span class="quiet">Year {p.year}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
      {[...v.letters].reverse().map((l) => (
        <section key={l.id} class="post">
          <h2>
            {FROM[l.from]} <small>year {l.year}</small>
          </h2>
          {l.text.map((t, i) => (
            <p key={i}>
              <Sentence of={t} />
            </p>
          ))}
          {l.reading && <p class="quiet">{l.reading.map((r) => `${r.sign} ${taken(r.form)}`).join(', ')}</p>}
        </section>
      ))}
      {v.letters.length === 0 && <p class="quiet">Nothing has come yet.</p>}
    </main>
  );
}

function Print({ v, print, why }: { v: PlaceProps['v']; print: (what: Publication) => void; why: string }) {
  const d = desk.value;
  const [sure, setSure] = useState(0.6);
  const [script, setScript] = useState(0);
  const [source, setSource] = useState(0);
  const [how, setHow] = useState<'mother' | 'related' | 'none'>('related');
  const [mound, setMound] = useState<number | undefined>();
  const [question, setQuestion] = useState(0);
  const [option, setOption] = useState(0);
  const wait = busy.value;
  const s = d?.scripts.find((x) => x.script === script) ?? d?.scripts[0];
  // The text that is read best goes with the signs.
  const known = new Set(d?.values.map((x) => x.type));
  const best = s && [...s.texts].sort((a, b) => share(b) - share(a))[0];
  function share(t: NonNullable<typeof s>['texts'][number]): number {
    const all = t.words.flatMap((w) => w.types);
    return (all.filter((x) => known.has(x)).length / Math.max(1, all.length)) * Math.min(1, all.length / 8);
  }
  const dug = v.mounds.filter((m) => m.pits.length > 0);
  const m = v.mounds.find((x) => x.id === mound) ?? dug[0];
  const layers: LayerId[] = m ? strataOf(v, m).reverse() : [];
  const q = v.questions[question];
  return (
    <section class="asking">
      <h2>What goes into print this spring</h2>
      <p>
        How sure:{' '}
        <select value={String(sure)} onChange={(e) => setSure(Number(e.currentTarget.value))} aria-label="How sure">
          {SURE.map(([x, name]) => (
            <option key={x} value={String(x)}>
              {name}
            </option>
          ))}
        </select>
      </p>
      {s && best && (
        <p>
          The signs of script <ScriptChoice d={d!} at={s.script} set={setScript} /> with their sounds, and piece {best.piece + 1} read by them.{' '}
          <button type="button" class="link" disabled={wait} onClick={() => print({ t: 'signs', script: s.script, piece: best.piece, block: best.block, sure })}>Print it</button>
        </p>
      )}
      {s && (
        <p>
          The language of script <ScriptChoice d={d!} at={s.script} set={setScript} />{' '}
          <select value={how} onChange={(e) => setHow(e.currentTarget.value as typeof how)} aria-label="How they belong together">
            <option value="mother">is the mother of</option>
            <option value="related">is related to</option>
            <option value="none">has nothing to do with</option>
          </select>{' '}
          the language of{' '}
          <select value={String(source)} onChange={(e) => setSource(Number(e.currentTarget.value))} aria-label="Source">
            {v.sources.map((x) => (
              <option key={x.id} value={String(x.id)}>
                {x.kind === 'speaker' ? v.speaker.who.called : x.title}
              </option>
            ))}
          </select>
          . <button type="button" class="link" disabled={wait} onClick={() => print({ t: 'kinship', script: s.script, source, how, sure })}>Print it</button>
        </p>
      )}
      {m && layers.length >= 3 && (
        <p>
          The {count(layers.length, 'layer')} of{' '}
          <select value={String(m.id)} onChange={(e) => setMound(Number(e.currentTarget.value))} aria-label="Mound">
            {dug.map((x) => (
              <option key={x.id} value={String(x.id)}>
                {nameOf(x)}
              </option>
            ))}
          </select>{' '}
          in their order. <button type="button" class="link" disabled={wait} onClick={() => print({ t: 'order', layers, sure })}>Print it</button>
        </p>
      )}
      {q && (
        <p>
          An answer to question{' '}
          <select value={String(question)} onChange={(e) => (setQuestion(Number(e.currentTarget.value)), setOption(0))} aria-label="Question">
            {v.questions.map((x, i) => (
              <option key={x.no} value={String(i)}>
                {i + 1}
              </option>
            ))}
          </select>
          : <Sentence of={q.text} quiet />{' '}
          <select value={String(option)} onChange={(e) => setOption(Number(e.currentTarget.value))} aria-label="Answer">
            {q.options.map((o, i) => (
              <option key={i} value={String(i)}>
                {plainly(o)}
              </option>
            ))}
          </select>{' '}
          <button type="button" class="link" disabled={wait} onClick={() => print({ t: 'answer', question, option, sure })}>Print it</button>
        </p>
      )}
      {why && <p class="refused">{why}</p>}
    </section>
  );
}

function ScriptChoice({ d, at, set }: { d: NonNullable<typeof desk.value>; at: number; set: (n: number) => void }) {
  return (
    <select value={String(at)} onChange={(e) => set(Number(e.currentTarget.value))} aria-label="Script">
      {d.scripts.map((s) => (
        <option key={s.script} value={String(s.script)}>
          {s.name}
        </option>
      ))}
    </select>
  );
}

/** A sentence where only plain text can stand, as in a list to choose from. */
export const plainly = (of: { text: string; said?: string[] }): string => upper(of.text.replace(/\{(\d+)\}/g, (_, i: string) => taken(of.said?.[Number(i)] ?? '')));
