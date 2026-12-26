/**
 * Somebody talks, and it is written here as it is said: line after line at the pace of speech, with the pauses there are. A click,
 * the space bar or an arrow brings the next line at once, twice in a row brings all of them.
 */
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import type { Portrait } from '../../../speaker/types.ts';
import type { Form } from '../../../tongue/types.ts';
import type { Glyph } from '../../../script/types.ts';
import { saying } from '../../parts/hear.tsx';
import { calm } from '../../settings.ts';
import { taken } from '../words.tsx';
import { BEAT, beatsOf, further, upTo, type Breath, type Part, type Row } from './scene.ts';
import { Drawn } from './signs.tsx';
import { aloud, chant, speak } from './voice.ts';

/** Milliseconds between two presses that mean: all of it. */
const TWICE = 380;
/** Where on the page the newest line stands, as a share of its height: below it there is always some dark. */
const STANDS = 0.66;

/** How far each evening has come, while the page lives: whoever goes to the desk and back finds it where they left it. */
const reached = new Map<string, number>();

/** When nobody is saying anything: whoever has clicked a word hears it to its end before the evening goes on. */
const nobodyTalks = (): Promise<void> =>
  new Promise((go) => {
    if (!saying.peek()) return go();
    const stop = saying.subscribe((now) => {
      if (now) return;
      queueMicrotask(() => stop());
      go();
    });
  });

const spokenIn = (b: Breath): Form[][] => b.parts.flatMap((p) => (typeof p === 'string' ? [] : [[...p.words]]));

/** Words of the language in a line. Each can be heard by itself. */
export function Spoken({ words, id, who, quiet }: { words: readonly Form[]; id: string; who: Pick<Portrait, 'sex' | 'age'>; quiet?: boolean }) {
  const now = saying.value;
  return (
    <>
      {words.map((w, i) => {
        const text = taken(w);
        const key = `${id}:${i}`;
        const on = now?.key === key || (now?.key === id && now.word === i);
        return (
          <span key={i}>
            {i > 0 && ' '}
            {quiet ? (
              <i class="word">{text}</i>
            ) : (
              <button type="button" class={`word${on ? ' on' : ''}`} aria-label={`${text}, hear it`} onClick={() => void speak([w], key, who)}>
                {text}
              </button>
            )}
          </span>
        );
      })}
    </>
  );
}

function Parts({ of, id, who }: { of: readonly Part[]; id: string; who: Pick<Portrait, 'sex' | 'age'> }) {
  let n = 0;
  return <>{of.map((p, i) => (typeof p === 'string' ? p : <Spoken key={i} words={p.words} id={n++ === 0 ? id : `${id}+${n}`} who={who} />))}</>;
}

/** A line of a rhyme: its beats at equal distances. As it is said they come one after the other. */
function Beats({ words, id, who, comes }: { words: readonly Form[]; id: string; who: Pick<Portrait, 'sex' | 'age'>; comes: boolean }) {
  const now = saying.value;
  let t = 0;
  return (
    <>
      {words.map((w, i) => {
        const after = Math.round(t * BEAT);
        t += beatsOf(w);
        const key = `${id}:${i}`;
        const on = now?.key === key || (now?.key === id && now.word === i);
        return (
          <button key={i} type="button" class={`word beat${on ? ' on' : ''}${comes ? ' comes' : ''}`} style={comes ? { animationDelay: `${after}ms` } : undefined} aria-label={`${taken(w)}, hear it`} onClick={() => void speak([w], key, who)}>
            {taken(w)}
          </button>
        );
      })}
    </>
  );
}

interface Props {
  /** The evening, by a name of its own. */
  id: string;
  rows: readonly Row[];
  who: Portrait;
  /** Nothing comes one after the other: it has been read before. */
  still?: boolean;
  /** Nobody is there who would say it. */
  mute?: boolean;
  /** Drawings that lie on the table, by the player's names for the signs. */
  drawn?: ReadonlyMap<string, Glyph>;
  /** Called with every line that comes, and once more when all has been read. */
  onRow?: (row: number) => void;
  onEnd?: () => void;
}

export function Telling({ id, rows, who, still, mute, drawn, onRow, onEnd }: Props) {
  const flat = useMemo(() => rows.flatMap((r, row) => r.breaths.map((b) => ({ ...b, row }))), [rows]);
  const all = flat.length;
  const [come, setCome] = useState(() => (still ? all : Math.min(all, reached.get(id) ?? (calm.matches ? upTo(rows, 0) : 0))));
  const box = useRef<HTMLDivElement>(null);
  const said = useRef(come);
  const pressed = useRef(0);
  /** Somebody asked for all of it: then the page stays at the first line they have not read. */
  const leapt = useRef(false);
  const scrolled = useRef({ to: 0, at: 0 });
  const ended = useRef(false);

  // The clock. What has just come is read, and said if the voice is on; then it is quiet for a moment; then comes the next.
  useEffect(() => {
    if (still) return undefined;
    let off = false;
    let timer = 0;
    const wait = async (ms: number): Promise<void> => {
      await new Promise<void>((go) => (timer = window.setTimeout(go, ms)));
      // Nobody talks to an empty chair.
      if (document.hidden) await new Promise<void>((go) => document.addEventListener('visibilitychange', () => go(), { once: true }));
    };
    const voices = async (from: number): Promise<void> => {
      for (let k = from; k < come && !off; k++) {
        const b = flat[k]!;
        // What one sees is not said by anybody.
        if (rows[b.row]!.who === 'room') continue;
        const mine = rows[b.row]!.who === 'you' ? { sex: who.sex, age: 35 } : who;
        for (const [n, words] of spokenIn(b).entries()) {
          await nobodyTalks();
          const key = n === 0 ? `${id}/${k}` : `${id}/${k}+${n + 1}`;
          if (!off) await (rows[b.row]!.kind === 'rhyme' ? chant([words], key, mine) : speak(words, key, mine));
        }
      }
    };
    void (async () => {
      const from = said.current;
      said.current = come;
      reached.set(id, come);
      const now = flat[come - 1];
      // All at once is for the eye.
      const speaks = aloud.peek() && !mute && now && !leapt.current;
      if (now) await Promise.all([wait(leapt.current ? 0 : now.takes), speaks ? voices(from) : undefined]);
      if (off) return;
      const next = flat[come];
      if (!next) {
        if (!ended.current) onEnd?.();
        ended.current = true;
        return;
      }
      if (calm.matches) return;
      await wait(next.quiet);
      if (!off) setCome(come + 1);
    })();
    return () => {
      off = true;
      clearTimeout(timer);
    };
  }, [come]);

  const row = come === 0 ? -1 : flat[come - 1]!.row;
  useEffect(() => onRow?.(row), [row]);

  // The newest line stands a little below the middle, and what was said goes up into the dark.
  useLayoutEffect(() => {
    if (still || row < 0) return;
    const el = box.current?.querySelector<HTMLElement>(`[data-row="${row}"]`);
    const page = box.current?.closest<HTMLElement>('.house');
    if (!el || !page) return;
    const top = page.getBoundingClientRect().top;
    const { bottom, top: head } = el.getBoundingClientRect();
    const now = performance.now();
    // Somebody has gone back to read a line again: they are not pulled away from it.
    if (page.scrollTop < scrolled.current.to - 140 && now - scrolled.current.at > 900) return;
    let by = Math.min(bottom - top - page.clientHeight * STANDS, head - top - 96);
    if (leapt.current) return;
    if (by <= 1) return;
    by = Math.round(by);
    scrolled.current = { to: page.scrollTop + by, at: now };
    page.scrollTo({ top: page.scrollTop + by, behavior: calm.matches ? 'auto' : 'smooth' });
  }, [row]);

  useEffect(() => {
    if (still) return undefined;
    const press = (): void => {
      const now = performance.now();
      const twice = now - pressed.current < TWICE;
      pressed.current = now;
      if (twice) leapt.current = true;
      setCome((c) => (c >= all ? c : twice ? all : further(rows, c)));
    };
    const busy = (e: Event): boolean => e.target instanceof Element && e.target.closest('a, button, input, select, textarea, [role="switch"]') !== null;
    const key = (e: KeyboardEvent): void => {
      if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey) return;
      if (said.current >= all) return;
      if (e.key === 'Escape' || e.key === 'End') {
        leapt.current = true;
        setCome(all);
      } else if (e.key === 'ArrowDown' || e.key === 'ArrowRight' || ((e.key === ' ' || e.key === 'Enter') && !busy(e))) press();
      else return;
      e.preventDefault();
    };
    const click = (e: MouseEvent): void => {
      // A word was marked, or something else was meant.
      if (busy(e) || said.current >= all || !(window.getSelection()?.isCollapsed ?? true)) return;
      press();
    };
    const page = box.current?.closest<HTMLElement>('.house');
    window.addEventListener('keydown', key);
    page?.addEventListener('click', click);
    return () => {
      window.removeEventListener('keydown', key);
      page?.removeEventListener('click', click);
    };
  }, [rows]);

  let k = 0;
  // As many beats as the longest line has: so far apart do all of them stand.
  const beats = Math.max(3, ...rows.flatMap((r) => (r.kind === 'rhyme' ? spokenIn(r.breaths[0]!).map((w) => w.length) : [])));
  return (
    <div class="telling" ref={box} role="log" aria-live={still ? 'off' : 'polite'} style={{ '--beats': beats }}>
      {rows.map((r, n) => {
        const from = k;
        k += r.breaths.length;
        if (from >= come) return null;
        const shown = r.breaths.map((b, i) => (
          <span key={i} class={from + i < come ? 'breath' : 'breath yet'}>
            {i > 0 && r.kind === 'prose' && ' '}
            <Parts of={b.parts} id={`${id}/${from + i}`} who={who} />
          </span>
        ));
        const names = r.first && r.who !== 'room' && r.who !== rows[n - 1]?.who ? <span class="unseen">{r.who === 'you' ? 'You: ' : `${who.called}: `}</span> : null;
        const sign = r.sign === undefined ? undefined : drawn?.get(r.sign);
        return (
          <div key={n} data-row={n} class={`row ${r.who} ${r.kind}${r.first ? ' first' : ''}${sign ? ' shown' : ''}`}>
            {sign && <Drawn glyph={sign} size={52} />}
            {r.kind === 'rhyme' ? (
              <p>
                {names}
                <Beats words={spokenIn(r.breaths[0]!)[0]!} id={`${id}/${from}`} who={who} comes={!still && !calm.matches && !leapt.current && from === come - 1} />
              </p>
            ) : r.kind === 'verse' ? (
              <>
                <p class="tongue">
                  {names}
                  {shown[0]}
                </p>
                {r.breaths.length > 1 && <p class="means">{shown.slice(1)}</p>}
              </>
            ) : (
              <p>
                {names}
                {shown}
              </p>
            )}
          </div>
        );
      })}
    </div>
  );
}
