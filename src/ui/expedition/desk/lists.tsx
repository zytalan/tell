/** Two lists: the words of the texts, and the words one was told. */
import { signal } from '@preact/signals';
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { english } from '../../../desk/plain.ts';
import type { KnownWord, MoundId, Source } from '../../../desk/types.ts';
import type { Rhyme } from '../../../speaker/types.ts';
import { concept, hasConcept } from '../../../tongue/concepts/index.ts';
import { bare, scholar } from '../../../tongue/phon/index.ts';
import { similarity } from '../../../tongue/phon/compare.ts';
import { say, saying } from '../../parts/hear.tsx';
import { ByHeart, HearAll } from '../heart.tsx';
import { desk, view } from '../play.ts';
import { byHeart, count, nameOf, upper } from '../words.tsx';
import { courseFor, layTogether, order, pick } from './along.ts';
import { endingsOf, typesOf, type WordCard } from './corpus.ts';
import { Sign } from './glyphs.tsx';
import { readWord } from './reading.ts';
import { Choice } from './signs.tsx';
import { belief, corpus, open, script, write } from './state.ts';
import { Says } from './text.tsx';
import { Word } from './things.tsx';

// ---------------------------------------------------------------------------------------------------------------
// Words of the texts
// ---------------------------------------------------------------------------------------------------------------

const calm = window.matchMedia('(prefers-reduced-motion: reduce)');

type By = 'often' | 'place' | 'ending';
type Which = 'all' | 'figures' | 'open' | 'means';
const by = signal<By>('often');
const which = signal<Which>('all');

function WordRow({ w, end = 0 }: { w: WordCard; end?: number }) {
  const b = belief.value!;
  const types = typesOf(w.key);
  return (
    <li>
      <button type="button" data-w={w.key} onClick={() => open({ card: { t: 'word', word: w.key } })}>
        <span class="cells">
          {types.map((t, i) => (
            <span key={i} class={`c s${t}${end > 0 && i < types.length - end ? ' stem' : ''}`}>
              <Sign type={t} size={26} />
            </span>
          ))}
        </span>
        <span class="as">
          <Says r={readWord(w.types.length > 0 ? { types: w.types, figure: false } : { types, figure: false }, b)} />
          <Half w={w} />
        </span>
        <span class="n">{w.count}</span>
      </button>
    </li>
  );
}

/** What is read of a word of which not everything is read. */
function Half({ w }: { w: WordCard }) {
  const r = readWord({ types: w.types, figure: false }, belief.value!);
  if (r.complete || r.sounds.every((s) => s === null)) return null;
  return <span class="ipa half">{r.sounds.map((s) => (s === null ? '\u2009·\u2009' : scholar(s))).join('')}</span>;
}

function Many({ list, end }: { list: readonly WordCard[]; end?: number }) {
  const [most, setMost] = useState(60);
  return (
    <>
      <ul class="word-rows">
        {list.slice(0, most).map((w) => (
          <WordRow key={w.key} w={w} {...(end ? { end } : {})} />
        ))}
      </ul>
      {list.length > most && (
        <button type="button" class="link more" onClick={() => setMost(most * 4)}>
          {list.length - most} more
        </button>
      )}
    </>
  );
}

function Ending({ end }: { end: string }) {
  const does = belief.value!.n.endings.get(end) ?? '';
  return (
    <input
      type="text"
      class="does"
      key={does}
      defaultValue={does}
      placeholder="What it may do"
      aria-label="What this ending may do"
      onChange={(e) => {
        const x = e.currentTarget.value.trim();
        if (x !== does) void write('what an ending does', [{ t: 'ending', ending: end, ...(x === '' ? {} : { does: x }) }]);
      }}
    />
  );
}

export function WordsSheet() {
  const c = corpus.value;
  const s = script.value;
  const v = view.value;
  const b = belief.value;
  const ends = useMemo(() => (c && by.value === 'ending' ? endingsOf(c) : []), [c, by.value]);
  if (!c || !s || !v || !b) return null;
  const list = c.list.filter((w) => {
    if (which.value === 'all') return true;
    if (which.value === 'figures') return w.beforeFigure + w.behindFigure > 0;
    const r = readWord({ types: w.types, figure: false }, b);
    const known = r.means !== undefined || r.name !== undefined;
    return which.value === 'means' ? known : r.complete && !known;
  });
  const places = new Map<MoundId, WordCard[]>();
  if (by.value === 'place')
    for (const w of list) {
      const [m, n] = [...w.mounds].sort((x, y) => y[1] - x[1])[0]!;
      if (w.count >= 2 && n * 4 >= w.count * 3) (places.get(m) ?? places.set(m, []).get(m)!).push(w);
    }
  const keys = new Set(list.map((w) => w.key));
  return (
    <article class="words-sheet">
      <header>
        <h1>The words of script {s.name}</h1>
        <p class="quiet">
          {c.list.length} different ones, {c.list.filter((w) => w.count === 1).length} of them only once. Touch one to take it in hand.
        </p>
        <Choice label="Order" now={by.value} onpick={(x) => (by.value = x)} of={[['often', 'by how often they stand'], ['place', 'by place'], ['ending', 'by ending']]} />
        <Choice label="Which" now={which.value} onpick={(x) => (which.value = x)} of={[['all', 'all'], ['figures', 'beside figures'], ['open', 'read but not understood'], ['means', 'understood']]} />
      </header>
      {list.length === 0 && <p class="quiet">None yet.</p>}
      {by.value === 'often' && <Many key={which.value} list={list} />}
      {by.value === 'place' &&
        [...places].map(([m, ws]) => (
          <section key={m}>
            <h2>{nameOf(v.mounds[m]!)}</h2>
            <p class="quiet">Written here three times out of four, or oftener.</p>
            <Many list={ws} />
          </section>
        ))}
      {by.value === 'ending' &&
        ends.map((x) => {
          const ws = x.words.filter((k) => keys.has(k)).map((k) => c.words.get(k)!);
          return (
            ws.length > 0 && (
              <section key={x.end.join('-')}>
                <h2 class="ending-of">
                  <span class="cells">
                    {x.end.map((t, i) => (
                      <span key={i} class={`c s${t}`} data-s={t}>
                        <Sign type={t} size={30} />
                      </span>
                    ))}
                  </span>
                  <small>
                    {x.words.length} words, {x.also} of them also with another end
                  </small>
                  <Ending end={x.end.join('-')} />
                </h2>
                <Many list={ws.slice(0, 12)} end={x.end.length} />
              </section>
            )
          );
        })}
    </article>
  );
}

// ---------------------------------------------------------------------------------------------------------------
// Told words
// ---------------------------------------------------------------------------------------------------------------

interface Row {
  means: string;
  en: string;
  field: string;
  /** Per list the words for it, and whether it sounds like a word of another list. */
  words: { w: KnownWord; alike: boolean }[][];
  several: boolean;
}

const ALIKE = 0.58;
const told = signal<'kind' | 'az' | 'alike' | 'heart'>('kind');
/** The sheet of told words will be open at what is said by heart. */
export const turnToHeart = (): void => void (told.value = 'heart');
const seek = signal('');

/** Over a narrow column stands what tells one list from another. */
const head = (title: string): string => title.replace(/^Second notebook of the same hand as notebook (\d+)$/, 'Notebook $1, second');

export function ToldSheet() {
  const d = desk.value;
  const n = belief.value?.n;
  const e = d?.evidence;
  const lists = useMemo(() => (e ? [...e.sources].sort((a, b) => (a.kind === 'speaker' ? -1 : b.kind === 'speaker' ? 1 : a.id - b.id)).filter((s) => e.words.some((w) => w.source === s.id)) : []), [e]);
  const rows = useMemo((): Row[] => {
    if (!e) return [];
    const at = new Map(lists.map((s, i) => [s.id, i]));
    const by = new Map<string, Row>();
    for (const w of e.words) {
      let r = by.get(w.means);
      if (!r) by.set(w.means, (r = { means: w.means, en: english(w.means), field: hasConcept(w.means) ? concept(w.means).field : 'other', words: lists.map(() => []), several: false }));
      r.words[at.get(w.source)!]?.push({ w, alike: false });
    }
    for (const r of by.values()) {
      const all = r.words.flatMap((xs, i) => xs.map((x) => ({ x, i, f: bare(x.w.form) })));
      for (const a of all) for (const b of all) if (a.i < b.i && similarity(a.f, b.f) >= ALIKE) a.x.alike = b.x.alike = r.several = true;
    }
    return [...by.values()];
  }, [e, lists]);
  if (!d || !e || !n) return null;
  const rhymes = e.rhymes ?? [];
  if (rows.length === 0)
    return (
      <article class="told-sheet">
        <h1>Told words</h1>
        <p class="quiet">Nobody has told a word yet. The visitors' notebooks and the evenings in winter fill this sheet.</p>
        {rhymes.length > 0 && <SaidByHeart rhymes={rhymes} />}
      </article>
    );
  const now = told.value === 'heart' && rhymes.length === 0 ? 'kind' : told.value;
  return (
    <article class="told-sheet">
      <header>
        <h1>Told words</h1>
        <p class="quiet">
          {e.words.length} words for {rows.length} things, in {lists.length === 1 ? 'one list' : `${lists.length} lists`}. Those that sound alike in two lists stand in black. Touch a word to hear it.
        </p>
        <Choice label="Order" now={now} onpick={(x) => (told.value = x)} of={[['kind', 'by kind'], ['az', 'from a to z'], ['alike', 'only those alike'], ...(rhymes.length > 0 ? [['heart', 'what is said by heart'] as const] : [])]} />
        {now !== 'heart' && <input class="search" type="search" placeholder="A meaning or a sound" aria-label="Search the told words" value={seek.value} onInput={(ev) => (seek.value = ev.currentTarget.value)} />}
        {now !== 'heart' && <Sideways of={lists.length} />}
      </header>
      {now === 'heart' ? <SaidByHeart rhymes={rhymes} /> : <TableOfWords lists={lists} rows={rows} now={now} />}
    </article>
  );
}

/** How many lists lie off the right edge of the sheet, and the way to them and back. */
function Sideways({ of }: { of: number }) {
  const here = useRef<HTMLParagraphElement>(null);
  const [hidden, setHidden] = useState(0);
  const [away, setAway] = useState(false);
  // On a narrow page the table goes sideways by itself, otherwise the whole sheet does.
  const goes = (): HTMLElement | undefined => {
    const leaf = here.current?.closest<HTMLElement>('.leaf');
    return [leaf?.querySelector<HTMLElement>('.told-table'), leaf].find((x): x is HTMLElement => !!x && x.scrollWidth > x.clientWidth + 1 && getComputedStyle(x).overflowX === 'auto');
  };
  useEffect(() => {
    const leaf = here.current!.closest<HTMLElement>('.leaf')!;
    const look = (): void => {
      const x = goes();
      const edge = x ? x.getBoundingClientRect().right : Infinity;
      setHidden([...leaf.querySelectorAll('.told-table .top > :not(:first-child)')].filter((h) => h.getBoundingClientRect().right > edge + 24).length);
      setAway((x?.scrollLeft ?? 0) > 8);
    };
    const watch = new ResizeObserver(look);
    watch.observe(leaf);
    // Scrolling does not rise from where it happens, but it can be caught on its way down.
    leaf.addEventListener('scroll', look, { capture: true, passive: true });
    look();
    return () => {
      watch.disconnect();
      leaf.removeEventListener('scroll', look, { capture: true });
    };
  }, [of]);
  const go = (left: number): void => goes()?.scrollTo({ left, behavior: calm.matches ? 'instant' : 'smooth' });
  return (
    <p class="sideways" ref={here} hidden={hidden === 0 && !away}>
      {hidden > 0 ? (
        <button type="button" class="link" onClick={() => go(1e5)}>
          {upper(count(hidden, 'more list'))} to the right
        </button>
      ) : (
        <button type="button" class="link" onClick={() => go(0)}>
          Back to the first lists
        </button>
      )}
    </p>
  );
}

/** What was heard in the evenings, whole, as it was said. */
function SaidByHeart({ rhymes }: { rhymes: readonly Rhyme[] }) {
  const s = script.value;
  const who = view.value!.speaker.who;
  const row = s && courseFor(s);
  useEffect(() => {
    if (s) layTogether(s);
  }, [s]);
  return (
    <>
      {rhymes.map((r) => (
        <section key={r.which} class="heard">
          <h2>{upper(byHeart(r.says))}</h2>
          <ByHeart lines={r.lines} id={`heart/${r.which}`} who={who} />
          <p class="quiet">
            <HearAll lines={r.lines} id={`heart/${r.which}`} who={who} />
            {row && (
              <button
                type="button"
                class="link"
                onClick={() => {
                  pick(r.which);
                  order.value = 'row';
                  open({ sheet: 'signs', card: undefined });
                }}
              >
                Put it beside the signs
              </button>
            )}
          </p>
        </section>
      ))}
    </>
  );
}

function TableOfWords({ lists, rows, now }: { lists: readonly Source[]; rows: readonly Row[]; now: 'kind' | 'az' | 'alike' }) {
  const n = belief.value!.n;
  const [most, setMost] = useState(120);
  const q = seek.value.trim().toLowerCase();
  const found = rows
    .filter((r) => (now !== 'alike' || r.several) && (q === '' || r.en.toLowerCase().includes(q) || r.words.some((xs) => xs.some((x) => scholar(x.w.form).includes(q)))))
    .sort((a, b) => (now === 'kind' && a.field !== b.field ? (a.field < b.field ? -1 : 1) : a.en < b.en ? -1 : 1));
  const matched = new Map(n.equations.flatMap((x) => (x.known === undefined ? [] : [[x.known, x.word] as const])));
  const used = matched.size > 0;
  return (
    <>
      <div class={`told-table${lists.length > 3 ? ' many' : ''}`} role="table" style={{ '--lists': lists.length + (used ? 1 : 0) }}>
        <div role="row" class="top">
          <span role="columnheader" />
          {lists.map((s) => (
            <span key={s.id} role="columnheader" title={s.title}>
              {head(s.title)}
            </span>
          ))}
          {used && <span role="columnheader">In the texts</span>}
        </div>
        {found.slice(0, most).map((r, i) => (
          <div key={r.means} role="row" class={now === 'kind' && found[i - 1]?.field !== r.field ? 'first' : undefined}>
            {now === 'kind' && found[i - 1]?.field !== r.field && <h2>{upper(r.field)}</h2>}
            <span role="cell">{r.en}</span>
            {r.words.map((xs, k) => (
              <span key={k} role="cell">
                {xs.map(({ w, alike }) => (
                  <button key={w.id} type="button" class={`ipa${alike ? ' alike' : ''}${saying.value?.key === `told/${w.id}` ? ' on' : ''}`} title="Hear it" onClick={() => void say([w.form], `told/${w.id}`)}>
                    {scholar(w.form)}
                  </button>
                ))}
              </span>
            ))}
            {used && (
              <span role="cell">
                {r.words.flat().map(({ w }) => {
                  const key = matched.get(w.id);
                  return key === undefined ? null : <Word key={w.id} of={key} size={19} says={false} />;
                })}
              </span>
            )}
          </div>
        ))}
      </div>
      {found.length > most && (
        <button type="button" class="link more" onClick={() => setMost(most * 4)}>
          {found.length - most} more
        </button>
      )}
      {found.length === 0 && <p class="quiet">Nothing like that was told.</p>}
    </>
  );
}
