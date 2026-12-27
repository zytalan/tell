/** The line above every page of the expedition: when it is, what there is to go to, what money there is, and the way on. */
import { signal } from '@preact/signals';
import { useLayoutEffect, useRef } from 'preact/hooks';
import type { Season, View } from '../../game/types.ts';
import { standing } from '../../worker/play/standing.ts';
import { address, format, go, type Digging, type DigPlace } from '../router.ts';
import { learnt, unread } from './house/read.ts';
import { act, busy, late, view } from './play.ts';
import { turning, type Turning } from './turning.ts';
import { count, inWords } from './words.tsx';

/** Places in which something happened that the player has not seen. */
export const unseen = signal<ReadonlySet<DigPlace>>(new Set());
/** The page between two seasons, while it lies on top. */
export const page = signal<(Turning & { season: Season }) | undefined>(undefined);
/** Why the last thing that was tried from this line could not be done. */
const refused = signal('');

const HOME: Record<Season, DigPlace> = { summer: 'country', autumn: 'desk', winter: 'house', spring: 'letters', answers: 'end', over: 'end' };
/** Where a season begins. */
export const homeOf = (season: Season): DigPlace => HOME[season];

/** Names of the places. On a narrow page they go without their article, so that all of them stand in one line. */
const NAMES: Record<DigPlace, readonly [article: string, name: string]> = { country: ['The ', 'country'], mound: ['', ''], desk: ['The ', 'desk'], house: ['The ', 'house'], letters: ['', 'Letters'], questions: ['The ', 'questions'], end: ['The ', 'end'] };
/** At the end the time is called "The end" as well, and stands beside the places. */
const named = (p: DigPlace, season: Season): readonly [article: string, name: string] => (p === 'end' && season === 'over' ? ['', 'What was'] : NAMES[p]);

/** What there is to go to now. A desk without pieces, a house nobody was asked into and an empty letter box are not there yet. */
export function placesNow(v: View): DigPlace[] {
  if (v.season === 'over') return ['end', 'country', 'desk', 'house', 'letters'];
  const out: DigPlace[] = ['country'];
  if (v.season !== 'summer' || v.pieces.some((p) => p.onDesk)) out.push('desk');
  if (v.season === 'winter' || v.speaker.evenings.length > 0) out.push('house');
  if (v.season === 'spring' || v.letters.length > 0) out.push('letters');
  out.push(v.season === 'answers' ? 'end' : 'questions');
  return out;
}

export function visit(place: DigPlace): void {
  if (!unseen.peek().has(place)) return;
  unseen.value = new Set([...unseen.peek()].filter((p) => p !== place));
}

/** The step that is being taken, in words, for a step that takes a while. */
const under = signal('');

function meanwhile(v: View, action: 'week' | 'next' | 'finish' | 'close'): string {
  if (action === 'week') return 'The week goes by';
  if (action === 'close') return 'The answers are laid beside what was';
  switch (v.season) {
    case 'summer':
      return 'The teams are packing up';
    case 'autumn':
      return learnt(v) ? 'The winter goes by' : 'You are on the road';
    case 'winter':
      return 'The winter goes by';
    default:
      return 'The post is being opened';
  }
}

/** Do something that moves time, and lay the page between the seasons on top if one has gone. */
export async function pass(action: { t: 'week' } | { t: 'next' } | { t: 'finish' } | { t: 'close' }): Promise<void> {
  refused.value = '';
  under.value = meanwhile(view.peek()!, action.t);
  const from = document.activeElement;
  const out = await act(action);
  under.value = '';
  // While the week goes by the button cannot be pressed, and loses the focus for it: whoever plays with keys presses it again.
  requestAnimationFrame(() => {
    if (document.activeElement === document.body && from instanceof HTMLElement && from.isConnected && page.peek() === undefined) from.focus({ preventScroll: true });
  });
  if (!out.ok) {
    refused.value = out.why;
    return;
  }
  const v = view.peek()!;
  const to = out.news.flatMap((n) => (n.t === 'season' ? [n.season] : [])).at(-1);
  const fresh = new Set(unseen.peek());
  for (const n of out.news) if (n.t === 'letter') fresh.add('letters');
  unseen.value = fresh;
  if (to) page.value = { ...turning(v, to), season: to };
}

/** Whether there are evenings left that would go by with the winter. That nobody will open is known only when somebody has stood there. */
const eveningsLeft = (v: View): boolean => v.evening < v.evenings && !learnt(v);

/** The step forward, by its season. The second is there where one may also break off. */
function steps(v: View): { on: string; do: Parameters<typeof pass>[0]; less?: boolean }[] {
  switch (v.season) {
    case 'summer':
      return v.money <= 0 || v.spending > v.money ? [{ on: 'Pack up for the autumn', do: { t: 'next' } }] : [{ on: 'Let a week pass', do: { t: 'week' } }, { on: 'Pack up for the autumn', do: { t: 'next' } }];
    case 'autumn':
      return [{ on: v.speaker.here ? 'Go to the house' : 'Let the winter pass', do: { t: 'next' } }];
    case 'winter':
      return [{ on: eveningsLeft(v) ? 'Let the winter pass' : 'Wait for the spring', do: { t: 'next' }, less: eveningsLeft(v) }];
    case 'spring':
      return [{ on: 'Open the post', do: { t: 'next' } }, ...(v.may.finish === true ? [{ on: 'Write that it is over', do: { t: 'finish' } } as const] : [])];
    case 'answers':
      // This is where the way on has been for ten years: whoever presses it out of habit must not end the game on the first question.
      return v.questions.every((q) => q.chances) ? [{ on: 'Hand in the answers', do: { t: 'close' } }] : [];
    case 'over':
      return [];
  }
}

/** "9 team-weeks left, one team is waiting": what is there to be spent, and who spends none of it. In autumn the student may cost some of what is left. */
function Purse({ v }: { v: View }) {
  if (v.season !== 'summer' && !(v.season === 'autumn' && v.money > 0)) return null;
  const idle = v.season === 'summer' ? v.teams.filter((t) => t.state === 'waiting').length : 0;
  const who = idle < v.teams.length ? `${count(idle, 'team')} ${idle === 1 ? 'is' : 'are'}` : v.teams.length === 1 ? 'the team is' : `all ${inWords(idle)} teams are`;
  return (
    <p class="purse quiet">
      {v.money} team-{v.money === 1 ? 'week' : 'weeks'} left
      {idle > 0 ? <span class="rest">, {who} waiting</span> : v.season === 'summer' && v.money > 0 && v.spending > v.money && <span class="rest">, for {inWords(v.spending)} teams</span>}
    </p>
  );
}

/**
 * When it is. The engine knows one evening earlier than the player that nobody will open: until then nothing here says so. And an
 * evening lasts until it has been read.
 */
export const whenIs = (v: View): string => standing({ ...v, evening: unread(v) === undefined ? v.evening : v.evening - 1, speaker: { here: !learnt(v) } });

export function Frame({ v }: { v: View }) {
  const a = address.value as Digging;
  const here = a.place === 'mound' ? 'country' : a.place;
  const [first, second] = steps(v);
  const waits = late.value && under.value !== '';
  const to = (place: DigPlace): string => format({ page: 'dig', seed: a.seed, place, ...(a.game === undefined ? {} : { game: a.game }) });
  // On a phone the line has two rows or three, and what lies over the page there begins under it.
  const line = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    const el = line.current!;
    const watch = new ResizeObserver(() => el.parentElement?.style.setProperty('--line', `${el.offsetHeight}px`));
    watch.observe(el);
    return () => watch.disconnect();
  }, []);
  return (
    <header class="line" ref={line}>
      <p class="when">
        <a href="#/" title="To the first page. The game is kept.">
          {whenIs(v)}
        </a>
        {learnt(v) && <span class="spoken-now">Languages spoken: 0</span>}
      </p>
      <nav aria-label="Places">
        {placesNow(v).map((p) => (
          <a key={p} href={to(p)} aria-current={p === here ? 'page' : undefined} class={unseen.value.has(p) ? 'new' : undefined}>
            <span class="the">{named(p, v.season)[0]}</span>
            {named(p, v.season)[1]}
          </a>
        ))}
      </nav>
      <Purse v={v} />
      <div class="on">
        {refused.value && <span class="refused" role="alert">{refused.value}</span>}
        {second && !waits && (
          <button type="button" class="less" disabled={busy.value} onClick={() => void pass(second.do)}>
            {second.on}
          </button>
        )}
        {first && (
          <button type="button" class={`${first.less ? 'less' : 'step'}${waits ? ' meanwhile' : ''}`} disabled={busy.value} onClick={() => void pass(first.do)}>
            {waits ? under.value : first.on}
          </button>
        )}
      </div>
    </header>
  );
}

const focused = (el: HTMLElement | null): void => el?.focus({ preventScroll: true });

/** The season turns: a page with nothing on it but what happened. */
export function Between() {
  const p = page.value;
  if (!p) return null;
  const on = (place: DigPlace): void => {
    const a = address.peek();
    page.value = undefined;
    if (a.page === 'dig') go({ page: 'dig', seed: a.seed, place, ...(a.game === undefined ? {} : { game: a.game }) });
  };
  const home = homeOf(p.season);
  return (
    <section class="between" role="dialog" aria-label={p.head} onClick={() => on(p.post ? 'letters' : home)}>
      <div>
        <h1>{p.head}</h1>
        {p.text.map((t) => (
          <p key={t}>{t}</p>
        ))}
        <p class="ways-on">
          {p.post && (
            <button type="button" ref={focused} onClick={(e) => (e.stopPropagation(), on('letters'))}>
              {p.post}
            </button>
          )}
          <button type="button" class={p.post ? 'less' : undefined} ref={p.post ? undefined : focused} onClick={(e) => (e.stopPropagation(), on(home))}>
            {p.on}
          </button>
        </p>
      </div>
    </section>
  );
}
