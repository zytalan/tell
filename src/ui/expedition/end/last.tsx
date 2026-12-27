/**
 * The last text. It is chosen, and then there is only the voice and the page: every word comes as it is said, and where nothing is
 * known there is a gap as long as a word. The switch of the house does not matter here: somebody has asked for it to be read aloud.
 */
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import type { DeskView, View } from '../../../game/types.ts';
import { hush, say as voice } from '../../parts/hear.tsx';
import { evening as dusk } from '../../settings.ts';
import { pass } from '../frame.tsx';
import { textKey, readable } from '../house/asking.ts';
import { sounding, written } from '../house/aloud.tsx';
import { pieceIn, TextsWith } from '../house/choosing.tsx';
import { act, busy } from '../play.ts';
import { count, upper } from '../words.tsx';

/** Milliseconds: a gap, the least a word takes, the end of a line. */
const GAP = 520;
const WORD = 480;
const LINE = 620;
/** So many words are worth ending with, and from so many on it is said that one need not wait for all of them. */
const ENOUGH = 24;
const LONG = 40;
const calm = window.matchMedia('(prefers-reduced-motion: reduce)');

export function LastText({ v, d, say }: { v: View; d: DeskView | undefined; say: (why: string) => void }) {
  const [at, setAt] = useState<{ piece: number; block: number } | undefined>();
  const texts = d ? readable(d, ENOUGH) : [];
  if (!d)
    return (
      <article class="question-sheet last-text">
        <p class="waits">The tablets are being laid out.</p>
      </article>
    );
  const now = at && texts.find((t) => t.text.piece === at.piece && t.text.block === at.block);
  if (now) return <Aloud v={v} d={d} of={now.text} onBack={() => setAt(undefined)} />;
  return (
    <article class="question-sheet last-text">
      <h2>Last, one text is read aloud, as far as it can be read.</h2>
      {texts.length === 0 ? (
        <>
          <p>No sign has a sound yet. There is nothing one could read.</p>
          <p>
            <Finally v={v} />
          </p>
          <p class="verdict">
            <button type="button" class="step" disabled={busy.value} onClick={() => void pass({ t: 'close' })}>
              Hand in the answers
            </button>
          </p>
        </>
      ) : (
        <div class="choosing">
          <TextsWith
            {...{ v, d, texts }}
            had={new Set()}
            take={(piece, block) =>
              void act({ t: 'aloud', piece, block }).then((o) => {
                say(o.ok ? '' : o.why);
                if (o.ok) setAt({ piece, block });
              })
            }
          />
        </div>
      )}
    </article>
  );
}

/** What it means to hand them in: it can be done once, and a question that was passed over has an answer too. */
function Finally({ v }: { v: View }) {
  const open = v.questions.filter((q) => !q.chances).length;
  return (
    <>
      {open > 0 && `${upper(count(open, 'question'))} ${open === 1 ? 'has' : 'have'} no answer yet: then every answer counts as equally likely. `}
      What is handed in stays as it is.
    </>
  );
}

function Aloud({ v, d, of, onBack }: { v: View; d: DeskView; of: ReturnType<typeof readable>[number]['text']; onBack: () => void }) {
  const lines = useMemo(() => sounding(d, of), [textKey(of)]);
  const total = lines.reduce((n, l) => n + l.length, 0);
  const [come, setCome] = useState(0);
  const off = useRef(false);
  const page = useRef<HTMLElement>(null);
  useEffect(() => {
    document.documentElement.dataset['dusk'] = 'in';
    dusk.value = true;
    return () => {
      document.documentElement.dataset['dusk'] = 'out';
      dusk.value = false;
      setTimeout(() => document.documentElement.dataset['dusk'] === 'out' && delete document.documentElement.dataset['dusk'], 1000);
    };
  }, []);
  useEffect(() => {
    off.current = false;
    const wait = (ms: number): Promise<void> => new Promise((go) => setTimeout(go, ms));
    void (async () => {
      await wait(1400);
      let n = 0;
      for (const [i, line] of lines.entries()) {
        for (const w of line) {
          if (off.current) return;
          n++;
          // Whoever did not want to wait has the whole of it already.
          setCome((x) => Math.max(x, n));
          // One word at a time: so the page never runs ahead of the voice, and a hole is heard as a hole.
          await Promise.all([wait(w.form === '' ? GAP : WORD), w.form === '' ? undefined : voice([w.form], `last/${i}/${n}`, 'word', { rate: 0.86 }).catch(() => undefined)]);
        }
        await wait(LINE);
      }
    })();
    return () => {
      off.current = true;
      void hush();
    };
  }, [lines]);
  const over = come >= total;
  useEffect(() => {
    if (over) return undefined;
    const key = (e: KeyboardEvent): void => {
      if ((e.key !== 'Escape' && e.key !== ' ' && e.key !== 'Enter') || (e.target instanceof Element && e.target.closest('button, a'))) return;
      e.preventDefault();
      setCome(total);
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [over, total]);
  // The page goes along when a line begins that lies below it, and at the end to what is left to do.
  const begins = useMemo(() => new Set(lines.map((_, i) => lines.slice(0, i).reduce((n, l) => n + l.length, 1))), [lines]);
  useEffect(() => {
    const to = over ? page.current?.querySelector('footer') : begins.has(come) ? [...page.current!.querySelectorAll('.come')].at(-1) : undefined;
    to?.scrollIntoView({ block: 'nearest', behavior: calm.matches ? 'instant' : 'smooth' });
  }, [come, over]);
  // The button that was pressed to come here is gone: the text has the focus, and when it has been read what can be done next.
  useEffect(() => {
    const now = document.activeElement;
    if (now && now !== document.body && now !== page.current) return;
    (over && !busy.peek() ? page.current?.querySelector<HTMLElement>('.verdict .step') : page.current)?.focus({ preventScroll: true });
  }, [over]);
  let k = 0;
  return (
    <article class="last-aloud" aria-label="The last text" ref={page} tabIndex={-1}>
      <div class="said" onClick={() => setCome(total)}>
        {lines.map((l, i) => (
          <p key={i}>
            {l.map((w, j) => {
              const n = k++;
              return (
                <span key={j} class={n < come ? 'come' : undefined}>
                  {j > 0 && ' '}
                  {written(w)}
                </span>
              );
            })}
          </p>
        ))}
      </div>
      {!over && total > LONG && <p class="all-at-once">A {window.matchMedia('(pointer: coarse)').matches ? 'touch' : 'click'} brings all of it.</p>}
      <footer class={over ? 'read-out' : undefined}>
        <p>{upper(pieceIn(v, of.piece))}.</p>
        <p class="finally">
          <Finally v={v} />
        </p>
        <p class="verdict">
          <button type="button" class="step" disabled={busy.value || !over} onClick={() => void pass({ t: 'close' })}>
            Hand in the answers
          </button>
          <button type="button" class="less" disabled={!over} onClick={onBack}>
            Another text
          </button>
        </p>
      </footer>
    </article>
  );
}
