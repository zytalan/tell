/**
 * The desk: on the left, in the dark, the object and all others; in the middle what is written on it; on the right the card of what
 * one has in hand. What the hand points at is lit in all three.
 */
import { effect, signal } from '@preact/signals';
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { accentOf } from '../../accent.ts';
import type { PlaceProps } from '../index.tsx';
import { Photograph } from '../photograph.tsx';
import { beginning, desk, lookAtDesk, view } from '../play.ts';
import { count, upper } from '../words.tsx';
import { onRow, things } from './along.ts';
import { SymbolsAtHand } from './glyphs.tsx';
import { listen } from './keys.ts';
import { LawsSheet } from './laws.tsx';
import { ToldSheet, WordsSheet } from './lists.tsx';
import { Contacts, Object_, take } from './object.tsx';
import { card, lit, NARROW, open, past, piece, pointed, refused, script, sheet, SHEETS, spot, sung, takeBack, width } from './state.ts';
import { OrderSheet } from './order.tsx';
import { Along } from './rows.tsx';
import { nameOfSheet, overThePaper, toThePaper, turnTo, whatFor } from './sheets.tsx';
import { SignPage } from './sign.tsx';
import { SignsSheet } from './signs.tsx';
import { StudentSheet } from './student.tsx';
import { TextSheet } from './text.tsx';
import { Things } from './things.tsx';
import { WordPage } from './word.tsx';
import './desk.css';

/** The desk does not care for every movement of the game: only a new season or a new piece brings it up to date. */
export function Desk({ v }: PlaceProps) {
  const [why, setWhy] = useState('');
  const now = `${v.year}/${v.season}/${v.pieces.length}/${v.speaker.evenings.length}`;
  useEffect(() => {
    past.value = [];
    spot.value = undefined;
    void lookAtDesk().catch((e: unknown) => setWhy(String(e)));
  }, [now]);
  if (why) return <main class="page">{why}</main>;
  return INSIDE;
}

const INSIDE = <Inside />;

function Inside() {
  useEffect(() => {
    const turn = (): void => void (width.value = innerWidth);
    turn();
    window.addEventListener('resize', turn);
    const quiet = listen();
    // The place in the text the hand was on belongs to one piece.
    const stop = effect(() => {
      const id = piece.value;
      if (spot.peek() && spot.peek()!.piece !== id) spot.value = undefined;
    });
    // Another card pulls the drawer up again if it was left lying low.
    let was = '';
    const lift = effect(() => {
      const c = card.value;
      const key = c ? JSON.stringify(c) : '';
      if (key !== was && drawer.peek() < STOPS[1]!) drawer.value = STOPS[2]!;
      was = key;
    });
    return () => {
      window.removeEventListener('resize', turn);
      quiet();
      stop();
      lift();
      pointed.value = undefined;
    };
  }, []);
  const { night } = accentOf(beginning.value?.count?.pigment);
  const there = desk.value !== undefined;
  return (
    <main class={`desk${card.value ? ' with-card' : ''} on-${sheet.value}`} style={{ '--lamp': night, '--drawer': drawer.value }} onPointerOver={(e) => point(e.target as Element)} onPointerLeave={() => (pointed.value = undefined)} onClick={(e) => touch(e.target as Element)}>
      <SymbolsAtHand />
      <Light />
      <section class="night" aria-label="The object">
        {there ? (
          <>
            <Object_ />
            <Contacts />
          </>
        ) : (
          <Brought />
        )}
      </section>
      <section class="paper">
        <Register />
        <Leaf there={there} />
      </section>
      <aside class="in-hand" aria-label="In hand">
        {there && <Card />}
      </aside>
    </main>
  );
}

/** So many photographs fill the dark side of the desk. */
const HANDFUL = 40;

/** While the signs are being sorted one can look at what lies there, the newest first. */
function Brought() {
  const pieces = (view.value?.pieces ?? []).filter((p) => p.onDesk).slice(-HANDFUL).reverse();
  return (
    <div class="brought">
      {pieces.map((p) => (
        <Photograph key={p.id} piece={p} />
      ))}
    </div>
  );
}

function Register() {
  const now = sheet.value;
  const last = past.value.at(-1);
  return (
    <header class="register">
      <nav aria-label="Sheets of the desk">
        {SHEETS.map((s) => (
          <button
            key={s}
            type="button"
            title={upper(whatFor(s))}
            aria-current={s === now ? 'page' : undefined}
            onClick={() => {
              turnTo(s);
              // On a phone the card would cover what was asked for: it stays in hand, but low.
              if (s !== now) drawer.value = STOPS[0]!;
            }}
          >
            {nameOfSheet(s)}
          </button>
        ))}
      </nav>
      <p>
        {refused.value && (
          <span class="refused" role="alert">
            {refused.value}
          </span>
        )}
        {last && (
          <button type="button" class="back" title={`Take back ${last.what} (u)`} onClick={() => void takeBack()}>
            Take back
          </button>
        )}
      </p>
    </header>
  );
}

/** How far down one was in each sheet. A text is always begun at the top. */
const tops = new Map<string, number>();

function Leaf({ there }: { there: boolean }) {
  const key = sheet.value === 'text' ? `text/${piece.value}` : sheet.value;
  const el = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const leaf = el.current!;
    if (width.peek() > NARROW) {
      leaf.scrollTop = tops.get(key) ?? 0;
      return;
    }
    if (leaf.closest('.desk')!.scrollTop > overThePaper()) toThePaper();
  }, [key, there]);
  return (
    <div class="leaf" ref={el} onScroll={(e) => sheet.peek() !== 'text' && tops.set(key, e.currentTarget.scrollTop)}>
      {there && width.value <= NARROW && sheet.value === 'text' && script.value && !card.value && <Below />}
      {there ? <Sheet /> : <Sorting />}
    </div>
  );
}

/** Beside the text there is no room on a phone, and a text is long: whoever begins would not find what stands under it. */
const Below = () => (
  <p class="below quiet">
    What is known of the script, and where one could begin, stands{' '}
    <button type="button" class="link" onClick={() => document.querySelector('.desk .things')?.scrollIntoView({ block: 'start' })}>
      under the text
    </button>
    .
  </p>
);

function Sorting() {
  const n = view.value?.pieces.filter((p) => p.onDesk).length ?? 0;
  return (
    <div class="sorting" role="status">
      <p>The signs are being sorted.</p>
      {n > 0 && <p class="quiet">Every sign on {n === 1 ? 'the piece' : count(n, 'piece')} is held against all the others, to see which are one and the same.</p>}
    </div>
  );
}

/** A summer may bring nothing with writing on it. */
function Nothing() {
  const told = desk.value?.evidence.words.length ?? 0;
  const worn = piece.value !== undefined;
  return (
    <article class="nothing">
      <h1>Nothing to read yet</h1>
      <p>{worn ? 'On the pieces that were found the signs are too few, or too worn, to tell them apart.' : 'No piece with writing on it has come out of the ground.'}</p>
      <p>
        {told > 0 && (
          <>
            The words that were told lie under{' '}
            <button type="button" class="link" onClick={() => open({ sheet: 'told' })}>
              Told words
            </button>
            .{' '}
          </>
        )}
        <button type="button" class="link" onClick={() => open({ sheet: 'student' })}>
          The student
        </button>{' '}
        can say where it is worth digging.
      </p>
    </article>
  );
}

function Sheet() {
  if (!script.value && (['signs', 'words', 'laws'].includes(sheet.value) || (sheet.value === 'text' && piece.value === undefined))) return <Nothing />;
  switch (sheet.value) {
    case 'text':
      return <TextSheet />;
    case 'signs':
      return <SignsSheet />;
    case 'words':
      return <WordsSheet />;
    case 'told':
      return <ToldSheet />;
    case 'laws':
      return <LawsSheet />;
    case 'order':
      return <OrderSheet />;
    case 'student':
      return <StudentSheet />;
  }
}

function Card() {
  const c = card.value;
  if (!c) return onRow.value && things.value.length > 0 ? <Along /> : <Things />;
  return (
    <>
      {width.value <= NARROW && <Handle />}
      {c.t === 'word' ? <WordPage word={c.word} /> : <SignPage type={c.type} />}
    </>
  );
}

/** Parts of the window the drawer may take. At the lowest one sees what one has in hand, and hardly more. */
const STOPS = [0.17, 0.36, 0.6, 0.88];
const drawer = signal(STOPS[2]!);

/** On a phone the card is a drawer: it is pulled up to read it, and down to see the text. Pulled down all the way it is put away. */
function Handle() {
  const [from, setFrom] = useState<number | undefined>();
  const at = (y: number): number => Math.max(0.05, Math.min(0.92, 1 - (y - (from ?? 0)) / innerHeight));
  const rest = (): void => {
    if (from === undefined) return;
    setFrom(undefined);
    if (drawer.peek() < 0.11) {
      drawer.value = STOPS[2]!;
      open({ card: undefined });
    } else drawer.value = nearest();
  };
  const nearest = (): number => [...STOPS].sort((a, b) => Math.abs(a - drawer.peek()) - Math.abs(b - drawer.peek()))[0]!;
  return (
    <div
      class="handle"
      role="separator"
      aria-orientation="horizontal"
      aria-label="Pull the card up or down"
      aria-valuenow={Math.round(100 * drawer.value)}
      tabIndex={0}
      onKeyDown={(e) => {
        const by = e.key === 'ArrowUp' ? 1 : e.key === 'ArrowDown' ? -1 : 0;
        if (by === 0) return;
        e.preventDefault();
        e.stopPropagation();
        drawer.value = STOPS[Math.max(0, Math.min(STOPS.length - 1, STOPS.indexOf(nearest()) + by))]!;
      }}
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId);
        setFrom(e.clientY - e.currentTarget.parentElement!.getBoundingClientRect().top);
      }}
      onPointerMove={(e) => from !== undefined && (drawer.value = at(e.clientY))}
      onPointerUp={rest}
      onPointerCancel={rest}
    />
  );
}

// ---------------------------------------------------------------------------------------------------------------
// Light
// ---------------------------------------------------------------------------------------------------------------

/** What lies under the hand: every sign carries its type and every word its signs. */
function point(el: Element): void {
  const sign = el.closest('[data-s]');
  const word = el.closest('[data-w]');
  const type = sign?.getAttribute('data-s');
  const key = word?.getAttribute('data-w');
  const was = pointed.peek();
  if (type == null && key == null) {
    if (was) pointed.value = undefined;
    return;
  }
  const next = { ...(type == null ? {} : { type: Number(type) }), ...(key == null ? {} : { word: key }) };
  if (was?.type !== next.type || was?.word !== next.word) pointed.value = next;
}

/** A sign in the text was touched. */
function touch(el: Element): void {
  const word = el.closest('.text [data-at]');
  const id = piece.peek();
  if (!word || id === undefined) return;
  const [block, at] = word.getAttribute('data-at')!.split('.').map(Number) as [number, number];
  take({ piece: id, block, word: at, sign: Number(el.closest('[data-i]')?.getAttribute('data-i') ?? 0) });
}

/** One rule for each thing that is lit, instead of a class on a thousand signs: nothing is drawn anew when the hand moves. */
function Light() {
  const { type, word } = lit.value;
  const at = spot.value;
  const rules: string[] = [];
  for (const t of [type, sung.value]) if (t !== undefined) rules.push(`.desk .s${t}>.ink{color:var(--lit)}`);
  if (word !== undefined) rules.push(`.desk [data-w="${word}"]>.cells{box-shadow:0 2px 0 -0.5px var(--lit)}`);
  if (at) rules.push(`.desk .text [data-at="${at.block}.${at.word}"] .c:nth-child(${at.sign + 1})>.ink,.desk .text [data-at="${at.block}.${at.word}"] .c:nth-child(${at.sign + 1})>.gone{outline:1px solid var(--ink-3);outline-offset:3px}`);
  return <style>{rules.join('')}</style>;
}
