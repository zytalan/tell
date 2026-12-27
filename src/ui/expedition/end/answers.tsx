/**
 * The seven answers. One sheet for each question; under every answer a line that can be drawn out, and all lines together are
 * always a hundred. At the edge lies what the player noted and what was found at the places the question names. Last, one text is
 * read aloud.
 */
import { useEffect, useMemo, useState } from 'preact/hooks';
import type { DeskView, QuestionView, View } from '../../../game/types.ts';
import { Photograph } from '../photograph.tsx';
import { act, desk, lookAtDesk } from '../play.ts';
import { strataOf } from '../mound/strata.ts';
import { count, nameOf, numeralOf, Sentence, typeset, upper } from '../words.tsx';
import { even, hundred, layersAt, notesAbout, noteText, placesOf, pull, verdict } from './chances.ts';
import { LastText } from './last.tsx';
import { DrawnOut } from './line.tsx';

const NTH = ['First', 'Second', 'Third', 'Fourth', 'Fifth', 'Sixth', 'Seventh', 'Eighth', 'Ninth'];

export function Answers({ v }: { v: View }) {
  useEffect(() => void lookAtDesk().catch(() => undefined), []);
  const n = v.questions.length;
  const [on, setOn] = useState(() => {
    const open = v.questions.findIndex((q) => !q.chances);
    return open < 0 ? n : open;
  });
  const [why, setWhy] = useState('');
  // The engine may be sorting signs for half a minute and answers later: what was drawn stands here at once.
  const [drawn, setDrawn] = useState<readonly (readonly number[] | undefined)[]>(() => v.questions.map((q) => q.chances));
  const draw = (i: number, chances: readonly number[]): void => setDrawn((all) => all.map((x, k) => (k === i ? chances : x)));
  const give = (i: number, chances: readonly number[]): void => void act({ t: 'answer', question: i, chances: [...chances] }).then((o) => setWhy(o.ok ? '' : o.why));
  useEffect(() => {
    const key = (e: KeyboardEvent): void => {
      if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey || (e.target instanceof Element && e.target.closest('[role="slider"], input, select'))) return;
      if (e.key === 'ArrowRight') setOn((x) => Math.min(n, x + 1));
      else if (e.key === 'ArrowLeft') setOn((x) => Math.max(0, x - 1));
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [n]);
  return (
    <main class="answering">
      <h1 class="unseen">The answers</h1>
      <nav class="which-question" aria-label="Questions">
        <ol>
          {v.questions.map((q, i) => (
            <li key={q.no}>
              <button type="button" aria-current={i === on ? 'step' : undefined} onClick={() => setOn(i)} aria-label={`${NTH[i] ?? `${i + 1}th`} question${drawn[i] ? `, ${verdict(drawn[i])}` : ''}`}>
                <span>{NTH[i] ?? `${i + 1}th`} question</span>
                {drawn[i] && <span class="so-far">{verdict(drawn[i])}</span>}
              </button>
            </li>
          ))}
          <li>
            <button type="button" aria-current={on === n ? 'step' : undefined} onClick={() => setOn(n)}>
              The last text
            </button>
          </li>
        </ol>
      </nav>
      {on < n ? (
        <Sheet
          key={on}
          v={v}
          d={desk.value}
          q={v.questions[on]!}
          chances={drawn[on]}
          onDraw={(x) => draw(on, x)}
          onLeave={(x) => give(on, x)}
          onNext={() => setOn(on + 1)}
          first={on === 0}
          last={on === n - 1}
        />
      ) : (
        <LastText v={v} d={desk.value} say={setWhy} />
      )}
      {why && (
        <p class="refused" role="alert">
          {why}
        </p>
      )}
    </main>
  );
}

interface SheetProps {
  v: View;
  d: DeskView | undefined;
  q: QuestionView;
  chances: readonly number[] | undefined;
  onDraw: (chances: readonly number[]) => void;
  onLeave: (chances: readonly number[]) => void;
  onNext: () => void;
  first: boolean;
  last: boolean;
}

function Sheet({ v, d, q, chances: drawn, onDraw, onLeave, onNext, first, last }: SheetProps) {
  const chances = drawn ?? even(q.options.length);
  const shown = hundred(chances);
  return (
    <>
      <article class="question-sheet">
        <h2>
          <Sentence of={q.text} />
        </h2>
        {first && (
          <p class="how-it-is-drawn quiet">
            Draw out the line under each answer as far as you hold it likely. All of them together are always a hundred. In the end it counts how much of the hundred lay on what was the case: to be sure and wrong costs more than to be in doubt.
          </p>
        )}
        <ol>
          {q.options.map((o, i) => (
            <li key={i}>
              <p>
                <Sentence of={o} />
              </p>
              <DrawnOut at={chances[i]!} shows={shown[i]!} label={`Answer ${i + 1}`} means={verdict(chances)} onDraw={(to) => onDraw(pull(chances, i, to))} onLeave={() => onLeave(chances)} />
            </li>
          ))}
        </ol>
        <p class="verdict">
          <span>{upper(verdict(chances))}.</span>
          <button
            type="button"
            class="step"
            onClick={() => {
              // Whoever goes on without drawing has said that any of them is as good.
              if (!drawn) {
                onDraw(chances);
                onLeave(chances);
              }
              onNext();
            }}
          >
            {last ? 'The last text' : 'The next question'}
          </button>
        </p>
      </article>
      <Belongs v={v} d={d} q={q} />
    </>
  );
}

const PHOTOS = 6;

/** What lies beside the sheet: the player's own notes about these places, their layers, and what was written there. */
function Belongs({ v, d, q }: { v: View; d: DeskView | undefined; q: QuestionView }) {
  const [all, setAll] = useState(false);
  const places = useMemo(() => placesOf(v, q), [q.no]);
  const { here, others } = notesAbout(d?.facts ?? [], places.map((m) => ({ no: m.no, called: nameOf(m) })));
  const notes = all ? [...here, ...others] : here;
  return (
    <aside class="belongs">
      {notes.length > 0 && (
        <section>
          <h3>Noted</h3>
          <ul>
            {notes.map((f, i) => (
              <li key={i}>{typeset(noteText(f))}</li>
            ))}
          </ul>
        </section>
      )}
      {!all && others.length > 0 && (
        <button type="button" class="others" onClick={() => setAll(true)}>
          {here.length > 0 ? `and ${count(others.length, 'other note')}` : `${upper(count(others.length, 'note'))}, none about these places`}
        </button>
      )}
      {places.map((m) => {
        const { layers, burnt } = layersAt(v, m, strataOf(v, m));
        const pieces = v.pieces.filter((p) => p.mound === m.id);
        return (
          <section key={m.id}>
            <h3>{nameOf(m)}</h3>
            {layers.length === 0 ? (
              <p>Nobody dug there.</p>
            ) : (
              <p>
                {upper(count(layers.length, 'layer'))} in {count(m.pits.length, 'square')}, from {numeralOf(v, layers[0]!)} to {numeralOf(v, layers.at(-1)!)} at the bottom.
                {burnt.length > 0 && ` Much ash in ${burnt.map((l) => numeralOf(v, l)).join(', ')}.`} {pieces.length > 0 ? `${upper(count(pieces.length, 'inscribed piece'))}.` : 'Nothing written.'}
              </p>
            )}
            {pieces.length > 0 && (
              <div class="photos-of">
                {/* The largest of them: they say most. */}
                {[...pieces]
                  .sort((a, b) => b.size - a.size || a.id - b.id)
                  .slice(0, PHOTOS)
                  .map((p) => (
                    <Photograph key={p.id} piece={p} />
                  ))}
              </div>
            )}
          </section>
        );
      })}
    </aside>
  );
}
