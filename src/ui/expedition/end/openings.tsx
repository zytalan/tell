/**
 * The book of the end: a few openings, turned one by one. Left what was believed, right what was. It gives no marks. Every
 * sentence comes from `Reveal`; what it does not say is not said here either.
 */
import type { ComponentChildren } from 'preact';
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import type { Reveal, SignReveal, View } from '../../../game/types.ts';
import type { Form } from '../../../tongue/types.ts';
import { say, saying } from '../../parts/hear.tsx';
import { format, point } from '../../router.ts';
import { Drawn, SignSheet } from '../house/signs.tsx';
import { Photograph } from '../photograph.tsx';
import { desk, lookAtDesk } from '../play.ts';
import { count, named, nameOf, Sentence, taken, typeset, upper, withNames } from '../words.tsx';
import { hundred } from './chances.ts';
import { Curves } from './curve.tsx';
import { Heart } from './heart.tsx';
import { Length } from './line.tsx';
import { chart, dugMost, gave, misplaced, turns, type Turn } from './truth.ts';
import { Where } from './where.tsx';

interface Page {
  v: View;
  r: Reveal;
}

export function Openings({ v, r, at }: Page & { at: number }) {
  const all = useMemo(() => turns(r), [r]);
  const now = Math.min(all.length - 1, Math.max(0, Number.isFinite(at) ? at : 0));
  const [way, setWay] = useState<'on' | 'back' | ''>('');
  const page = useRef<HTMLElement>(null);
  // Whoever turns three pages quickly has turned three pages, although the first has not been drawn yet.
  const open = useRef(now);
  open.current = now;
  const turn = (to: number): void => {
    if (to < 0 || to >= all.length || to === open.current) return;
    setWay(to > open.current ? 'on' : 'back');
    open.current = to;
    point({ thing: [String(to + 1)] });
  };
  useEffect(() => {
    page.current?.parentElement?.scrollTo(0, 0);
    if (way) page.current?.focus({ preventScroll: true });
  }, [now]);
  useEffect(() => {
    const key = (e: KeyboardEvent): void => {
      if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey) return;
      if (e.key === 'ArrowRight' || e.key === 'PageDown') turn(open.current + 1);
      else if (e.key === 'ArrowLeft' || e.key === 'PageUp') turn(open.current - 1);
      else return;
      e.preventDefault();
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [now, all.length]);
  const chapters = all.flatMap((t, i) => (i === 0 || all[i - 1]!.chapter !== t.chapter ? [{ name: t.chapter, at: i }] : []));
  const here = all[now]!;
  return (
    <main class="openings">
      <article key={now} ref={page} tabIndex={-1} class={`spread ${way}`} aria-label={here.chapter}>
        <Spread v={v} r={r} of={here} turn={(q) => turn(1 + q)} />
      </article>
      <nav class="foot" aria-label="Pages">
        <button type="button" disabled={now === 0} onClick={() => turn(now - 1)}>
          Back
        </button>
        <ol>
          {chapters.map((c) => (
            <li key={c.name}>
              <button type="button" aria-current={c.name === here.chapter ? 'step' : undefined} onClick={() => turn(c.at)}>
                {c.name}
              </button>
            </li>
          ))}
        </ol>
        <button type="button" class="step" disabled={now === all.length - 1} onClick={() => turn(now + 1)}>
          Turn the page
        </button>
      </nav>
    </main>
  );
}

function Spread({ v, r, of, turn }: Page & { of: Turn; turn: (question: number) => void }) {
  switch (of.chapter) {
    case 'The answers':
      return <Overview v={v} r={r} turn={turn} />;
    case 'The questions':
      return <Question v={v} r={r} no={of.question!} />;
    case 'The signs':
      return <Signs v={v} r={r} />;
    case 'The country':
      return <Country v={v} r={r} />;
    case 'The story':
      return <Story r={r} />;
    case 'By heart':
      return <Heart key={of.rhyme} v={v} r={r} no={of.rhyme!} />;
    case 'The papers':
      return <Papers v={v} r={r} />;
    case 'The house':
      return <TheHouse v={v} r={r} />;
    case 'What is left':
      return <Left v={v} r={r} />;
  }
}

const Verso = ({ children }: { children: ComponentChildren }) => <div class="verso">{children}</div>;
const Recto = ({ children }: { children: ComponentChildren }) => <div class="recto">{children}</div>;

/** A word that says itself when one presses it. */
function Word({ form, id, name }: { form: Form; id: string; name?: boolean }) {
  return (
    <button type="button" class={`${name ? 'as-name' : 'word'}${saying.value?.key === id ? ' on' : ''}`} title="Hear it" onClick={() => void say([form], id)}>
      {name ? named(form) : taken(form)}
    </button>
  );
}

const NTH = ['first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth', 'ninth'];

/** First all seven in one look: how much of the hundred each time went to what was so. */
function Overview({ r, turn }: Page & { turn: (question: number) => void }) {
  return (
    <>
      <Verso>
        <h2 class="great">What was</h2>
        <p class="opening-words">{typeset(r.calibration.text)}</p>
      </Verso>
      <Recto>
        <h3>What you gave to the answer that was so</h3>
        <ol class="all-seven">
          {r.questions.map((q) => (
            <li key={q.no}>
              <button type="button" onClick={() => turn(q.no)}>
                <Sentence of={q.options[q.truth]!} quiet />
              </button>
              <Length at={q.chances[q.truth]!} shows={gave(q)} />
            </li>
          ))}
        </ol>
      </Recto>
    </>
  );
}

function Question({ v, r, no }: Page & { no: number }) {
  const q = r.questions[no]!;
  const shown = hundred(q.chances);
  return (
    <>
      <Verso>
        <p class="running">The {NTH[no] ?? `${no + 1}th`} question</p>
        <h2>
          <Sentence of={q.text} />
        </h2>
        <ol class="was">
          {q.options.map((o, i) => (
            <li key={i} class={i === q.truth ? 'so' : undefined}>
              <p>
                {i === q.truth && <span class="unseen">This was so: </span>}
                <Sentence of={o} />
              </p>
              <Length at={q.chances[i]!} shows={shown[i]!} />
            </li>
          ))}
        </ol>
      </Verso>
      <Recto>
        <p class="running">How one could know it</p>
        {q.ways.map((w, i) => (
          <section key={i} class="way">
            <h3>{typeset(w.how)}</h3>
            <ul>
              {w.witnesses.map((x, k) => {
                const m = x.mound === undefined ? undefined : v.mounds[x.mound];
                return (
                  <li key={k} class={x.held ? 'held' : 'missed'}>
                    <div class="sight">
                      {x.piece !== undefined && v.pieces[x.piece] ? <Photograph piece={v.pieces[x.piece]!} /> : x.lies && m ? <Where m={m} lies={x.lies.square} /> : <span class={x.held ? 'had' : 'not-had'} />}
                    </div>
                    <div>
                      <p>
                        <Sentence of={{ ...x.says, text: upper(x.says.text) }} />
                      </p>
                      <p class="where">
                        {m ? `${nameOf(m)}: ${x.held ? 'you had it' : (x.near ?? 'not found')}.` : `${upper(x.held ? 'you had it' : (x.near ?? 'not found'))}.`}
                      </p>
                    </div>
                  </li>
                );
              })}
            </ul>
          </section>
        ))}
      </Recto>
    </>
  );
}

function Signs({ v, r }: Page) {
  useEffect(() => void lookAtDesk().catch(() => undefined), []);
  const d = desk.value;
  const [other, setOther] = useState(false);
  const signs = chart(r.signs);
  const right = signs.filter((s) => s.right).length;
  const list = other ? r.readings.strangest : r.readings.best;
  const glyph = (s: SignReveal) => {
    const t = d?.signs.types[s.type];
    return t && t.members.length > 0 ? d!.evidence.specimens[t.best]?.glyph : undefined;
  };
  return (
    <>
      <Verso>
        <h2>The signs</h2>
        <p class="lead-in">
          {upper(count(signs.length, 'sign'))} had a value from you, {right === 0 ? 'none of them the right one' : right === signs.length ? 'every one the right one' : `${count(right, 'of them').replace(/ of thems?$/, ' of them')} the right one`}. Left what you wrote, right what it was.
        </p>
        <ul class="both-charts">
          {signs.map((s) => {
            const g = glyph(s);
            return (
              <li key={`${s.script}/${s.type}`} class={s.right ? 'right' : undefined}>
                <span class="sign">{g ? <Drawn glyph={g} size={25} /> : <span class="nr">{s.name}</span>}</span>
                <span class="yours">{s.yours!.t === 'sound' ? <Word form={s.yours!.form} id={`end/${s.type}/yours`} /> : plainValue(s)}</span>
                <span class="truly">{s.form !== undefined ? <Word form={s.form} id={`end/${s.type}/truly`} /> : truly(s)}</span>
              </li>
            );
          })}
        </ul>
      </Verso>
      <Recto>
        {/* Nothing to choose between where nothing was read. */}
        <p class="running two-ways" hidden={r.readings.best.length === 0 && r.readings.strangest.length === 0}>
          <button type="button" aria-pressed={!other} onClick={() => setOther(false)}>
            Read best
          </button>
          <button type="button" aria-pressed={other} onClick={() => setOther(true)}>
            Read strangest
          </button>
        </p>
        {list.length === 0 ? (
          <p class="lead-in">No word was read.</p>
        ) : (
          <table class="read-words">
            <thead>
              <tr>
                <th scope="col">You read</th>
                <th scope="col">It was</th>
                <th scope="col">and meant</th>
              </tr>
            </thead>
            <tbody>
              {list.map((w, i) => (
                <tr key={`${other}/${i}`}>
                  <td>
                    <Word form={w.yours} id={`end/word/${other}/${i}/yours`} />
                  </td>
                  <td>
                    <Word form={w.truly} id={`end/word/${other}/${i}/truly`} />
                  </td>
                  <td>
                    {typeset(w.means)}
                    {w.gloss && w.gloss !== w.means && <span class="thought"> (you: {typeset(withNames(w.gloss, v))})</span>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Recto>
    </>
  );
}

/** What a sign was, short enough for a table. */
const truly = (s: SignReveal): string => typeset(s.truly.replace(/^not spoken; it said that the word was something of the kind /, 'silent, for the kind '));

function plainValue(s: SignReveal): string {
  const y = s.yours!;
  return y.t === 'word' ? `“${typeset(y.means)}”` : y.t === 'num' ? String(y.n) : y.t === 'class' ? `a kind of ${y.field}` : y.t === 'divider' ? 'between words' : '';
}

/** One mound at a time: its layers in the order the player gave them, and beside each the years it was. */
function Country({ v, r }: Page) {
  const most = dugMost(v, r.chronicle)!;
  const [mound, setMound] = useState(most.town.mound);
  const town = r.chronicle.find((c) => c.mound === mound)!;
  const elsewhere = misplaced(town.layers);
  return (
    <>
      <Verso>
        <h2>The country</h2>
        <p class="lead-in">
          What the towns are called today, and what they were called when people lived in them. The years are counted from before there were fields; you came in the year {r.house.born + v.speaker.who.age}.
        </p>
        <ul class="then-and-now">
          {r.chronicle.map((c) => (
            <li key={c.mound} class={c.mound === mound ? 'on' : undefined}>
              <Word form={v.mounds[c.mound]!.name} id={`end/now/${c.mound}`} name />
              <Word form={c.was} id={`end/then/${c.mound}`} />
              <button type="button" class="its-layers" aria-pressed={c.mound === mound} onClick={() => setMound(c.mound)}>
                {c.layers.length} {c.layers.length === 1 ? 'layer' : 'layers'}
              </button>
            </li>
          ))}
        </ul>
      </Verso>
      <Recto>
        <p class="running">
          {nameOf(v.mounds[mound]!)}, from above.{elsewhere.size > 0 && ` ${upper(count(elsewhere.size, 'layer'))}, marked at the edge, cannot have lain where you had ${elsewhere.size === 1 ? 'it' : 'them'}.`}
        </p>
        <ol class="years-of">
          {town.layers.map((l, i) => (
            <li key={l.label} class={elsewhere.has(i) ? 'elsewhere' : undefined}>
              <span class="nr">{l.label.slice(l.label.indexOf('/') + 1)}</span>
              <span class="years">{l.from === l.to ? l.from : `${l.from}–${l.to}`}</span>
              <span>{typeset(upper(l.what))}</span>
            </li>
          ))}
        </ol>
      </Recto>
    </>
  );
}

function Story({ r }: Pick<Page, 'r'>) {
  return (
    <div class="told-and-was">
      <h2>The story</h2>
      <p class="running">as it was told</p>
      <p class="running">and what had happened</p>
      {r.story.map((s, i) => (
        <div key={i} class="pair">
          <p class="as-told">{typeset(s.told)}</p>
          <p class="as-was">{typeset(s.was)}</p>
        </div>
      ))}
    </div>
  );
}

function Papers({ v, r }: Page) {
  const books = r.recorders;
  return (
    <>
      <Verso>
        <h2>The papers</h2>
        {r.fates.length > 0 && <p class="lead-in">There was more in writing that would have settled one question or another. This is what became of it.</p>}
        {books.length > 0 && (
          <section class="ears">
            <p class="running">What those who wrote the notebooks did not hear</p>
            <dl>
              {books.map((b) => (
                <div key={b.source}>
                  <dt>{v.sources.find((s) => s.id === b.source)?.title}</dt>
                  <dd>{b.notes.length === 0 ? 'Missed nothing.' : typeset(b.notes.join(' '))}</dd>
                </div>
              ))}
            </dl>
          </section>
        )}
      </Verso>
      <Recto>
        <ul class="fates">
          {r.fates.map((f, i) => (
            <li key={i}>
              <p>{typeset(withNames(f.text, v))}</p>
              <p class="where">For the {NTH[v.questions.findIndex((q) => q.no === f.question)] ?? 'same'} question</p>
            </li>
          ))}
        </ul>
      </Recto>
    </>
  );
}

function TheHouse({ v, r }: Page) {
  const { who, leavings } = v.speaker;
  const { born, died } = r.house;
  return (
    <>
      <Verso>
        <h2 class="great">
          <Word form={who.name} id="end/name" name />
        </h2>
        <p class="life">
          {born}
          {died !== undefined ? ` – ${died}` : ''}
        </p>
        {/* Name and age as at the first meeting: here they stand above. */}
        <p class="opening-words">{typeset(upper(who.about.replace(/^[^,]+, [^,]+, /, '')))}</p>
        {leavings?.letter && (
          <div class="the-letter">
            <SignSheet lines={leavings.letter.lines} called="The sheet in the old signs" />
            <p class="says">{leavings.letter.en.map((l) => typeset(l)).join(' ')}</p>
          </div>
        )}
      </Verso>
      <Recto>
        <Curves house={r.house} sex={who.sex} />
      </Recto>
    </>
  );
}

function Left({ v, r }: Page) {
  const { spoken, read, list } = r.languages;
  const most = dugMost(v, r.chronicle);
  return (
    <>
      <Verso>
        <p class="counted">
          <span>Languages spoken: {spoken}.</span>
          <span>Languages that can be read: {read}.</span>
        </p>
        {most && (
          <p class="stays-open">
            The world stays open. <a href={format({ page: 'observe', seed: v.seed, sheet: { kind: 'town', id: most.town.town }, year: most.year })}>
              {nameOf(v.mounds[most.town.mound]!)} in the year {most.year}
            </a>
          </p>
        )}
        <p class="stays-open">
          Others lie on the <a href={format({ page: 'title' })}>first page</a>.
        </p>
      </Verso>
      <Recto>
        <p class="running">What lay on the desk</p>
        <table class="languages">
          <thead class="unseen">
            <tr>
              <th scope="col">What its speakers called themselves</th>
              <th scope="col">Words</th>
              <th scope="col">Read</th>
            </tr>
          </thead>
          <tbody>
            {list.map((l, i) => (
              <tr key={i}>
                <td>
                  <Word form={l.name} id={`end/language/${i}`} />
                </td>
                <td>
                  {l.words} {l.words === 1 ? 'word' : 'words'}
                </td>
                <td>{l.share <= 0 ? 'none read' : `${Math.max(1, Math.round(100 * l.share))} in 100 read`}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Recto>
    </>
  );
}
