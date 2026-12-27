/**
 * The river of languages in the place of the globe: all of them against all the years, and what the hand comes upon. The
 * ruler under it shows the same stretch of years, and its year is that of the globe.
 */
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import type { FilmModel } from '../../worker/queries/atlas.ts';
import type { TreeModel } from '../../worker/queries/tree.ts';
import { speakers } from '../../view/tree/layout.ts';
import { RiverView, type Hand, type Inset, type Rgb, type Sight } from '../../view/tree/view.ts';
import { useAsk } from '../client.ts';
import { accentOf } from '../accent.ts';
import { spaced, yearText } from '../numbers.ts';
import { address, amend, go, toSheet } from '../router.ts';
import { night } from '../settings.ts';
import { back, stretch, year } from './state.ts';
import { pigmentsOf } from './swatches.ts';

const DAY = { paper: [226, 231, 224], ink: [28, 34, 32], soft: [76, 88, 82] } as const satisfies Record<string, Rgb>;
const NIGHT = { paper: [22, 27, 25], ink: [211, 219, 211], soft: [163, 176, 167] } as const satisfies Record<string, Rgb>;

const MEANING = 'water';

/** What is kept free around the river: on its left the families are named, on its right the last language. */
function margins(sheeted: boolean): Inset {
  if (window.innerWidth <= 760) return { left: 18, right: 18, top: 104, bottom: sheeted ? window.innerHeight * 0.46 : 112, spare: 0 };
  const sheet = window.innerWidth <= 1100 ? 440 : 520;
  // Beside a sheet every pixel is needed for the river itself.
  return sheeted ? { left: 190, right: sheet + 12, top: 104, bottom: 22, spare: 84 } : { left: 190, right: 18, top: 104, bottom: 22, spare: 164 };
}

export function River({ film, sheeted }: { film: FilmModel; sheeted: boolean }) {
  const host = useRef<HTMLDivElement>(null);
  const [view, setView] = useState<RiverView>();
  const [hand, setHand] = useState<Hand>();
  const [sight, setSight] = useState<Sight>();
  const [pigments, setPigments] = useState<Rgb[]>();
  const { value: m, error } = useAsk('tree', {});
  const a = address.value;
  const say = (a.page === 'observe' ? a.say : undefined) ?? MEANING;
  const { value: said } = useAsk('said', { concept: say });
  const dark = night();
  const y = year.value;
  const chosen = a.page === 'observe' && a.sheet?.kind === 'language' ? a.sheet.id : -1;
  const ready = m !== undefined && pigments !== undefined;

  useEffect(() => {
    const v = new RiverView(host.current!);
    v.onhand = setHand;
    v.onsight = setSight;
    v.onpick = (at) => {
      const now = address.peek();
      if (at && now.page === 'observe') go(toSheet(now, 'language', at.id, Math.round(at.year)));
    };
    setView(v);
    if (import.meta.env.DEV) Object.assign(window, { river: v });
    return () => {
      v.dispose();
      stretch.value = undefined;
    };
  }, []);

  useEffect(() => {
    if (!m) return undefined;
    let here = true;
    void pigmentsOf(film, m, dark).then((p) => here && setPigments(p));
    return () => {
      here = false;
    };
  }, [film, m, dark]);
  useEffect(() => {
    if (pigments) view?.setDress({ ...(dark ? NIGHT : DAY), accent: accentOf(film.pigment).rgb[dark ? 'night' : 'day'], night: dark, pigments });
  }, [view, pigments]);
  useEffect(() => {
    if (ready) view?.setModel(m);
  }, [view, m, ready]);
  useEffect(() => view?.setYear(y), [view, y, m]);
  useEffect(() => view?.setSaid(said), [view, said]);
  useEffect(() => {
    view?.setChosen(chosen);
    if (ready && chosen >= 0) view?.look(chosen, y);
  }, [view, m, chosen, ready]);

  useEffect(() => {
    if (!view) return undefined;
    const measure = (): void => view.setInset(margins(sheeted), true);
    measure();
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, [view, sheeted]);
  // The ruler lies under the river with the same years in the same places.
  useEffect(() => {
    if (sight) stretch.value = sight;
  }, [sight]);
  const close = (sight?.zoom ?? 1) > 1.01;
  // Whoever has not touched the river yet is told once what it is and what it answers to.
  const [touched, setTouched] = useState(false);
  useEffect(() => {
    if (hand || sheeted) setTouched(true);
  }, [hand, sheeted]);
  useEffect(() => {
    back.value = close ? () => view?.whole() : undefined;
    return () => {
      back.value = undefined;
    };
  }, [view, close]);

  return (
    <div class="river">
      <div ref={host} class="water" tabIndex={0} role="application" aria-label="The river of languages. The arrow keys move the hand from language to language and from year to year, Enter opens the sheet, plus and minus bring it closer." />
      {error ? <p class="wait">The river could not be drawn. {error.message.split('\n')[0]}</p> : !ready ? <p class="wait">Following every language through the years</p> : null}
      {ready && sight && <Legend sight={sight} />}
      {ready && sight && !touched && (
        <p class="under lettering">
          Each band is a language. Point at one to see how its word for {said ? said.text : 'one thing'} changed, or click it to read about it
        </p>
      )}
      {ready && hand && <Slip m={m} hand={hand} said={said?.forms[hand.id]} say={said?.text ?? ''} />}
      <p class="unseen" role="status">
        {ready && hand ? telling(m, hand, said?.forms[hand.id], said?.text ?? '') : ''}
      </p>
    </div>
  );
}

/** What the lines mean, and a bar to measure the breadth of a stream by. */
function Legend({ sight }: { sight: Sight }) {
  const heads = [10e6, 5e6, 2e6, 1e6, 500e3, 200e3, 100e3, 50e3, 20e3].find((n) => (n / 1e6) * sight.million <= 17) ?? 20e3;
  const high = Math.max(2, (heads / 1e6) * sight.million);
  const line = { stroke: 'var(--ink-2)', 'stroke-width': 1, fill: 'none' } as const;
  return (
    <ul class="key lettering" aria-label="Key">
      <li>
        <svg width="26" height="18" aria-hidden="true">
          <rect x="0" y={9 - high / 2} width="26" height={high} fill="var(--rule)" />
          <path d={`M0 ${9 - high / 2}H26M0 ${9 + high / 2}H26`} {...line} stroke-width="0.7" />
        </svg>
        {heads >= 1e6 ? `${heads / 1e6} million speakers` : `${spaced(heads)} speakers`}
      </li>
      <li>
        <svg width="26" height="14" aria-hidden="true">
          <rect x="0" y="3" width="26" height="8" fill="var(--rule)" />
          <path d="M5 7H26" stroke="var(--ink)" stroke-width="1.2" />
        </svg>
        written
      </li>
      <li>
        <svg width="26" height="14" aria-hidden="true">
          <path d="M0 11H26M4 1C8 7 12 11 20 11" {...line} />
        </svg>
        words borrowed
      </li>
      <li>
        <svg width="26" height="14" aria-hidden="true">
          <path d="M0 7H20M20 3.5V10.5" {...line} />
        </svg>
        fell silent
      </li>
      <li>
        <svg width="26" height="14" aria-hidden="true">
          <path d="M0 7H20" {...line} />
          <circle cx="20" cy="7" r="1.7" fill="var(--ink-2)" />
        </svg>
        given up for another
      </li>
    </ul>
  );
}

type Forms = [year: number, form: string, other: boolean][];

const formIn = (forms: Forms | undefined, y: number): string => forms?.findLast(([from]) => from <= y)?.[1] ?? '';

/** Nobody counted them to a head: two figures. */
function roughly(n: number): string {
  if (n >= 995_000) return `${(n / 1e6).toFixed(1).replace(/\.0$/, '')} million`;
  let unit = 1;
  while (n / unit >= 100) unit *= 10;
  return spaced(Math.round(n / unit) * unit);
}

function crowd(m: TreeModel, id: number, y: number): string {
  const l = m.lects[id]!;
  if (id === m.last && y >= m.present) return 'one speaker';
  if (y < 0) return 'nobody counted them yet';
  if (y > m.counted || l.heads.length === 0) return 'nobody counts them any more';
  return `about ${roughly(speakers(l, m.step, y))} speakers`;
}

function telling(m: TreeModel, hand: Hand, forms: Forms | undefined, say: string): string {
  const l = m.lects[hand.id]!;
  const y = Math.round(hand.year);
  const form = formIn(forms, y);
  return `${l.name}, ${yearText(l.born)} to ${yearText(l.died)}. ${yearText(y)}: ${crowd(m, hand.id, y)}.${form ? ` ${say}: ${form}` : ''}`;
}

/** What the hand has come upon, beside it: to the left, for to the right stand the words of the others. */
function Slip({ m, hand, said, say }: { m: TreeModel; hand: Hand; said: Forms | undefined; say: string }) {
  const l = m.lects[hand.id]!;
  const y = Math.round(hand.year);
  const form = formIn(said, y);
  const ref = useRef<HTMLDivElement>(null);
  const [at, setAt] = useState({ left: 0, top: 0 });
  useLayoutEffect(() => {
    const el = ref.current!;
    const [w, h] = [el.offsetWidth, el.offsetHeight];
    const { clientWidth: wide, clientHeight: high } = el.parentElement!;
    // On the side of its stream that is farther from the middle: on the other the line runs from which the language came.
    const above = hand.y < high / 2;
    const left = hand.x - 16 - w >= 8 ? hand.x - 16 - w : Math.min(wide - w - 8, hand.x + 96);
    const top = above ? hand.y - 24 - h : hand.y + 24;
    setAt({ left: Math.max(8, left), top: Math.max(8, Math.min(high - h - 8, top)) });
  }, [hand.x, hand.y, form]);
  return (
    <div ref={ref} class="slip-of-paper" style={{ left: `${at.left}px`, top: `${at.top}px` }} aria-hidden="true">
      <p class="who">{l.name}</p>
      <p class="lettering">
        {yearText(l.born)} to {yearText(l.died)}
      </p>
      <p class="lettering">
        {yearText(y)}: {crowd(m, hand.id, y)}
      </p>
      {form && (
        <p class="form">
          {say} <i class="word">{form}</i>
        </p>
      )}
    </div>
  );
}

/** The meaning whose words are shown. */
export function Meaning() {
  const { value: m } = useAsk('tree', {});
  const a = address.value;
  const say = (a.page === 'observe' ? a.say : undefined) ?? MEANING;
  const { value: said } = useAsk('said', { concept: say });
  if (!m) return null;
  return (
    <label class="meaning">
      The word for{' '}
      <select value={say} onChange={(e) => amend({ say: e.currentTarget.value })}>
        {/* Whoever comes from the register may have brought any other meaning along. */}
        {!m.core.some((c) => c.id === say) && <option value={say}>{said?.text ?? say}</option>}
        {m.core.map((c) => (
          <option key={c.id} value={c.id}>
            {c.text}
          </option>
        ))}
      </select>
    </label>
  );
}
