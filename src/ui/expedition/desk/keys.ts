/** The hands on the keys: arrows walk through signs and words, a letter begins a value, `u` takes back. */
import { desk } from '../play.ts';
import { keyed } from './along.ts';
import { beside, take } from './object.tsx';
import { card, open, piece, sheet, spot, takeBack, type Spot } from './state.ts';
import { walk } from './text.tsx';

const writing = (el: EventTarget | null): boolean => el instanceof HTMLElement && (el.matches('input:not([type=checkbox]):not([type=radio]), textarea, select') || el.isContentEditable);

function step(key: string): boolean {
  const d = desk.peek();
  const id = piece.peek();
  if (!d || id === undefined || sheet.peek() !== 'text') return false;
  const all = walk(d, id);
  if (all.length === 0) return false;
  const now = spot.peek();
  const i = now ? all.findIndex((x) => x.block === now.block && x.word === now.word && x.sign === now.sign) : -1;
  let to: Spot | undefined;
  if (i < 0) to = all[0];
  else {
    const here = all[i]!;
    const line = (x: (typeof all)[number]): string => `${x.block}/${x.line}`;
    if (key === 'ArrowRight') to = all[i + 1];
    else if (key === 'ArrowLeft') to = all[i - 1];
    else {
      // Up and down go to the sign that stands above or below on the page.
      const down = key === 'ArrowDown';
      const lines = [...new Set(all.map(line))];
      const other = lines[lines.indexOf(line(here)) + (down ? 1 : -1)];
      if (other !== undefined) {
        const x = placeOnPage(here);
        const there = all.filter((y) => line(y) === other);
        to = there.reduce((a, b) => (Math.abs(placeOnPage(b) - x) < Math.abs(placeOnPage(a) - x) ? b : a));
      }
    }
  }
  if (!to) return true;
  const { block, word, sign } = to;
  spot.value = { piece: id, block, word, sign };
  // Whoever has a card in hand walks with it: the card follows the word.
  if (card.peek()?.t === 'word') take({ piece: id, block, word, sign }, true);
  elementOf(to)?.scrollIntoView({ block: 'nearest', behavior: 'instant' });
  return true;
}

const elementOf = (x: Pick<Spot, 'block' | 'word' | 'sign'>): Element | null => document.querySelector(`.text [data-at="${x.block}.${x.word}"] [data-i="${x.sign}"]`);
const placeOnPage = (x: Pick<Spot, 'block' | 'word' | 'sign'>): number => {
  const r = elementOf(x)?.getBoundingClientRect();
  return r ? r.left + r.width / 2 : 0;
};

/** A field for the value of what is in hand, if the card shows one. */
const field = (): HTMLInputElement | undefined => {
  const all = [...document.querySelectorAll<HTMLInputElement>('.in-hand input[data-value]')];
  const at = spot.peek();
  return all[card.peek()?.t === 'word' ? (at?.sign ?? 0) : 0] ?? all[0];
};

function hit(e: KeyboardEvent): void {
  if (e.defaultPrevented || e.isComposing) return;
  if ((e.ctrlKey || e.metaKey) && e.key === 'z' && !writing(e.target)) {
    e.preventDefault();
    void takeBack();
    return;
  }
  if (e.ctrlKey || e.metaKey || e.altKey || writing(e.target)) return;
  const el = e.target instanceof Element ? e.target : null;
  // The object turns its own lamp with the arrows.
  if (el?.closest('canvas')) return;
  if (keyed(e)) {
    e.preventDefault();
    return;
  }
  if (e.key.startsWith('Arrow') && !e.shiftKey) {
    if (step(e.key)) e.preventDefault();
    return;
  }
  if (e.key === 'PageDown' || e.key === 'PageUp') {
    const to = sheet.peek() === 'text' ? beside(e.key === 'PageDown' ? 1 : -1) : undefined;
    if (to === undefined) return;
    e.preventDefault();
    spot.value = undefined;
    open({ piece: to });
    return;
  }
  if (e.key === 'Escape') {
    if (card.peek()) open({ card: undefined });
    return;
  }
  if (e.key === 'Enter') {
    if (el?.closest('button, a')) return;
    const at = spot.peek();
    if (!at) return;
    e.preventDefault();
    if (card.peek()) field()?.focus();
    else take(at, true);
    return;
  }
  if (e.key === 'u') {
    e.preventDefault();
    void takeBack();
    return;
  }
  if (e.key === 'i') {
    const ink = document.querySelector<HTMLButtonElement>('.in-hand button[data-ink]:not([disabled])');
    if (ink) {
      e.preventDefault();
      ink.click();
    }
    return;
  }
  // Any other letter is the beginning of a value.
  if (/^[\p{L}\p{N}|]$/u.test(e.key) && card.peek()) {
    const f = field();
    if (!f) return;
    e.preventDefault();
    f.focus();
    f.value = e.key;
    f.dispatchEvent(new Event('input', { bubbles: true }));
  }
}

export function listen(): () => void {
  window.addEventListener('keydown', hit);
  return () => window.removeEventListener('keydown', hit);
}
