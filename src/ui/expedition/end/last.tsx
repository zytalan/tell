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
import { upper } from '../words.tsx';

/** Milliseconds: a gap, the least a word takes, the end of a line. */
const GAP = 520;
const WORD = 480;
const LINE = 620;

export function LastText({ v, d, say }: { v: View; d: DeskView | undefined; say: (why: string) => void }) {
  const [at, setAt] = useState<{ piece: number; block: number } | undefined>();
  const texts = d ? readable(d) : [];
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
          <HandIn />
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

const HandIn = () => (
  <p class="verdict">
    <button type="button" class="step" disabled={busy.value} onClick={() => void pass({ t: 'close' })}>
      Hand in the answers
    </button>
  </p>
);

function Aloud({ v, d, of, onBack }: { v: View; d: DeskView; of: ReturnType<typeof readable>[number]['text']; onBack: () => void }) {
  const lines = useMemo(() => sounding(d, of), [textKey(of)]);
  const total = lines.reduce((n, l) => n + l.length, 0);
  const [come, setCome] = useState(0);
  const off = useRef(false);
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
          setCome(++n);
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
  let k = 0;
  return (
    <article class="last-aloud" aria-label="The last text">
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
      <footer class={over ? 'read-out' : undefined}>
        <p>{upper(pieceIn(v, of.piece))}.</p>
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
