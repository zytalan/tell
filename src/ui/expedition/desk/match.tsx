/**
 * Words one was told under a word of the texts, and what would follow if they were the same. Pointing at a word tries it, on the
 * whole desk and before anything is written; a click holds it; the pencil and the ink are at the foot of the card.
 */
import { batch, computed, signal } from '@preact/signals';
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { english } from '../../../desk/plain.ts';
import type { Hand, TypeId, Weight } from '../../../desk/types.ts';
import { bare, nameCase, scholar } from '../../../tongue/phon/index.ts';
import type { Form } from '../../../tongue/types.ts';
import { Hear } from '../../parts/hear.tsx';
import { desk } from '../play.ts';
import { count, nameOf, upper } from '../words.tsx';
import { view } from '../play.ts';
import { typesOf } from './corpus.ts';
import { Prose, Sign } from './glyphs.tsx';
import { follow, illLaid, type Candidate, type Consequence } from './reading.ts';
import { FEW, inWeight, Scale } from './scale.tsx';
import { corpus, equate, notebook, open, script, shown, trial, tried, tryOut, typeName, withTried } from './state.ts';

/** The word under the pointer, and the one that was taken hold of. */
export interface Hold {
  word: string;
  c: Candidate;
}
const over = signal<Hold | undefined>(undefined);
export const held = signal<Hold | undefined>(undefined);
export const trying = computed((): Hold | undefined => over.value ?? held.value);

function lay(): void {
  const x = trying.peek();
  if (!x) {
    trial.value = undefined;
    tried.value = undefined;
    return;
  }
  const sounds = new Map<TypeId, Form>();
  typesOf(x.word).forEach((t, i) => {
    const f = x.c.cut[i];
    if (f !== undefined && f !== '' && !sounds.has(t)) sounds.set(t, bare(f));
  });
  trial.value = { word: x.word, ...(x.c.known === undefined ? {} : { known: x.c.known }), ...(x.c.mound === undefined ? {} : { mound: x.c.mound }) };
  tried.value = sounds;
}

export const same = (a: Hold | undefined, b: Hold | undefined): boolean => a?.word === b?.word && a?.c.known === b?.c.known && a?.c.mound === b?.c.mound;

/** So high is the panel of what would follow, at the foot of the card: above it something of the list must be left, on a phone as well. */
const panel = (card: Element | null = document.querySelector('.word-card')): number => Math.round(Math.min(330, Math.max(170, 0.39 * (card?.clientHeight ?? innerHeight))));
/**
 * Whether the panel would lie over the word that is pointed at. Then it comes only when one takes hold of the word: one that is
 * covered as soon as the pointer comes near cannot be clicked at all.
 */
const under = signal(false);
export const panelOpen = computed((): boolean => trying.value !== undefined && !(under.value && held.value === undefined));

export function pointAt(x: Hold | undefined, row?: Element): void {
  const card = row?.closest('.word-card');
  batch(() => {
    under.value = !!row && !!card && row.getBoundingClientRect().bottom > card.getBoundingClientRect().bottom - panel(card);
    over.value = x;
    lay();
  });
}
export function hold(x: Hold | undefined): void {
  batch(() => {
    held.value = x;
    over.value = undefined;
    lay();
  });
}
export function writeHeld(hand: Hand): void {
  const x = held.peek() ?? over.peek();
  if (!x) return;
  batch(() => {
    held.value = undefined;
    over.value = undefined;
    void equate(x.word, { ...(x.c.known === undefined ? {} : { known: x.c.known }), ...(x.c.mound === undefined ? {} : { mound: x.c.mound }) }, x.c.cut, hand);
  });
}

/** Where the mouse was pressed last. What the page then moves under a mouse that lies still has not been pointed at. */
let pressed: { x: number; y: number } | undefined;
if (typeof window !== 'undefined') window.addEventListener('pointerdown', (e) => void (pressed = { x: e.clientX, y: e.clientY }), true);
const pointing = (e: PointerEvent): boolean => {
  if (e.pointerType !== 'mouse') return false;
  if (pressed && Math.hypot(e.clientX - pressed.x, e.clientY - pressed.y) < 3) return false;
  pressed = undefined;
  return true;
};

/** Who told it. */
export function toldBy(c: Pick<Candidate, 'source'>): string {
  return c.source === undefined ? 'the name of the mound today' : (desk.peek()?.evidence.sources[c.source]?.title ?? '');
}

/** One word of the lists, cut into as many pieces as there are signs, each piece under its sign. */
export function Laid({ word, c, written, plain }: { word: string; c: Candidate; written?: boolean; plain?: boolean }) {
  const x: Hold = { word, c };
  const on = same(held.value, x);
  const el = useRef<HTMLLIElement>(null);
  // The panel below takes room from the list: what one took hold of, or came to with the keys, stays in sight.
  const inSight = (): void => el.current?.scrollIntoView({ block: 'nearest' });
  useEffect(() => void (on && inSight()), [on]);
  return (
    <li ref={el} class={`laid${on ? ' held' : ''}${written ? ' written-down' : ''}${illLaid(c) ? ' ill' : ''}`}>
      <button
        type="button"
        aria-pressed={on}
        onPointerMove={(e) => pointing(e) && !same(over.peek(), x) && pointAt(x, e.currentTarget)}
        onPointerLeave={(e) => e.pointerType === 'mouse' && pointAt(undefined)}
        onFocus={(e) => {
          if (!(e.currentTarget as HTMLElement).matches(':focus-visible')) return;
          pointAt(x);
          requestAnimationFrame(inSight);
        }}
        onBlur={() => pointAt(undefined)}
        onClick={() => (on ? writeHeld('pencil') : hold(x))}
      >
        <span class="under-signs">
          {c.cut.map((f, i) => (
            <span key={i} class={c.fits[i]}>
              {f === undefined ? '\u2013' : scholar(f)}
            </span>
          ))}
        </span>
        <span class="whole">
          <span>
            <i class="ipa">{c.mound === undefined ? scholar(c.form) : nameCase(c.form)}</i>
            {c.means !== undefined && !plain && <span class="means"> ‘{[c.means, ...(c.also ?? [])].map(english).join(', ')}’</span>}
          </span>
          <small>{toldBy(c)}</small>
        </span>
      </button>
      <Hear say={[c.form]} what={scholar(c.form)} />
    </li>
  );
}

/** Another word, as it would then read, and what one knows that sounds like it. */
export function Echo({ word, sounds, times, like }: { word: string; sounds: readonly (Form | null)[]; times: number; like?: { known?: number | undefined; mound?: number | undefined } | undefined }) {
  const d = desk.value!;
  const fresh = tried.value;
  const types = typesOf(word);
  const k = like?.known === undefined ? undefined : d.evidence.words[like.known];
  const m = like?.mound === undefined ? undefined : view.value?.mounds[like.mound];
  return (
    <li>
      <button type="button" class="echo" data-w={word} title={`${times === 1 ? 'Once' : `${times} times`} in the texts`} onClick={() => open({ card: { t: 'word', word } })}>
        <span class="cells">
          {types.map((t, i) => (
            <span key={i} class={`c s${t}`}>
              <Sign type={t} size={19} />
            </span>
          ))}
        </span>
        <span class="ipa">
          {sounds.map((s, i) => (
            <span key={i} class={s === null ? 'none' : fresh?.has(types[i]!) ? 'trial' : undefined}>
              {s === null ? '·' : scholar(s)}
            </span>
          ))}
        </span>
        <span class="like">
          {k ? (
            <>
              <i class="ipa">{scholar(k.form)}</i> <span class="means">‘{english(k.means)}’</span>
            </>
          ) : (
            m && <i class="ipa">{nameOf(m)}</i>
          )}
        </span>
      </button>
    </li>
  );
}

/** What would follow from the word that is being tried. */
export function Follows() {
  const x = trying.value;
  const d = desk.value;
  const c = corpus.value;
  const s = script.value;
  const n = notebook.value;
  const f = useMemo((): Consequence | undefined => (x && d && c && n ? follow(c, d.evidence, n, shown.peek(), { word: x.word, ...(x.c.known === undefined ? {} : { known: x.c.known }), ...(x.c.mound === undefined ? {} : { mound: x.c.mound }) }, typeName) : undefined), [x, d, c, n]);
  const [w, setW] = useState<{ x: Hold; w: Weight } | undefined>();
  useEffect(() => {
    if (!x || !n || !s) return undefined;
    let here = true;
    const t = setTimeout(() => void tryOut(s.script, withTried(n, tried.peek() ?? new Map())).then((y) => here && y && setW({ x, w: y })), 90);
    return () => {
      here = false;
      clearTimeout(t);
    };
  }, [x, n, s]);
  if (!x || !f || !c || !s) return null;
  const was = s.weights.find((y) => y.what === w?.w.what)?.found;
  const on = held.value !== undefined && same(held.value, x);
  return (
    <div class="follows" aria-live="polite" style={{ height: `${panel()}px` }}>
      <div class="so">
        <p>
          {f.fresh === 0 ? 'No sign gets a new sound' : `${upper(count(f.fresh, 'sign'))} ${f.fresh === 1 ? 'gets' : 'get'} a sound`}
          {f.open > 0 ? `, and ${count(f.open, 'other word')} can be read to the end.` : '.'}
        </p>
        {f.against.map((t) => (
          <p key={t} class="against">
            <Prose text={`${upper(t)}.`} size={16} />
          </p>
        ))}
        {f.for.filter((t) => !t.includes('would sound like')).map((t) => (
          <p key={t}>
            <Prose text={`${upper(t)}.`} size={16} />
          </p>
        ))}
        {f.best.length > 0 && (
          <ul class="echoes">
            {f.best.map((o) => (
              <Echo key={o.word} word={o.word} sounds={o.sounds} times={o.count} like={o.like} />
            ))}
          </ul>
        )}
        {w && w.w.of >= FEW && (
          <div class={`weighed${w.x === x ? '' : ' late'}`}>
            <p>{inWeight(w.w)}</p>
            <Scale w={w.w} was={was} />
          </div>
        )}
      </div>
      <p class="hands-on">
        <button type="button" class="step" onClick={() => writeHeld('pencil')}>
          Pencil it in
        </button>
        <button type="button" class="step" data-ink onClick={() => writeHeld('ink')}>
          Ink it
        </button>
        {on && (
          <button type="button" class="less" onClick={() => hold(undefined)}>
            Let go
          </button>
        )}
      </p>
    </div>
  );
}
