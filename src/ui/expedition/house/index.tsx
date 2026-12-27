/**
 * The house. It is evening here, whatever paper lies on the desk. One narrow column, much dark around it; and when somebody else
 * opens the door it is the same page.
 */
import { useEffect, useMemo, useState } from 'preact/hooks';
import type { AskedFor, View } from '../../../game/types.ts';
import type { Glyph } from '../../../script/types.ts';
import type { Jotting, Scene } from '../../../speaker/types.ts';
import { ordinal } from '../../../worker/play/standing.ts';
import { hush } from '../../parts/hear.tsx';
import { format, type Digging } from '../../router.ts';
import { evening as dusk } from '../../settings.ts';
import { turnToHeart } from '../desk/lists.tsx';
import type { PlaceProps } from '../index.tsx';
import { act, desk, lookAtDesk } from '../play.ts';
import { ByHeart, HearAll } from '../heart.tsx';
import { byHeart, typeset, upper } from '../words.tsx';
import { heartOf, noted, sentence, winters } from './asking.ts';
import { Book, type Entry } from './book.tsx';
import { Choosing, pieceIn } from './choosing.tsx';
import { havePassed, haveRead, learnt, unread } from './read.ts';
import { rowsOf, type Row } from './scene.ts';
import { SignSheet } from './signs.tsx';
import { Spoken, Telling } from './telling.tsx';
import { VoiceSwitch } from './switch.tsx';
import { undecided } from './voice.ts';
import './house.css';

/** What lies on the page: the choice, an evening that is being told, or the door that somebody else opens. */
type Stage = { t: 'choose' } | { t: 'told'; index: number } | { t: 'passing' };

const NTH = ['first', 'second', 'third', 'fourth', 'fifth', 'sixth'];

function begin(v: View): Stage {
  const n = unread(v);
  if (n !== undefined) return { t: 'told', index: n };
  return v.speaker.here || v.season !== 'winter' ? { t: 'choose' } : { t: 'passing' };
}

export function House({ v, at }: PlaceProps) {
  const [stage, setStage] = useState<Stage>(() => begin(v));
  const [why, setWhy] = useState('');
  /** Somebody is talking: nothing else is on the page. */
  const [talking, setTalking] = useState(stage.t === 'told' || (stage.t === 'passing' && !learnt(v)));
  useEffect(() => {
    // The colours of the paper go over slowly, on the way in and on the way out (`data-dusk` in expedition.css), and only then.
    const root = document.documentElement;
    root.dataset['dusk'] = 'in';
    dusk.value = true;
    return () => {
      root.dataset['dusk'] = 'out';
      dusk.value = false;
      setTimeout(() => root.dataset['dusk'] === 'out' && delete root.dataset['dusk'], 1000);
      void hush();
    };
  }, []);
  useEffect(() => void lookAtDesk().catch(() => undefined), [v]);

  const list = useMemo(() => winters(v), [v.speaker.evenings]);
  const again = earlier(v, at);
  const on = again === undefined && talking && stage.t !== 'choose';
  const ask = (asked: AskedFor): void =>
    void act({ t: 'evening', asked }).then((o) => {
      setWhy(o.ok ? '' : o.why);
      if (!o.ok) return;
      setTalking(true);
      setStage({ t: 'told', index: v.speaker.evenings.length });
    });
  /** On to the next evening. Nobody says beforehand who will open. */
  const next = (): void => {
    void hush();
    setTalking(!v.speaker.here);
    setStage(v.speaker.here ? { t: 'choose' } : { t: 'passing' });
  };
  const gone = !v.speaker.here && (stage.t === 'passing' || v.season !== 'winter') && again === undefined;
  return (
    <main class={`house${on ? ' talking' : ''}`} tabIndex={-1} ref={first}>
      <Winters v={v} list={list} at={at} now={again} hidden={on} gone={learnt(v)} />
      <div class="column">
        {again !== undefined ? (
          <Evening key={`e${again}`} v={v} index={again} still />
        ) : gone ? (
          <Gone key="gone" v={v} still={v.season !== 'winter' || learnt(v)} onEnd={() => setTalking(false)} />
        ) : stage.t === 'told' && v.speaker.evenings[stage.index] ? (
          <Evening
            key={`e${stage.index}`}
            v={v}
            index={stage.index}
            onEnd={() => {
              haveRead(v.speaker.evenings[stage.index]!.when);
              setTalking(false);
            }}
            onNext={v.evening < v.evenings ? next : undefined}
          />
        ) : v.season === 'winter' && v.evening < v.evenings ? (
          <Choosing v={v} d={desk.value} why={why} onAsk={ask} />
        ) : (
          <Outside v={v} />
        )}
      </div>
      <div class="edge-of-page">
        {/* Until it has been turned for the first time it stands where one goes in (choosing.tsx). */}
        {!gone && !(undecided.value && stage.t === 'choose' && again === undefined) && <VoiceSwitch />}
        {again !== undefined ? <Noted of={v.speaker.evenings[again]!.scene} who={v} at={at} /> : stage.t === 'told' && !on && v.speaker.evenings[stage.index] && !gone && <Noted of={v.speaker.evenings[stage.index]!.scene} who={v} at={at} />}
      </div>
      {on && <Hint />}
    </main>
  );
}

/** The page takes the keys, so that the space bar turns lines and not something else. */
const first = (el: HTMLElement | null): void => {
  if (el && !el.contains(document.activeElement)) el.focus({ preventScroll: true });
};

/** `house/2/3` is the third evening of the second winter. */
function earlier(v: View, at: Digging): number | undefined {
  const [year, evening] = (at.thing ?? []).map(Number);
  if (!year || !evening) return undefined;
  const n = v.speaker.evenings.findIndex((e) => e.when.year === year && e.when.evening === evening - 1);
  return n < 0 ? undefined : n;
}

function Winters({ v, list, at, now, hidden, gone }: { v: View; list: ReturnType<typeof winters>; at: Digging; now: number | undefined; hidden: boolean; gone: boolean }) {
  if (list.length === 0) return <nav class="winters" />;
  const to = (thing?: string[]): string => format({ page: 'dig', seed: at.seed, place: 'house', ...(at.game === undefined ? {} : { game: at.game }), ...(thing ? { thing } : {}) });
  return (
    <nav class={`winters${hidden ? ' away' : ''}`} aria-label="Earlier evenings">
      {now !== undefined && (
        <p class="tonight">
          <a href={to()}>{v.season === 'winter' && !gone ? 'Tonight' : 'The house'}</a>
        </p>
      )}
      {list.map((w) => (
        <section key={w.year}>
          <h2>{ordinal(w.year)} winter</h2>
          <ol>
            {w.evenings.map((e) => (
              <li key={e.index}>
                <a href={to([String(w.year), String(e.evening + 1)])} aria-current={e.index === now ? 'page' : undefined}>
                  {e.short}
                </a>
              </li>
            ))}
          </ol>
        </section>
      ))}
    </nav>
  );
}

const jotted = (j: Jotting): Entry => ({ written: j.written, means: j.concept.replace(/-/g, ' '), ...(j.margin ? { margin: typeset(j.margin) } : {}), ...(j.fresh ? { fresh: true } : {}) });

/** The drawings that lay on the table on an evening, by the player's names. */
function useDrawn(v: View, asked: AskedFor): ReadonlyMap<string, Glyph> | undefined {
  const d = desk.value;
  return useMemo(() => (asked.t === 'show' && d ? new Map(asked.types.flatMap((id) => (d.signs.types[id] ? [[d.signs.types[id].name, d.evidence.specimens[d.signs.types[id].best]!.glyph] as const] : []))) : undefined), [asked, d, v.year]);
}

function Evening({ v, index, still, onEnd, onNext }: { v: View; index: number; still?: boolean; onEnd?: () => void; onNext?: (() => void) | undefined }) {
  const { who, evenings } = v.speaker;
  const { asked, scene, when } = evenings[index]!;
  const rows = useMemo(() => rowsOf(scene), [scene]);
  const drawn = useDrawn(v, asked);
  const [over, setOver] = useState(still === true);
  const stories = evenings.slice(0, index).filter((e) => e.asked.t === 'story').length;
  const s = sentence(asked, who, { story: stories, when: still ? 'then' : 'tonight', ...(asked.t === 'reading' ? { piece: pieceIn(v, asked.piece) } : asked.t === 'again' ? { heart: heartOf(v.speaker, asked.which) } : {}) });
  return (
    <article>
      {still && (
        <h1 class="which-evening">
          {ordinal(when.year)} winter, {NTH[when.evening] ?? `${when.evening + 1}th`} evening
        </h1>
      )}
      <p class="heading">
        {s.begins} <em>{s.ends}</em>
        {s.stop}
      </p>
      <Telling
        id={`${v.seed}/${when.year}/${when.evening}`}
        rows={rows}
        who={who}
        {...(still ? { still } : {})}
        {...(drawn ? { drawn } : {})}
        onEnd={() => {
          setOver(true);
          onEnd?.();
        }}
      />
      {over && <Written of={scene} />}
      {over && scene.told.book && scene.told.book.length > 0 && <Book entries={scene.told.book.map(jotted)} label="The notebook" />}
      {over && onNext && (
        <p class="go">
          <button type="button" class="step" onClick={onNext}>
            Another evening
          </button>
        </p>
      )}
    </article>
  );
}

/** What they wrote themselves, on a ruled sheet: first the name. */
function Written({ of }: { of: Scene }) {
  const lines = of.told.written;
  return lines && lines.length > 0 ? <SignSheet lines={lines} called="What was written, in the old signs" name /> : null;
}

/** What was told, at the edge of the page: the word, and what it means. */
function Noted({ of, who: v, at }: { of: Scene; who: View; at: Digging }) {
  const words = noted(of.told);
  const { who } = v.speaker;
  return (
    <>
      {words.length > 0 && (
        <ul class="noted" aria-label="What was told">
          {words.map((w, i) => (
            <li key={i}>
              <Spoken words={[w.form]} id={`noted/${i}/${w.form}`} who={who} /> <span>{w.means}</span>
            </li>
          ))}
        </ul>
      )}
      {(of.told.rhymes ?? []).map((r) => (
        <section key={r.which} class={`by-rote${words.length === 0 ? ' alone' : ''}`}>
          <p>{upper(byHeart(r.says))}</p>
          <ByHeart lines={r.lines} id={`noted/${r.which}`} who={who} />
          <p>
            <HearAll lines={r.lines} id={`noted/${r.which}`} who={who} />
          </p>
          <p>
            It is kept at the desk, under{' '}
            <a class="link" href={format({ page: 'dig', seed: at.seed, place: 'desk', ...(at.game === undefined ? {} : { game: at.game }), thing: ['told'] })} onClick={turnToHeart}>
              Told words
            </a>
            .
          </p>
        </section>
      ))}
    </>
  );
}

/** Milliseconds between the last line at the door and the first thing in the box, and between two things. */
const BOX = 2600;
const THING = 1100;

/** Somebody else has opened. Then the things in the box, one under the other, where otherwise somebody would talk. */
function Gone({ v, still, onEnd }: { v: View; still: boolean; onEnd: () => void }) {
  const { who, passing, leavings } = v.speaker;
  const door = useMemo(() => (passing ? rowsOf(passing) : []), [passing]);
  const rows = useMemo<Row[]>(() => {
    const things = (leavings?.things ?? []).map((text, i): Row => {
      const [row] = rowsOf({ lines: [{ who: 'speaker', text }] });
      return { ...row!, line: door.length + i, breaths: row!.breaths.map((b, k) => (k === 0 ? { ...b, quiet: i === 0 ? BOX : THING } : b)) };
    });
    return [...door, ...things];
  }, [door, leavings]);
  // Read to the end while the page was open counts as read, whatever else changes on it.
  const [was] = useState(still);
  const [over, setOver] = useState(still);
  const entries: Entry[] | undefined = leavings?.book?.map(jotted) ?? leavings?.words.map((w) => ({ written: w.written ?? '', means: w.concept.replace(/-/g, ' ') }));
  return (
    <article class="nobody">
      <Telling
        id={`${v.seed}/passing`}
        rows={rows}
        who={who}
        mute
        still={was}
        onRow={(n) => n >= door.length - 1 && !learnt(v) && havePassed()}
        onEnd={() => {
          setOver(true);
          onEnd();
        }}
      />
      {over && entries && entries.length > 0 && <Book entries={entries} label={leavings?.book ? 'The last pages of the notebook' : 'The list of words, in their hand'} />}
      {over && leavings?.letter && <SignSheet lines={leavings.letter.lines} called="A sheet in the old signs" />}
    </article>
  );
}

/** Not winter, or no evening left: only what there is to read again. */
function Outside({ v }: { v: View }) {
  const { who } = v.speaker;
  return (
    <article class="outside">
      <p class="about">{typeset(who.about)}</p>
      <p class="row room">{v.season === 'winter' ? 'The winter is over.' : v.season === 'over' || v.season === 'answers' ? '' : 'One visits in winter.'}</p>
    </article>
  );
}

const HINT = 'tell.pressed';
/** Said once: how one gets on faster. */
function Hint() {
  const [seen, setSeen] = useState(() => {
    try {
      return localStorage.getItem(HINT) !== null;
    } catch {
      return true;
    }
  });
  useEffect(() => {
    if (seen) return undefined;
    const over = (): void => {
      setSeen(true);
      try {
        localStorage.setItem(HINT, 'yes');
      } catch {
        // Then it is said again.
      }
    };
    const key = (e: KeyboardEvent): void => {
      if (e.key.startsWith('Arrow') || e.key === ' ' || e.key === 'Enter' || e.key === 'Escape') over();
    };
    window.addEventListener('pointerdown', over);
    window.addEventListener('keydown', key);
    return () => {
      window.removeEventListener('pointerdown', over);
      window.removeEventListener('keydown', key);
    };
  }, [seen]);
  return seen ? null : <p class="hint">A {window.matchMedia('(pointer: coarse)').matches ? 'touch' : 'click'} brings the next line, two bring them all.</p>;
}

