/**
 * What goes into print, as a sentence that is completed, like the question of an evening. First what it is about; then it stands
 * there whole, with what else could be said in its place under it; last how sure one is, and that is part of the sentence.
 */
import { useEffect, useState } from 'preact/hooks';
import type { DeskView, Publication, SourceView, View } from '../../../game/types.ts';
import { lessons, readable } from '../house/asking.ts';
import { Beginning } from '../house/aloud.tsx';
import { TextsWith } from '../house/choosing.tsx';
import { Running } from '../house/running.tsx';
import { strataOf } from '../mound/strata.ts';
import { Photograph } from '../photograph.tsx';
import { act, busy, late } from '../play.ts';
import { count, inWords, nameOf, numeralOf, Sentence, upper } from '../words.tsx';
import { HOW, SURE } from './letters.ts';

const FEWEST = 3;

export function Print({ v, d }: { v: View; d: DeskView | undefined }) {
  const [draft, setDraft] = useState<Publication | undefined>();
  const [sure, setSure] = useState<number | undefined>();
  const [why, setWhy] = useState('');
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!draft) return undefined;
    const key = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') setDraft(undefined);
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [draft === undefined]);
  const take = (p: Publication): void => {
    setWhy('');
    setSure(undefined);
    setOpen(false);
    setDraft(p);
  };
  const again = v.published.some((p) => p.year === v.year);
  const signs = d ? lessons(d, []) : [];
  const texts = d ? readable(d) : [];
  const dug = v.mounds.flatMap((m) => {
    if (m.pits.length === 0) return [];
    const layers = strataOf(v, m).reverse();
    return layers.length < FEWEST ? [] : [{ m, layers }];
  });

  if (!draft || !d)
    return (
      <div class="choosing printing">
        <div class="begun" role="group" aria-label="This spring you print">
          <p class="lead">{again ? 'You also print' : 'This spring you print'}</p>
          <ul>
            {signs.map((s) => {
              const proof = texts.find((t) => t.script === s.name);
              return (
                proof && (
                  <li key={s.script}>
                    <button type="button" class="end" onClick={() => take({ t: 'signs', script: s.script, piece: proof.text.piece, block: proof.text.block, sure: 0 })}>
                      how the signs of script {s.name} sound
                    </button>
                  </li>
                )
              );
            })}
            {d && d.scripts.length > 0 && v.sources.length > 0 && (
              <li>
                <button type="button" class="end" onClick={() => take({ t: 'kinship', script: d.scripts[0]!.script, source: v.sources[0]!.id, how: 'related', sure: 0 })}>
                  which languages belong together
                </button>
              </li>
            )}
            {dug.length > 0 && (
              <li>
                <button type="button" class="end" onClick={() => take({ t: 'order', layers: dug[0]!.layers, sure: 0 })}>
                  in which order the layers lie
                </button>
              </li>
            )}
            <li>
              <button type="button" class="end" aria-expanded={open} onClick={() => setOpen(!open)}>
                an answer to question …
              </button>
              {open && (
                <ol class="sentences numbered">
                  {v.questions.map((q, i) => (
                    <li key={q.no}>
                      <button type="button" onClick={() => take({ t: 'answer', question: i, option: 0, sure: 0 })}>
                        <span class="nr">{i + 1}</span> <Sentence of={q.text} quiet />
                      </button>
                    </li>
                  ))}
                </ol>
              )}
            </li>
          </ul>
        </div>
        <p class="or-not">{again ? 'or leave it at that.' : 'or nothing, this year.'}</p>
        <p class="what-for quiet">
          The Institute gives more team-weeks for the summer when something is in print, and more again when it is said with conviction. Whether it is true, nobody there can tell yet.
        </p>
      </div>
    );

  const set = (p: Publication): void => {
    setWhy('');
    setDraft(p);
  };
  return (
    <div class="choosing printing finished">
      <Whole v={v} d={d} of={draft} />
      {draft.t === 'signs' && <Proof {...{ v, d, draft, set }} />}
      {draft.t === 'kinship' && (
        <div class="which">
          <Which label="Whose language" of={d.scripts.map((s) => [s.script, `script ${s.name}`] as const)} at={draft.script} set={(script) => set({ ...draft, script })} />
          <Which label="How" of={HOW} at={draft.how} set={(how) => set({ ...draft, how })} />
          <Which label="Which language" of={v.sources.map((s) => [s.id, ofSource(v, s)] as const)} at={draft.source} set={(source) => set({ ...draft, source })} />
        </div>
      )}
      {draft.t === 'order' && (
        <>
          <p class="layers-in-order">{draft.layers.map((l) => numeralOf(v, l)).join(', ')}</p>
          {dug.length > 1 && (
            <div class="which">
              <Which label="Which mound" of={dug.map(({ m }) => [m.id, nameOf(m)] as const)} at={v.layers.find((l) => l.id === draft.layers[0])?.mound} set={(id) => set({ ...draft, layers: dug.find((x) => x.m.id === id)!.layers })} />
            </div>
          )}
        </>
      )}
      {draft.t === 'answer' && (
        <ul class="which options">
          {v.questions[draft.question]!.options.map((o, i) => (
            <li key={i}>
              <button type="button" aria-pressed={i === draft.option} onClick={() => set({ ...draft, option: i })}>
                <Sentence of={o} quiet />
              </button>
            </li>
          ))}
        </ul>
      )}
      <div class="how-sure" role="group" aria-label="How sure you are">
        <p class="lead">How sure are you of it?</p>
        <ul>
          {SURE.map(([x, name]) => (
            <li key={x}>
              <button type="button" aria-pressed={x === sure} onClick={() => setSure(x)}>
                {upper(name)} <span class="nr">{Math.round(x * 100)}</span>
              </button>
            </li>
          ))}
        </ul>
      </div>
      {why && <p class="refused">{why}</p>}
      <p class="go">
        <button
          type="button"
          class={`step${late.value ? ' meanwhile' : ''}`}
          disabled={busy.value || sure === undefined}
          onClick={() =>
            void act({ t: 'publish', what: { ...draft, sure: sure! } }).then((o) => {
              setWhy(o.ok ? '' : o.why);
              if (o.ok) setDraft(undefined);
            })
          }
        >
          {late.value ? 'It is being set' : 'Print it'}
        </button>
        <button type="button" class="less" onClick={() => setDraft(undefined)}>
          Something else
        </button>
      </p>
    </div>
  );
}

/** "the speaker", "notebook 1": a language is known by where one has it from. */
const ofSource = (v: View, s: SourceView): string => (s.kind === 'speaker' ? v.speaker.who.called : s.title.replace(/^./, (x) => x.toLowerCase()));

/** The sentence as it will be printed. */
function Whole({ v, d, of }: { v: View; d: DeskView; of: Publication }) {
  const script = of.t === 'signs' || of.t === 'kinship' ? d.scripts.find((s) => s.script === of.script)?.name : '';
  switch (of.t) {
    case 'signs': {
      const n = d.values.filter((x) => x.value.t === 'sound' && x.value.form !== '' && d.signs.types[x.type]?.script === of.script).length;
      return (
        <p class="whole">
          You print how <em>{inWords(n)} signs of script {script}</em> sound, and read a text by them.
        </p>
      );
    }
    case 'kinship':
      return (
        <p class="whole">
          You print that the language of <em>script {script}</em> {HOW.find(([h]) => h === of.how)![1]} the language of <em>{ofSource(v, v.sources.find((s) => s.id === of.source)!)}</em>.
        </p>
      );
    case 'order': {
      const m = v.mounds[v.layers.find((l) => l.id === of.layers[0])!.mound]!;
      return (
        <p class="whole">
          You print in which order <em>the {count(of.layers.length, 'layer')} of {nameOf(m)}</em> lie, the oldest first.
        </p>
      );
    }
    case 'answer':
      return (
        <p class="whole">
          You print an answer to question {of.question + 1}. <em><Sentence of={v.questions[of.question]!.text} /></em>
        </p>
      );
  }
}

/** One of a few things in a sentence, all of them in sight. */
function Which<T extends string | number>({ label, of, at, set }: { label: string; of: readonly (readonly [T, string])[]; at: T | undefined; set: (x: T) => void }) {
  if (of.length < 2) return null;
  return (
    <p role="group" aria-label={label}>
      <Running
        of={of.map(([x, name]) => (
          <button type="button" aria-pressed={x === at} onClick={() => set(x)}>
            {name}
          </button>
        ))}
      />
    </p>
  );
}

/** The text that is printed with the signs: whoever reads it can see whether they are right. */
function Proof({ v, d, draft, set }: { v: View; d: DeskView; draft: Extract<Publication, { t: 'signs' }>; set: (p: Publication) => void }) {
  const [other, setOther] = useState(false);
  const name = d.scripts.find((s) => s.script === draft.script)?.name;
  const texts = readable(d).filter((t) => t.script === name);
  const now = texts.find((t) => t.text.piece === draft.piece && t.text.block === draft.block);
  if (other)
    return (
      <TextsWith
        {...{ v, d, texts }}
        had={new Set()}
        take={(piece, block) => {
          setOther(false);
          set({ ...draft, piece, block });
        }}
      />
    );
  return (
    <div class="read-small">
      <Photograph piece={v.pieces[draft.piece]!} />
      <div>
        {now && (
          <p>
            <Beginning d={d} text={now.text} most={22} />
          </p>
        )}
        {texts.length > 1 && (
          <button type="button" class="less" onClick={() => setOther(true)}>
            Another text
          </button>
        )}
      </div>
    </div>
  );
}
