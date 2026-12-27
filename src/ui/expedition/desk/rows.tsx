/**
 * The signs as pupils learnt them: line by line, put together from all pieces on which somebody wrote them down. What one has heard
 * said by heart lies beside it line under line, and can be laid under the signs and slid along them.
 */
import { computed } from '@preact/signals';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import type { TypeId } from '../../../desk/types.ts';
import type { ScriptView } from '../../../game/types.ts';
import { scholar } from '../../../tongue/phon/index.ts';
import type { Form } from '../../../tongue/types.ts';
import { calm } from '../../settings.ts';
import { chant } from '../house/voice.ts';
import { view } from '../play.ts';
import { saying } from '../../parts/hear.tsx';
import { underLamp as large } from '../photograph.tsx';
import { count, inWords, pieceName, upper } from '../words.tsx';
import { agrees, beside, course, hold, keep, layAlong, laying, pick, putAside, share, slideBy, slideTo, swap, takeAway, thing, things, unpaired, unwritten, would, type Thing } from './along.ts';
import type { Appearing } from './ear.ts';
import { Sign } from './glyphs.tsx';
import { headOf, linesOf, lying, type Course, type Grip, type Laying } from './laying.ts';
import { Echo } from './match.tsx';
import { Scale } from './scale.tsx';
import type { Likes } from './scales.worker.ts';
import { NARROW, card, corpus, likesOf, merge, notebook, open, piece, script, soundOut, sung, tried, typeName, underLamp, width, write } from './state.ts';
import { sight, Under } from './text.tsx';
import { SignOf } from './things.tsx';
import { Choice } from './signs.tsx';
import './rows.css';

/** Names the voice of the rhyme among all that can be said. */
const KEY = 'along';
/** The place in the row the voice has come to. */
const sungAt = computed((): number | undefined => {
  const [s, l, t] = [saying.value, laying.value, thing.value];
  if (s?.key !== KEY || !l || t?.t !== 'rhyme') return undefined;
  let k = s.word;
  for (const [line, beats] of t.lines.entries()) {
    if (k < beats.length) return l.aside.includes(line) ? undefined : l.at[line]![k];
    k -= beats.length;
  }
  return undefined;
});

// ---------------------------------------------------------------------------------------------------------------
// The row
// ---------------------------------------------------------------------------------------------------------------

/** What is said on a beat, or the sign that lies there. */
function Beat({ t, at, size }: { t: Thing; at: Grip; size: number }) {
  if (t.t === 'rhyme') return <>{scholar(t.lines[at.line]![at.beat]!)}</>;
  const type = t.lines[at.line]![at.beat]!;
  return type < 0 ? <span class="gone" style={{ height: `${size}px`, width: `${Math.round(size * 0.6)}px` }} /> : <Sign type={type} size={size} />;
}

/** As wide as the longest beat needs it, so that beats stand under each other like signs. In a narrow window as close as they can stand. */
function widthOf(t: Thing | undefined, laid: boolean): number {
  const [letter, air, least] = width.value <= NARROW ? [7, 8, 43] : width.value <= 1240 ? [7.6, 9, 46] : [8.3, 13, 46];
  if (!t || !laid || t.t === 'row') return least;
  const longest = Math.max(...t.lines.flat().map((f) => scholar(f).normalize('NFD').replace(/\p{M}/gu, '').length));
  return Math.max(least, Math.min(98, Math.round(longest * letter + air)));
}

/** What one has in hand is brought into sight: the row is longer than the window. */
function useHeldInSight(sheet: { current: HTMLElement | null }, l: Laying | undefined): void {
  const [line, beat] = [l?.grip?.line, l?.grip?.beat];
  useEffect(() => {
    const s = sight();
    const held = [...(sheet.current?.querySelectorAll('.beat.held') ?? [])].map((x) => x.getBoundingClientRect());
    if (!s || held.length === 0) return;
    const [top, bottom] = [s.top + 44, s.bottom - 4];
    if (held.some((r) => r.top >= top && r.bottom <= bottom)) return;
    s.box.scrollBy({ top: held[0]!.top - top - (bottom - top) * 0.3, behavior: calm.matches ? 'instant' : 'smooth' });
  }, [line, beat, l?.at]);
}

/** Consonants with which all signs of a line begin stand before it, as they do in a grammar. */
function Head({ signs }: { signs: readonly TypeId[] }) {
  const n = notebook.value!;
  const gets = would.value?.gets;
  const says = (t: TypeId): Form | undefined => {
    const v = n.values.get(t)?.value;
    return gets?.get(t) ?? (v?.t === 'sound' ? v.form : undefined);
  };
  const id = headOf(signs, says);
  return <span class={`head ipa${gets && signs.some((t) => gets.has(t)) ? ' trial' : ''}`}>{id === undefined ? '' : `${scholar(String.fromCharCode(id))}\u2013`}</span>;
}

function Place({ c, place, beats, l, t }: { c: Course; place: number; beats: readonly Grip[]; l: Laying | undefined; t: Thing | undefined }) {
  const type = c.signs[place];
  const there = type !== undefined && type >= 0;
  const held = there ? notebook.value!.values.get(type) : undefined;
  const joint = place >= 0 && !c.lines.includes(place + 1) ? (c.joints[place] ?? 0) : 0;
  const clash = beats.length > 1 || (there && (agrees.value?.other.includes(type) || would.value?.double.has(type)));
  return (
    <li class={`place${joint > 0 ? ` joined${joint > 1 ? ' well' : ''}` : ''}`} data-p={place} data-s={there ? type : undefined}>
      {there ? (
        <button type="button" class={`s${type}`} title={typeName(type)} onClick={() => open({ card: { t: 'sign', type } })}>
          <Sign type={type} size={30} />
        </button>
      ) : (
        <span class={type === undefined ? 'no-sign' : 'gone'} title={type === undefined ? undefined : 'A sign is lost here'} />
      )}
      {there ? <Under c={held ? { type, value: held.value, hand: held.hand } : { type }} /> : <span class="v none"> </span>}
      {l && t && (
        <span class={`beats${beats.length === 0 ? ' none' : ''}`}>
          {beats.map((b) => {
            const last = t.lines[b.line]!.length - 1;
            const mine = l.grip?.line === b.line && b.beat >= l.grip.beat;
            return (
              <span key={`${b.line}.${b.beat}`} class={`beat${b.beat === 0 ? ' first' : ''}${b.beat === last ? ' last' : ''}${mine ? ' held' : ''}${clash ? ' clash' : ''}${saying.value?.key === KEY && place === sungAt.value ? ' on' : ''}`} data-b={`${b.line}.${b.beat}`}>
                {mine && b.beat === l.grip!.beat && <By by={-1} />}
                <Beat t={t} at={b} size={26} />
                {mine && b.beat === last && <By by={1} />}
              </span>
            );
          })}
        </span>
      )}
    </li>
  );
}

/** At both ends of what one has in hand: it can be moved this way. */
function By({ by }: { by: 1 | -1 }) {
  return (
    <button type="button" class={by > 0 ? 'by on' : 'by back'} tabIndex={-1} aria-label={by > 0 ? 'One sign on' : 'One sign back'} onPointerDown={(e) => e.stopPropagation()} onClick={() => slideBy(by)}>
      <Arrow by={by} />
    </button>
  );
}
const Arrow = ({ by }: { by: 1 | -1 }) => (
  <svg class="arrow" width="6" height="10" viewBox="0 0 6 10" aria-hidden="true">
    <path d={by > 0 ? 'M1 1l4 4-4 4' : 'M5 1L1 5l4 4'} />
  </svg>
);

/** The place next to a point: whoever slides a line does not look where exactly the hand is. */
function placeAt(sheet: Element, x: number, y: number): number | undefined {
  let best: { p: number; far: number } | undefined;
  for (const el of sheet.querySelectorAll('[data-p]')) {
    const r = el.getBoundingClientRect();
    const far = 3 * Math.max(0, r.top - y, y - r.bottom) + Math.max(0, r.left - x, x - r.right);
    if (!best || far < best.far) best = { p: Number(el.getAttribute('data-p')), far };
    if (far === 0) break;
  }
  return best?.p;
}

/** Beats go from place to place instead of jumping. What comes round the end of a line is simply there. */
function useGliding(sheet: { current: HTMLElement | null }, l: Laying | undefined): void {
  const was = useRef(new Map<string, { x: number; y: number }>());
  useLayoutEffect(() => {
    const now = new Map<string, { x: number; y: number }>();
    for (const el of sheet.current?.querySelectorAll<HTMLElement>('[data-b]') ?? []) {
      const key = el.dataset['b']!;
      const place = el.closest<HTMLElement>('[data-p]')!;
      const at = { x: place.offsetLeft, y: place.offsetTop };
      now.set(key, at);
      const old = was.current.get(key);
      if (old && old.y === at.y && old.x !== at.x && !calm.matches) el.animate([{ transform: `translateX(${old.x - at.x}px)` }, { transform: 'none' }], { duration: 150, easing: 'cubic-bezier(.3,.7,.3,1)' });
    }
    was.current = now;
  }, [l]);
}

export function RowSheet({ c }: { c: Course }) {
  const el = useRef<HTMLDivElement>(null);
  const dragged = useRef(false);
  const wheel = useRef(0);
  const l = laying.value;
  const t = thing.value;
  useGliding(el, l);
  useHeldInSight(el, l);
  // What lies under the lamp belongs to what lies in the middle.
  useEffect(() => {
    if (c.witnesses.some((w) => w.piece === piece.peek())) return;
    const most = [...c.witnesses].sort((a, b) => b.places.length - a.places.length)[0];
    if (most) underLamp(most.piece);
  }, [c]);
  // Everything on the desk that reads this script reads it as if the rhyme were its key, until that is written. Whatever is opened
  // beside it (a sign, a text), and every line in the notebook, wipes what was being tried: then it is laid there again.
  const gets = unwritten.value.length > 0 ? would.value?.gets : undefined;
  const [inHand, n] = [card.value, notebook.value];
  useEffect(() => {
    tried.value = gets;
    return () => void (tried.value = undefined);
  }, [gets, inHand, n]);
  const at = l ? lying(l) : new Map<number, Grip[]>();
  // A line that hangs over an end of the row is shown as far as it goes; one that has nothing to do with the row is not.
  const on = l ? l.at.map((ps, i) => (l.aside.includes(i) ? false : ps.some((p) => p >= 0 && p < c.signs.length))) : [];
  const over = [...at].filter(([, bs]) => bs.some((b) => on[b.line])).map(([p]) => p);
  const [from, to] = [Math.min(0, ...over), Math.max(c.signs.length, ...over.map((p) => p + 1))];
  const lines = linesOf(c).map(([a, b]) => [a === 0 ? from : a, b === c.signs.length ? to : b] as const);
  return (
    <div
      ref={el}
      class={`course${l ? ' laid-along' : ''}${t?.t === 'row' ? ' of-signs' : ''}${c.signs.some((x) => notebook.value!.values.has(x)) ? '' : ' bare'}`}
      style={{ '--cell': `${widthOf(t, l !== undefined)}px` }}
      onPointerDown={(e) => {
        const b = (e.target as Element).closest('[data-b]')?.getAttribute('data-b');
        if (!b || e.button !== 0) return;
        const [line, beat] = b.split('.').map(Number) as [number, number];
        hold({ line, beat });
        dragged.current = true;
        el.current!.setPointerCapture(e.pointerId);
      }}
      onPointerMove={(e) => {
        if (!dragged.current) return;
        const p = placeAt(el.current!, e.clientX, e.clientY);
        if (p !== undefined) slideTo(p);
      }}
      onPointerUp={() => (dragged.current = false)}
      onPointerCancel={() => (dragged.current = false)}
      onWheel={(e) => {
        // Only over what one has in hand: elsewhere the wheel turns the page.
        if (!(e.target as Element).closest('.held')) return;
        e.preventDefault();
        wheel.current += (Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY) * (e.deltaMode === 1 ? 34 : 1);
        const by = Math.trunc(wheel.current / 34);
        if (by === 0) return;
        wheel.current -= by * 34;
        slideBy(Math.sign(by));
      }}
    >
      {lines.map(([a, b], i) => (
        <section key={a} class={c.stretches.includes(Math.max(0, a)) && a > 0 ? 'stretch' : undefined}>
          {c.stretches.includes(Math.max(0, a)) && a > 0 && c.stretches.indexOf(a) === 1 && <p class="quiet">No piece says where {c.stretches.length > 2 ? 'these belong' : 'this belongs'}.</p>}
          <div class="row-line">
            <Head signs={c.signs.slice(Math.max(0, a), b)} />
            <ol aria-label={`Line ${i + 1}`}>
              {Array.from({ length: b - a }, (_, k) => (
                <Place key={a + k} c={c} place={a + k} beats={at.get(a + k) ?? []} l={l} t={t} />
              ))}
            </ol>
          </div>
        </section>
      ))}
    </div>
  );
}

// ---------------------------------------------------------------------------------------------------------------
// Where it comes from
// ---------------------------------------------------------------------------------------------------------------

/** Every piece as a line under the row, with a stroke for each sign it has: so one sees which of them hold the row together. */
export function Witnesses({ c }: { c: Course }) {
  const v = view.value;
  // On a phone the lamp of the desk is out of sight here: there the piece comes forward by itself.
  const put = (id: number): void => (width.peek() <= NARROW ? void (large.value = id) : underLamp(id));
  const [over, setOver] = useState<number | undefined>();
  if (!v) return null;
  const n = c.signs.length;
  const at = (p: number): string => `${Math.round((p / n) * 10000) / 100}%`;
  const lit = over === undefined ? undefined : c.witnesses[over];
  return (
    <section class="witnesses">
      <h2>{c.witnesses.length === 1 ? 'The piece' : 'The pieces'}</h2>
      {lit && <style>{`${[...new Set(lit.places)].map((p) => `.course [data-p="${p}"]>button>.ink`).join(',')}{color:var(--lit)}`}</style>}
      <ul onPointerLeave={() => setOver(undefined)}>
        {c.witnesses.map((w, i) => {
          const has = [...new Set(w.places)].sort((a, b) => a - b);
          const runs: [number, number][] = [];
          for (const p of has) if (runs.at(-1)?.[1] === p) runs.at(-1)![1] = p + 1;
          else runs.push([p, p + 1]);
          return (
            <li key={`${w.piece}/${w.block}`}>
              <button type="button" aria-current={piece.value === w.piece ? 'true' : undefined} title={`${pieceName(v.pieces[w.piece]!)}: ${count(has.length, 'sign')} of the row`} onPointerEnter={() => setOver(i)} onFocus={() => setOver(i)} onBlur={() => setOver(undefined)} onClick={() => put(w.piece)}>
                <span class="no">{w.piece + 1}</span>
                <svg width="100%" height="15" aria-hidden="true">
                  {c.lines.map((p) => p > 0 && <line key={p} class="line-at" x1={at(p)} x2={at(p)} y1="0" y2="15" />)}
                  {runs.map(([a, b]) => (
                    <line key={a} class="has" x1={at(a + 0.12)} x2={at(b - 0.12)} y1="7.5" y2="7.5" />
                  ))}
                </svg>
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/** Two signs of the list at one place of the row: one sign in two hands, or a slip. */
export function Turns({ c }: { c: Course }) {
  const met = new Set<string>();
  const pairs = [...c.also]
    .sort((a, b) => a[0] - b[0])
    .flatMap(([p, others]) => others.map((t) => [c.signs[p]!, t] as const))
    .filter(([a, b]) => a >= 0 && !met.has(`${a}/${b}`) && met.add(`${a}/${b}`));
  if (pairs.length === 0) return null;
  return (
    <section class="turns">
      <h2>{pairs.length === 1 ? 'Two at one place' : 'Two at a place'}</h2>
      <p class="quiet">Where some pieces have the one sign, others have the other. They may be one sign in two hands.</p>
      <ul>
        {pairs.map(([a, b]) => (
          <li key={`${a}/${b}`}>
            <SignOf type={a} size={28} />
            <SignOf type={b} size={28} />
            <button type="button" class="link" onClick={() => void merge(a, b)}>
              one sign
            </button>
          </li>
        ))}
      </ul>
      {pairs.length > 2 && (
        <p class="more">
          <button type="button" class="link" onClick={() => void write('the signs put together', pairs.map(([into, type]) => ({ t: 'merge', into, type })))}>
            Each of these is one sign
          </button>
        </p>
      )}
    </section>
  );
}

// ---------------------------------------------------------------------------------------------------------------
// Beside it
// ---------------------------------------------------------------------------------------------------------------

function Lines({ t, l }: { t: Thing; l: Laying | undefined }) {
  const end = course.value?.signs.length ?? 0;
  const order = l?.order ?? t.lines.map((_, i) => i);
  const word = saying.value?.key === KEY ? saying.value.word : -1;
  let k = 0;
  const from = t.lines.map((x) => (k += x.length) - x.length);
  return (
    <ol class={`said-lines${t.t === 'row' ? ' of-signs' : ''}`}>
      {order.map((line) => {
        const aside = l?.aside.includes(line);
        const mine = l?.grip?.line === line && !aside;
        const off = l && !aside && !l.at[line]!.some((p) => p >= 0 && p < end);
        return (
          <li key={line} class={`${mine ? 'held' : ''}${aside ? ' aside' : ''}${off ? ' off' : ''}`}>
            <button
              type="button"
              aria-pressed={mine}
              onClick={() => {
                if (!l) layAlong();
                if (aside) putAside(line);
                else hold({ line, beat: 0 });
              }}
            >
              {t.lines[line]!.map((_, beat) => (
                <span key={beat} class={word === from[line]! + beat ? 'on' : undefined}>
                  <Beat t={t} at={{ line, beat }} size={24} />
                </span>
              ))}
            </button>
            {mine && (
              <span class="moves">
                <button type="button" onClick={() => swap(-1)}>
                  Earlier
                </button>
                <button type="button" onClick={() => swap(1)}>
                  Later
                </button>
                <button type="button" onClick={() => putAside(line)}>
                  Aside
                </button>
              </span>
            )}
          </li>
        );
      })}
    </ol>
  );
}

const span = ([a, b]: readonly [number, number]): string => (a === b ? String(a) : `${a} to ${b}`);

/** What the signs would say, and what the texts would make of it. */
function Would() {
  const s = script.value;
  const n = notebook.value;
  const c = course.value;
  const w = would.value;
  const a = agrees.value;
  const words = corpus.value;
  const [heard, setHeard] = useState<{ of: typeof w; now: Appearing; was?: number } | undefined>();
  const had = useMemo(() => new Map([...(n?.values ?? [])].flatMap(([t, v]) => (v.value.t === 'sound' ? [[t, v.value.form] as const] : []))), [n]);
  useEffect(() => {
    if (!s || !w) return undefined;
    let here = true;
    const t = setTimeout(() => void soundOut(s.script, had, w.gets).then((now) => here && now && setHeard((x) => ({ of: w, now, ...(x ? { was: x.now.weight.found } : {}) }))), 60);
    return () => {
      here = false;
      clearTimeout(t);
    };
  }, [s, w, had]);
  if (!s || !n || !c || !w || !a || !words) return null;
  const says = (t: TypeId): Form | undefined => w.gets.get(t) ?? had.get(t);
  const heads = linesOf(c).filter(([x, y]) => c.signs.slice(x, y).some((t) => w.gets.has(t)) && headOf(c.signs.slice(x, y), says) !== undefined).length;
  const old = a.same.length + a.other.length;
  const all = old + a.fresh.length;
  const weight = heard?.now.weight;
  if (all + w.double.size === 0) return <p class="quiet">It lies under none of the signs.</p>;
  return (
    <div class="would" aria-live="polite">
      <p>
        {upper(count(all, 'sign'))} would have a sound{a.fresh.length < all && a.fresh.length > 0 ? `, ${inWords(a.fresh.length)} of them for the first time` : ''}.
      </p>
      {old > 0 && a.fresh.length + a.other.length > 0 && (
        <p>
          Of {old === 1 ? 'one' : inWords(old)} that {old === 1 ? 'has' : 'have'} one already {a.same.length === 0 ? 'none' : inWords(a.same.length)} would keep it, by chance {span(a.chance)}.
        </p>
      )}
      {a.other.length > 0 && (
        <ul class="would-change">
          {a.other.slice(0, 8).map((t) => (
            <li key={t}>
              <SignOf type={t} size={21} />
              <span class="ipa">{scholar(had.get(t)!)}</span>
              <span class="ipa trial">{scholar(w.gets.get(t)!)}</span>
            </li>
          ))}
        </ul>
      )}
      {w.double.size > 0 && (
        <p class="against">
          {upper(count(w.double.size, 'sign'))} would have to say two things.
        </p>
      )}
      {heads > 0 && (
        <p>
          In {count(heads, 'line')} of the row the signs would begin with one consonant.
        </p>
      )}
      {!weight && <p class="quiet">The words of the texts are being gone through.</p>}
      {weight &&
        (weight.of < 4 ? (
          <p class="quiet">Hardly a word of the texts could be read to the end.</p>
        ) : (
          <div class={`weighed${heard.of === w ? '' : ' late'}`}>
            <p>
              One could read {inWords(weight.of)} words to the end. {weight.found === 0 ? 'No word' : upper(count(weight.found, 'word'))} you know would be among them, by chance {span(weight.chance)}.
            </p>
            <Scale w={weight} was={heard.was} />
            {heard.now.hits.length > 0 && (
              <ul class="echoes">
                {heard.now.hits.slice(0, 5).map((h) => (
                  <Echo key={h.word} word={h.word} sounds={h.word.split('-').map((x) => says(Number(x)) ?? null)} times={words.words.get(h.word)?.count ?? 1} like={h.like} />
                ))}
              </ul>
            )}
          </div>
        ))}
    </div>
  );
}

/** Of two rows laid sign by sign: whether what lies beside each other looks alike, and says the same. */
function WouldPair({ of }: { of: ScriptView }) {
  const pairs = beside.value;
  const n = notebook.value;
  const [likes, setLikes] = useState<{ of: typeof pairs; now: Likes } | undefined>();
  useEffect(() => {
    if (pairs.length === 0) return undefined;
    let here = true;
    const t = setTimeout(() => void likesOf(pairs).then((now) => here && now && setLikes({ of: pairs, now })), 60);
    return () => {
      here = false;
      clearTimeout(t);
    };
  }, [pairs]);
  if (!n) return null;
  if (pairs.length === 0) return <p class="quiet">It lies under none of the signs.</p>;
  const both = pairs.flatMap(([a, b]) => {
    const [x, y] = [n.values.get(a)?.value, n.values.get(b)?.value];
    return x && y ? [x.t === y.t && JSON.stringify(x) === JSON.stringify(y)] : [];
  });
  const alike = likes?.now.alike.filter(Boolean).length ?? 0;
  return (
    <div class="would" aria-live="polite">
      <p>
        {upper(count(pairs.length, 'sign'))} {pairs.length === 1 ? 'stands' : 'stand'} beside {pairs.length === 1 ? 'one' : 'as many'} of script {of.name}.
      </p>
      {likes && (
        <div class={`weighed${likes.of === pairs ? '' : ' late'}`}>
          <p>
            {alike === 0 ? 'None of them look' : alike === 1 ? 'One pair looks' : `${upper(inWords(alike))} pairs look`} alike, by chance {span(likes.now.chance)}.
          </p>
          <Scale w={{ what: '', found: alike, of: pairs.length, chance: likes.now.chance, luck: 0 }} />
        </div>
      )}
      {both.length > 0 && (
        <p>
          Of {count(both.length, 'pair')} of which both have a value {both.filter(Boolean).length === 0 ? 'none say' : `${inWords(both.filter(Boolean).length)} ${both.filter(Boolean).length === 1 ? 'says' : 'say'}`} the same.
        </p>
      )}
    </div>
  );
}

/** What one is doing here, before anything is laid and while it lies there. */
const WHY = {
  rhyme: 'What is learnt in a row is often learnt with a verse. If this was theirs, each beat is what the sign above it is called, or how it sounds. Laid under the signs it can be slid along until it says something. It may as well have nothing to do with them.',
  row: 'Two scripts may have been learnt in the same order. Then signs that come to stand beside each other say the same.',
};
const HOW = 'Take a beat and slide it, with the hand or with the arrow keys: everything behind it goes along. Where one has been forgotten, what follows lies one sign off.';

/** What one has to lay along the row, in the place of the card while none is in hand. */
export function Along() {
  const all = things.value;
  const t = thing.value;
  const l = laying.value;
  const who = view.value?.speaker.who;
  // The sign to which the voice has come is lit wherever it stands.
  const at = sungAt.value;
  const c = course.value;
  useEffect(() => {
    const type = at === undefined ? undefined : c?.signs[at];
    sung.value = type !== undefined && type >= 0 ? type : undefined;
    return () => void (sung.value = undefined);
  }, [at, c]);
  if (!t || !c) return null;
  const left = t.t === 'row' ? unpaired.value.length : unwritten.value.length;
  const nothing = t.t === 'row' ? beside.value.length === 0 : (would.value?.gets.size ?? 0) === 0;
  return (
    <div class="index-card along">
      <header>
        <h2>Beside it</h2>
        {all.length > 1 ? (
          <ul class="which" role="radiogroup" aria-label="What to lay beside it">
            {all.map((x) => (
              <li key={x.key}>
                <button type="button" role="radio" aria-checked={x === t} onClick={() => pick(x.key)}>
                  {upper(x.name)}
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p>{upper(t.name)}</p>
        )}
      </header>
      <div class="body">
        <p class="quiet">{l ? HOW : t.t === 'rhyme' ? WHY.rhyme : WHY.row}</p>
        <Lines t={t} l={l} />
        {t.t === 'rhyme' && who && (
          <p class="aloud-line">
            <button type="button" class="link" onClick={() => void chant(t.lines, KEY, who)}>
              {saying.value?.key === KEY ? 'Quiet' : 'Hear it'}
            </button>
          </p>
        )}
        {l && t.t === 'rhyme' && <Choice label="What a sign says" now={share.value} onpick={(x) => (share.value = x)} of={[['whole', 'A sign says all of its beat'], ['first', 'only its first sound']]} />}
        {l && (t.t === 'rhyme' ? <Would /> : <WouldPair of={t.script} />)}
      </div>
      <div class="hands-on">
        {l?.grip && t && width.value <= NARROW && (
          // For a finger: what one has in hand, and a step to either side.
          <p class="by-steps">
            <button type="button" aria-label="One sign back" onClick={() => slideBy(-1)}>
              <Arrow by={-1} />
            </button>
            <span class={t.t === 'rhyme' ? 'ipa' : undefined}>
              {t.lines[l.grip.line]!.slice(l.grip.beat).map((_, i) => (
                <span key={i}>
                  <Beat t={t} at={{ line: l.grip!.line, beat: l.grip!.beat + i }} size={22} />
                </span>
              ))}
            </span>
            <button type="button" aria-label="One sign on" onClick={() => slideBy(1)}>
              <Arrow by={1} />
            </button>
          </p>
        )}
        {!l ? (
          <button type="button" class="step" onClick={layAlong}>
            Lay it under the signs
          </button>
        ) : (
          <>
            {left > 0 || nothing ? (
              <button type="button" class="step" disabled={left === 0} onClick={keep}>
                {t.t === 'row' ? 'They are the same, sign for sign' : 'Pencil it in'}
              </button>
            ) : (
              <span class="quiet">{t.t === 'row' ? 'It is written that they are the same.' : 'It is written under the signs.'}</span>
            )}
            <button type="button" class="less" onClick={takeAway}>
              Take it away
            </button>
          </>
        )}
      </div>
    </div>
  );
}
