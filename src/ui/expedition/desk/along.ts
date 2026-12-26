/**
 * What lies along the row of signs: a rhyme one has heard, or the row of another script. Which of them, where each of its beats lies,
 * and what that would make of the signs. The page and the keys both move it.
 */
import { computed, signal } from '@preact/signals';
import type { Rhyme } from '../../../speaker/types.ts';
import type { Action, ScriptView } from '../../../game/types.ts';
import type { TypeId } from '../../../desk/types.ts';
import type { Form } from '../../../tongue/types.ts';
import { desk } from '../play.ts';
import { byHeart } from '../words.tsx';
import { agreement, courseOf, given, grasp, layDown, lift, exchange, linesOf, lying, slide, typesAt, type Course, type Given, type Grip, type Laying, type Share } from './laying.ts';
import { notebook, rowsFor, script, sheet, write } from './state.ts';

export type Order = 'found' | 'often' | 'chart' | 'row';
/** How the sheet of signs is laid out. */
export const order = signal<Order>('often');

// ---------------------------------------------------------------------------------------------------------------
// Rows
// ---------------------------------------------------------------------------------------------------------------

/** The row of each script, null if nobody has written one down. The pieces are laid together in the worker: it takes up to a second. */
const courses = signal<ReadonlyMap<ScriptView, Course | null>>(new Map());
const asked = new WeakSet<ScriptView>();

/** Undefined while the pieces are being laid together. */
export const courseFor = (s: ScriptView): Course | null | undefined => courses.value.get(s);

export function layTogether(s: ScriptView): void {
  if (asked.has(s)) return;
  asked.add(s);
  void rowsFor(s.script).then((rows) => {
    const d = desk.peek();
    if (!rows || !d || !d.scripts.includes(s)) return void asked.delete(s);
    // Scripts of a desk that has changed since are not wanted any more.
    courses.value = new Map([...[...courses.peek()].filter(([x]) => d.scripts.includes(x)), [s, courseOf(d.evidence, s.texts, rows) ?? null]]);
  });
}

/** The row of the script at hand. */
export const course = computed((): Course | undefined => (script.value ? (courses.value.get(script.value) ?? undefined) : undefined));
/** Whether the row is what lies in the middle. */
export const onRow = computed((): boolean => sheet.value === 'signs' && order.value === 'row' && course.value !== undefined);

// ---------------------------------------------------------------------------------------------------------------
// Things that can be laid along it
// ---------------------------------------------------------------------------------------------------------------

export type Thing = { key: string; name: string } & ({ t: 'rhyme'; rhyme: Rhyme; lines: readonly (readonly Form[])[] } | { t: 'row'; script: ScriptView; lines: readonly (readonly TypeId[])[] });

/** What one has heard said by heart, and the rows of other scripts. */
export const things = computed((): Thing[] => {
  const d = desk.value;
  const s = script.value;
  if (!d || !s) return [];
  return [
    ...(d.evidence.rhymes ?? []).map((rhyme): Thing => ({ t: 'rhyme', key: rhyme.which, name: byHeart(rhyme.says), rhyme, lines: rhyme.lines.filter((l) => l.length > 0) })),
    ...d.scripts.flatMap((x): Thing[] => {
      const c = x === s ? undefined : courses.value.get(x);
      return c ? [{ t: 'row', key: `script-${x.script}`, name: `the row of script ${x.name}`, script: x, lines: linesOf(c).map(([a, b]) => c.signs.slice(a, b)) }] : [];
    }),
  ];
});
const picked = signal<string | undefined>(undefined);
export const thing = computed((): Thing | undefined => things.value.find((t) => t.key === picked.value) ?? things.value[0]);
export const pick = (key: string): void => void (picked.value = key);

/** Whether a sign gets the whole of a beat, or what it begins with. */
export const share = signal<Share>('whole');

const layings = signal<ReadonlyMap<string, Laying>>(new Map());
const here = computed((): string => `${script.value?.script}/${thing.value?.key}`);
export const laying = computed((): Laying | undefined => layings.value.get(here.value));

function lay(l: Laying | undefined): void {
  const next = new Map(layings.peek());
  if (l) next.set(here.peek(), l);
  else next.delete(here.peek());
  layings.value = next;
}

export const layAlong = (): void => {
  const t = thing.peek();
  if (t) lay(layDown(t.lines.map((l) => l.length)));
};
export const takeAway = (): void => lay(undefined);

const change = (f: (l: Laying) => Laying): void => {
  const l = laying.peek();
  const next = l && f(l);
  if (next && next !== l) lay(next);
};
export const hold = (grip: Grip): void => change((l) => (l.grip?.line === grip.line && l.grip.beat === grip.beat ? l : { ...l, grip }));
export const slideBy = (by: number): void => change((l) => slide(l, by, course.peek()?.signs.length ?? 0));
/** The beat in hand is brought to a place, as far as it can get there. */
export const slideTo = (place: number): void => change((l) => (l.grip ? slide(l, place - l.at[l.grip.line]![l.grip.beat]!, course.peek()?.signs.length ?? 0) : l));
export const swap = (by: 1 | -1): void => change((l) => exchange(l, by));
export const putAside = (line: number): void => change((l) => lift(l, line));

// ---------------------------------------------------------------------------------------------------------------
// What would follow
// ---------------------------------------------------------------------------------------------------------------

/** What the signs would say. Only a rhyme says something. */
export const would = computed((): Given | undefined => {
  const [c, l, t] = [course.value, laying.value, thing.value];
  return c && l && t?.t === 'rhyme' ? given(c, l, t.lines, share.value) : undefined;
});
export const agrees = computed(() => (would.value && notebook.value ? agreement(notebook.value, would.value.gets) : undefined));

/** Signs that would stand beside each other: of this script, of the other. A sign over which two lie stands beside none. */
export const beside = computed((): [TypeId, TypeId][] => {
  const [c, l, t] = [course.value, laying.value, thing.value];
  if (!c || !l || t?.t !== 'row') return [];
  return [...lying(l)].flatMap(([place, beats]): [TypeId, TypeId][] => {
    const [a] = typesAt(c, place);
    const b = beats.length === 1 ? t.lines[beats[0]!.line]![beats[0]!.beat]! : -1;
    return a === undefined || b < 0 ? [] : [[a, b]];
  });
});
/** Those of them that the notebook does not have yet. */
export const unpaired = computed((): [TypeId, TypeId][] => {
  const had = new Set((desk.value?.pairs ?? []).flatMap(([a, b]) => [`${a}/${b}`, `${b}/${a}`]));
  return beside.value.filter(([a, b]) => !had.has(`${a}/${b}`));
});

/** Values that a press would write: a pencil leaves alone what stands there in ink. */
export const unwritten = computed((): Action[] => {
  const [w, n] = [would.value, notebook.value];
  if (!w || !n) return [];
  return [...w.gets].flatMap(([type, form]): Action[] => {
    const old = n.values.get(type);
    if (old?.hand === 'ink' || (old?.value.t === 'sound' && old.value.form === form)) return [];
    return [{ t: 'value', type, value: { t: 'sound', form }, hand: 'pencil' }];
  });
});

/** Writes down what lies there: the sounds in pencil, or that the signs are the same. */
export function keep(): void {
  if (thing.peek()?.t === 'row') {
    const pairs = unpaired.peek();
    if (pairs.length > 0) void write('what was laid sign by sign', [{ t: 'pair', pairs }]);
  } else if (unwritten.peek().length > 0) void write('what was laid under the signs', unwritten.peek());
}

// ---------------------------------------------------------------------------------------------------------------
// Keys
// ---------------------------------------------------------------------------------------------------------------

/** Left and right slide what is in hand, up and down take the line before or behind. With shift the hand moves along the line, or the lines change places. */
export function keyed(e: KeyboardEvent): boolean {
  if (!onRow.peek() || !laying.peek()) return false;
  const back = e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 1;
  switch (e.key) {
    case 'ArrowLeft':
    case 'ArrowRight':
      if (e.shiftKey) change((l) => grasp(l, { beat: back }));
      else slideBy(back);
      return true;
    case 'ArrowUp':
    case 'ArrowDown':
      if (e.shiftKey) swap(back);
      else change((l) => grasp(l, { line: back }));
      return true;
    case 'Enter':
      if (e.target instanceof Element && e.target.closest('button, a')) return false;
      keep();
      return true;
    default:
      return false;
  }
}
