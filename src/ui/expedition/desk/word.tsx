/**
 * The card of a word. Above, its signs with a field for the value under each. Then the company it keeps, and the question on which
 * the game turns: what is it? The words one was told for a meaning lie under the signs, cut into sounds.
 */
import { signal } from '@preact/signals';
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { NUMBERS } from '../../../desk/common.ts';
import { called, isKind } from '../../../desk/plain.ts';
import type { Hand, TextWord, TypeId, Value } from '../../../desk/types.ts';
import type { DeskView, View } from '../../../game/types.ts';
import { scholar } from '../../../tongue/phon/index.ts';
import type { Form } from '../../../tongue/types.ts';
import { Hear } from '../../parts/hear.tsx';
import { desk, view } from '../play.ts';
import { count, layerOf, listed, nameOf, numeral, upper } from '../words.tsx';
import { company, concordance, formsOf, homes, keyOf, sameEnd, telling, times, typesOf, type Context, type Corpus, type WordCard } from './corpus.ts';
import { figureDrawn, Ink, Sign } from './glyphs.tsx';
import { Echo, Follows, held, hold, Laid, panelOpen, trying } from './match.tsx';
import { candidatesFor, candidatesOf, findMeanings, kindred, opened, readWord, reasonsFor, soundOf, soundsLike, written, type Candidate } from './reading.ts';
import { askEye, belief, corpus, eye, figureAt, heard, looking, notebook, open, setValue, shown, spot, sums, tried, typeName, write } from './state.ts';
import { unfolded } from './object.tsx';
import { bringIn, Says } from './text.tsx';
import { SignOf, Word } from './things.tsx';
import { readTyped } from './typed.ts';

/** The meaning one is trying for each word, as long as the page lives: one comes back to a word ten times. */
const asked = signal<ReadonlyMap<string, string>>(new Map());
const ask = (word: string, means: string | undefined): void => {
  const next = new Map(asked.peek());
  if (means === undefined) next.delete(word);
  else next.set(word, means);
  hold(undefined);
  asked.value = next;
};

// ---------------------------------------------------------------------------------------------------------------
// The head: signs and values
// ---------------------------------------------------------------------------------------------------------------

/** What was typed under a sign: a sound, a number, or the stroke that parts words. */
export function valueOf(text: string, known: ReadonlySet<number>): { value?: Value; wrong?: string } {
  const t = text.trim();
  if (t === '') return {};
  if (/^\d+$/.test(t)) return { value: { t: 'num', n: Number(t) } };
  if (t === '|') return { value: { t: 'divider' } };
  const r = readTyped(t, known);
  return r.wrong !== undefined || r.form === '' ? { wrong: r.wrong ?? t } : { value: { t: 'sound', form: r.form } };
}

/** The value under a sign, to be written over. While one types, the whole desk reads with it. */
export function ValueField({ type, label }: { type: TypeId; label: string }) {
  const n = notebook.value!;
  const v = n.values.get(type);
  const would = tried.value?.get(type);
  const [text, setText] = useState<string | undefined>();
  const [wrong, setWrong] = useState(false);
  const known = heard.value;
  const el = useRef<HTMLInputElement>(null);
  const now = text ?? (v ? (v.value.t === 'sound' ? scholar(v.value.form) : written(v.value)) : '');
  const put = (x: string): void => {
    kept.current = false;
    setText(x);
    const r = valueOf(x, known);
    setWrong(r.wrong !== undefined);
    hold(undefined);
    tried.value = r.value?.t === 'sound' ? new Map([[type, r.value.form]]) : undefined;
  };
  const over = (): void => {
    setText(undefined);
    setWrong(false);
    tried.value = undefined;
  };
  /** Going on to the next field leaves this one, and leaving it writes: the second time there is nothing left to write. */
  const kept = useRef(false);
  const keep = (hand: Hand): void => {
    if (kept.current || (text === undefined && hand === 'pencil')) return;
    const r = valueOf(now, known);
    if (r.wrong !== undefined) return;
    kept.current = true;
    over();
    if (r.value === undefined && !v) return;
    void setValue(type, r.value, hand);
  };
  return (
    <input
      ref={el}
      data-value
      class={`${text !== undefined ? 'typing' : would !== undefined ? 'trial' : (v?.hand ?? 'none')}${wrong ? ' wrong' : ''}`}
      aria-label={label}
      title="A sound, or a number. Enter writes it in pencil, with the control key in ink."
      placeholder={would !== undefined && text === undefined ? scholar(would) : '·'}
      value={would !== undefined && text === undefined ? scholar(would) : now}
      spellcheck={false}
      autocomplete="off"
      autocapitalize="off"
      onInput={(e) => put(e.currentTarget.value)}
      onBlur={() => (text !== undefined ? (valueOf(now, known).wrong === undefined ? keep('pencil') : over()) : undefined)}
      onKeyDown={(e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          keep(e.ctrlKey || e.metaKey ? 'ink' : 'pencil');
          // On to the next sign, as in a crossword.
          const all = [...document.querySelectorAll<HTMLInputElement>('.in-hand input[data-value]')];
          const next = all[all.indexOf(e.currentTarget) + 1];
          if (next) next.focus();
          else e.currentTarget.blur();
        } else if (e.key === 'Escape') {
          e.preventDefault();
          over();
          e.currentTarget.value = v ? written(v.value) : '';
          setTimeout(() => el.current?.blur());
        } else if ((e.key === 'ArrowRight' || e.key === 'ArrowLeft') && text === undefined) {
          const all = [...document.querySelectorAll<HTMLInputElement>('.in-hand input[data-value]')];
          const next = all[all.indexOf(e.currentTarget) + (e.key === 'ArrowRight' ? 1 : -1)];
          if (next) {
            e.preventDefault();
            next.focus();
          }
        }
      }}
      onFocus={(e) => {
        kept.current = false;
        e.currentTarget.select();
      }}
    />
  );
}

function Head({ word, w }: { word: string; w: WordCard | undefined }) {
  const b = belief.value!;
  const types = typesOf(word);
  const r = readWord({ types, figure: false }, b);
  const sound = soundOf(r);
  const at = spot.value;
  const size = types.length > 9 ? 27 : types.length > 7 ? 33 : types.length > 5 ? 40 : 48;
  return (
    <header>
      <p class="what">
        <span>{w ? `${upper(times(w.count))} in the texts` : 'Not in the texts any more'}</span>
        <button type="button" onClick={() => open({ card: undefined })} title="Put the card away (Esc)">
          Put away
        </button>
      </p>
      <div class="under-signs big" data-w={word}>
        {types.map((t, i) => (
          <span key={`${i}/${t}`} class={`c s${t}${at?.sign === i ? ' at' : ''}`} data-s={t}>
            <button type="button" title={`${typeName(t)}. Open its card`} onClick={() => open({ card: { t: 'sign', type: t } })}>
              <Sign type={t} size={size} />
            </button>
            <ValueField type={t} label={`Value of ${typeName(t)}`} />
          </span>
        ))}
      </div>
      <p class="reads">
        {sound === undefined && r.means === undefined && r.name === undefined ? <span class="none">{r.cells.length === 1 && r.complete ? 'A word of one sign.' : r.sounds.some((s) => s !== null) ? 'Not all of its signs have a sound.' : 'None of its signs has a sound yet.'}</span> : <Says r={r} />}
        {sound !== undefined && <Hear say={[sound]} what={scholar(sound)} />}
      </p>
    </header>
  );
}

// ---------------------------------------------------------------------------------------------------------------
// What is it?
// ---------------------------------------------------------------------------------------------------------------

function Company({ c, w, v }: { c: Corpus; w: WordCard; v: View }) {
  const said = company(c, w, (m) => nameOf(v.mounds[m]!));
  if (said.length === 0) return null;
  return (
    <p class="company">
      {said.map((x, i) => (
        <span key={i}>
          {i === 0 ? upper(x.text) : x.text}
          {x.picture !== undefined && (
            <>
              {' '}
              <SignOf type={x.picture} size={26} />
            </>
          )}
          {i < said.length - 1 ? ', ' : '.'}
        </span>
      ))}
    </p>
  );
}

/** What was written down for this word already. */
function Matched({ word, d }: { word: string; d: DeskView }) {
  const q = notebook.value!.equations.find((x) => x.word === word);
  const said = notebook.value!.meanings.get(word);
  if (!q && !said) return null;
  const k = q?.known === undefined ? undefined : d.evidence.words[q.known];
  const mound = q?.mound === undefined ? undefined : view.value?.mounds[q.mound];
  return (
    <div class="matched">
      {q && (
        <p>
          Matched with {k ? <><i class="ipa">{scholar(k.form)}</i> {called(k.means)}, {d.evidence.sources[k.source]?.title}</> : mound && <>the name of the mound, <i class="ipa">{nameOf(mound)}</i></>}, in {q.hand}.{' '}
          {q.hand === 'pencil' && (
            <button type="button" class="link" onClick={() => void write('the ink', [{ t: 'equate', word, ...(q.known === undefined ? {} : { known: q.known }), ...(q.mound === undefined ? {} : { mound: q.mound }), hand: 'ink' }, ...typesOf(word).filter((t, i, all) => all.indexOf(t) === i).flatMap((t) => { const x = notebook.peek()!.values.get(t); return x && x.hand === 'pencil' ? [{ t: 'value' as const, type: t, value: x.value, hand: 'ink' as const }] : []; })])}>
              Ink it
            </button>
          )}{' '}
          <button type="button" class="link" onClick={() => void write('striking it out', [{ t: 'unequate', word }])}>
            Strike it out
          </button>
        </p>
      )}
      {said && (
        <p>
          {isKind(said.means) ? 'It is' : 'It means'} {called(said.means)}, in {said.hand}.{' '}
          {said.hand === 'pencil' && (
            <button type="button" class="link" onClick={() => void write('the ink', [{ t: 'meaning', word, means: said.means, hand: 'ink' }])}>
              Ink it
            </button>
          )}{' '}
          <button type="button" class="link" onClick={() => void write('striking it out', [{ t: 'meaning', word }])}>
            Strike it out
          </button>
        </p>
      )}
    </div>
  );
}

/** So many words are laid out before one asks for the rest. */
const ROWS = 9;
/** Words of the lists under the signs. Those that cannot be laid under them come last and are faint. */
function Rows({ word, list, plain }: { word: string; list: readonly Candidate[]; plain?: boolean }) {
  const [all, setAll] = useState(false);
  const q = notebook.value!.equations.find((x) => x.word === word);
  const some = all || list.length <= ROWS + 2 ? list : list.slice(0, ROWS);
  return (
    <>
      <ul class="laid-under">
        {some.map((x) => (
          <Laid key={`${x.known}/${x.mound}`} word={word} c={x} written={q !== undefined && q.known === x.known && q.mound === x.mound} plain={plain ?? false} />
        ))}
      </ul>
      {some.length < list.length && (
        <button type="button" class="link more" onClick={() => setAll(true)}>
          {list.length - some.length} more
        </button>
      )}
    </>
  );
}

function Question({ w, d, c }: { w: WordCard; d: DeskView; c: Corpus }) {
  const n = notebook.value!;
  const e = d.evidence;
  const q = n.equations.find((x) => x.word === w.key);
  const known = q?.known === undefined ? undefined : e.words[q.known]?.means;
  const means = asked.value.get(w.key) ?? n.meanings.get(w.key)?.means ?? known;
  const [text, setText] = useState('');
  const [at, setAt] = useState(0);
  const [named, setNamed] = useState(false);
  const found = useMemo(() => findMeanings(e, text), [e, text]);
  const see = shown.value;
  const reasons = useMemo(() => reasonsFor(c, w, see, sums.value, figureAt).map((r) => ({ ...r, list: candidatesFor(e, n, w.key, ...r.means) })), [e, c, w, see, sums.value, n]);
  const unseen = [...w.beside].sort((a, b) => b[1] - a[1]).filter(([t]) => !n.values.has(t) && !eye.value.has(t))[0]?.[0];
  // Of a number one can ask which it is, and of a town whether it is on the map.
  const list = useMemo((): Candidate[] => (means === undefined ? [] : means === 'name:settlement' ? candidatesOf(e, n, w.key, homes(w)) : candidatesFor(e, n, w.key, ...(means === 'number' ? NUMBERS.values() : [means]))), [e, n, w, means]);
  const names = useMemo(() => (means === undefined ? candidatesOf(e, n, w.key, homes(w)) : []), [e, n, w, means]);
  const tells = homes(w).some((m) => telling(c, w, m) > 1.5);
  const echo = useMemo(() => {
    const there = new Set(reasons.flatMap((r) => r.list.map((x) => x.known)));
    return means === undefined ? soundsLike(e, n, w, see, 7).filter((x) => x.known === undefined || !there.has(x.known)) : [];
  }, [e, n, w, see, means, reasons]);
  const akin = useMemo(() => (means !== undefined && list.length === 0 ? kindred(e, means) : []), [e, means, list]);
  const take = (m: string): void => {
    ask(w.key, m);
    setText('');
    setAt(0);
  };
  const free = means === undefined && text === '';
  return (
    <section class="question">
      <h3>What is it?</h3>
      {means !== undefined && text === '' ? (
        <p class="meant">
          <span>Perhaps {called(means)}.</span>
          <button type="button" class="link" onClick={() => ask(w.key, undefined)}>
            Something else
          </button>
          {n.meanings.get(w.key)?.means !== means && known !== means && (
            <button type="button" class="link" title={isKind(means) ? undefined : 'The meaning without a word of today'} onClick={() => void write('the meaning', [{ t: 'meaning', word: w.key, means }])}>
              {isKind(means) ? 'Write it down' : 'Write only the meaning'}
            </button>
          )}
        </p>
      ) : (
        <div class="seek">
          <input
            type="text"
            placeholder="A meaning, in English"
            aria-label="A meaning, in English"
            value={text}
            spellcheck={false}
            autocomplete="off"
            onInput={(ev) => {
              setText(ev.currentTarget.value);
              setAt(0);
            }}
            onKeyDown={(ev) => {
              if (ev.key === 'ArrowDown') setAt(Math.min(found.length - 1, at + 1));
              else if (ev.key === 'ArrowUp') setAt(Math.max(0, at - 1));
              else if (ev.key === 'Enter' && found[at]) take(found[at]!.means);
              else if (ev.key === 'Escape') {
                setText('');
                ev.currentTarget.blur();
              } else return;
              ev.preventDefault();
            }}
          />
          {found.length > 0 && (
            <ul class="found" role="listbox">
              {found.map((m, i) => (
                <li key={m.means} role="option" aria-selected={i === at}>
                  <button type="button" onClick={() => take(m.means)}>
                    {m.en} {!isKind(m.means) && <small>{m.lists === 0 ? 'nobody told a word for it' : m.lists === 1 ? 'in one list' : `in ${m.lists} lists`}</small>}
                  </button>
                </li>
              ))}
            </ul>
          )}
          {text !== '' && found.length === 0 && <p class="quiet">Nothing by that name.</p>}
        </div>
      )}
      {list.length > 0 && <Rows word={w.key} list={list} plain={means === undefined || !isKind(means)} />}
      {means !== undefined && !isKind(means) && list.length === 0 && (
        <p>
          Nobody told a word for it.{' '}
          {akin.length > 0 && (
            <>
              Akin to it, and told:{' '}
              {akin.map((m, i) => (
                <span key={m.means}>
                  {i > 0 && ', '}
                  <button type="button" class="link" onClick={() => take(m.means)}>
                    {m.en}
                  </button>
                </span>
              ))}
              .
            </>
          )}
        </p>
      )}
      {free && echo.length > 0 && (
        <>
          <p class="lead">What one can read of it sounds like</p>
          <Rows word={w.key} list={echo} />
        </>
      )}
      {free &&
        reasons.map((r) => (
          <div key={r.says}>
            <p class="lead">
              If it is {r.says}
              {r.picture !== undefined && (
                <>
                  , <SignOf type={r.picture} size={24} />
                </>
              )}
              {r.list.length > 0 ? ':' : '.'}
            </p>
            {r.list.length > 0 ? <Rows word={w.key} list={r.list} /> : <p class="quiet">Nobody told a word for {listed(r.means.map(called))}.</p>}
          </div>
        ))}
      {free && unseen !== undefined && (
        <p class="unseen-picture">
          {looking.value.has(unseen) ? (
            <>
              The student is looking at <SignOf type={unseen} size={24} />.
            </>
          ) : (
            <>
              Nobody has said what <SignOf type={unseen} size={24} /> shows.{' '}
              <button type="button" class="link" onClick={() => open({ card: { t: 'sign', type: unseen } })}>
                Look at it
              </button>{' '}
              or{' '}
              <button type="button" class="link" onClick={() => void askEye(unseen)}>
                ask the student
              </button>
              .
            </>
          )}
        </p>
      )}
      {free && names.length > 0 && (tells || named) && (
        <>
          <p class="lead">If it is the name of the place where it was found:</p>
          <Rows word={w.key} list={names} />
        </>
      )}
      {free && names.length > 0 && !tells && !named && (
        <p class="quiet">
          <button type="button" class="link" onClick={() => setNamed(true)}>
            Is it the name of the place?
          </button>
        </p>
      )}
    </section>
  );
}

// ---------------------------------------------------------------------------------------------------------------
// Forms, places
// ---------------------------------------------------------------------------------------------------------------

function Forms({ c, w }: { c: Corpus; w: string }) {
  const b = belief.value!;
  const f = useMemo(() => formsOf(c, w), [c, w]);
  const [all, setAll] = useState(false);
  if (!f || f.forms.length < 2) return null;
  const list = all ? f.forms : f.forms.slice(0, 9);
  return (
    <section class="forms">
      <h3>The same beginning</h3>
      <ul>
        {list.map((x) => (
          <li key={x.key} class={x.key === w ? 'now' : undefined}>
            <button type="button" data-w={x.key} onClick={() => open({ card: { t: 'word', word: x.key } })}>
              <span class="cells">
                {f.stem.map((t, i) => (
                  <span key={i} class={`c stem s${t}`}>
                    <Sign type={t} size={21} />
                  </span>
                ))}
                {x.end.map((t, i) => (
                  <span key={`e${i}`} class={`c s${t}`}>
                    <Sign type={t} size={21} />
                  </span>
                ))}
              </span>
              <span class="n">{x.count}</span>
              <Says r={readWord({ types: typesOf(x.key), figure: false }, b)} />
            </button>
          </li>
        ))}
      </ul>
      {f.forms.length > list.length && (
        <button type="button" class="link more" onClick={() => setAll(true)}>
          {f.forms.length - list.length} more
        </button>
      )}
    </section>
  );
}

/** Many words with one end: a case, a plural, or what names of places end in. */
function SameEnd({ c, w }: { c: Corpus; w: string }) {
  const [all, setAll] = useState(false);
  const f = useMemo(() => sameEnd(c, w), [c, w]);
  if (!f) return null;
  return (
    <section class="same-end">
      <h3>The same end</h3>
      <p class="quiet">
        {f.words.length === 1 ? 'One other word ends' : `${upper(count(f.words.length, 'other word'))} end`} in{' '}
        <span class="cells">
          {f.end.map((t, i) => (
            <SignOf key={i} type={t} size={22} />
          ))}
        </span>
      </p>
      <ul class="with-count">
        {(all ? f.words : f.words.slice(0, 5)).map((x) => (
          <li key={x.key}>
            <Word of={x.key} size={21} />
            <small>{x.count}</small>
          </li>
        ))}
      </ul>
      {!all && f.words.length > 5 && (
        <button type="button" class="link more" onClick={() => setAll(true)}>
          {f.words.length - 5} more
        </button>
      )}
    </section>
  );
}

/** A word of the surroundings, small: its signs, and under them what is known of it. */
function Mini({ d, w }: { d: DeskView; w: TextWord }) {
  const r = readWord(w, belief.value!);
  const word = !w.figure && !w.picture && !w.types.includes(-1);
  return (
    <span class="mini" data-w={word ? keyOf(w.types) : undefined}>
      <span class="cells">
        {(w.figure && figureDrawn(d.evidence, w.signs, w.types, 18)) ||
          w.signs.map((id, i) => (
            <span key={i} class={`c s${w.types[i]}`}>
              <Ink e={d.evidence} id={id} size={18} />
            </span>
          ))}
      </span>
      <span class="says">{r.number ?? (r.means !== undefined || r.name !== undefined ? <Says r={{ ...r, complete: false }} /> : '')}</span>
    </span>
  );
}

const SOME = 10;
export function Places({ d, v, list }: { d: DeskView; v: View; list: readonly Context[] }) {
  const [all, setAll] = useState(false);
  const go = (x: Context): void => {
    open({ piece: x.piece });
    spot.value = { piece: x.piece, block: x.block, word: x.word, sign: 0 };
    unfolded.value = false;
    setTimeout(() => bringIn([...document.querySelectorAll(`.text [data-at="${x.block}.${x.word}"]`)], true), 30);
  };
  return (
    <>
      <ol class="places-of">
        {(all ? list : list.slice(0, SOME)).map((x) => {
          const p = v.pieces[x.piece]!;
          const layer = p.context === undefined ? undefined : layerOf(v, v.contexts[p.context]!.layer);
          return (
            <li key={`${x.text}/${x.word}`}>
              <button type="button" onClick={() => go(x)} title={`Piece ${x.piece + 1}, line ${x.line + 1}`}>
                <span class="where">
                  {x.piece + 1} {nameOf(v.mounds[x.mound]!)}
                  {layer ? ` ${numeral(layer)}` : ''}
                </span>
                <span class="left">
                  {x.left.map((w, i) => (
                    <Mini key={i} d={d} w={w} />
                  ))}
                </span>
                <span class="mid">
                  <Mini d={d} w={x.here} />
                </span>
                <span class="right">
                  {x.right.map((w, i) => (
                    <Mini key={i} d={d} w={w} />
                  ))}
                </span>
              </button>
            </li>
          );
        })}
      </ol>
      {!all && list.length > SOME && (
        <button type="button" class="link more" onClick={() => setAll(true)}>
          {list.length - SOME} more
        </button>
      )}
    </>
  );
}

/** Other words that can be read now because of the signs of this one: where to go on. */
function Onward({ w, d, c }: { w: WordCard; d: DeskView; c: Corpus }) {
  const n = notebook.value!;
  const list = useMemo(() => {
    const mine = new Map<TypeId, Form>();
    for (const t of w.types) {
      const v = n.values.get(t)?.value;
      if (v?.t === 'sound') mine.set(t, v.form);
    }
    return mine.size === 0 ? [] : opened(c, d.evidence, n, mine, 7).filter((x) => x.word !== w.key);
  }, [w, d.evidence, c, n]);
  if (list.length === 0 || !n.equations.some((q) => q.word === w.key)) return null;
  return (
    <section class="onward">
      <h3>With its signs one can read</h3>
      <ul class="echoes">
        {list.map((o) => (
          <Echo key={o.word} word={o.word} sounds={o.sounds} times={o.count} like={o.like} />
        ))}
      </ul>
    </section>
  );
}

export function WordPage({ word }: { word: string }) {
  const d = desk.value;
  const v = view.value;
  const c = corpus.value;
  const body = useRef<HTMLDivElement>(null);
  const w = c?.words.get(word);
  const places = useMemo(() => (c ? concordance(c, word) : []), [c, word]);
  // Another word is another card: nothing of the last one is held, and it is read from the top.
  useEffect(() => {
    if (held.peek() && held.peek()!.word !== word) hold(undefined);
    body.current?.scrollTo(0, 0);
  }, [word]);
  if (!d || !v || !c || !belief.value) return null;
  const types = typesOf(word);
  const col = Math.max(30, Math.min(62, Math.floor(372 / types.length)));
  return (
    <article class={`index-card word-card${types.length * col <= 190 ? ' short' : ''}`} style={{ '--col': `${col}px`, '--n': types.length }}>
      <Head word={word} w={w} />
      <div class="body" ref={body}>
        {w && <Company c={c} w={w} v={v} />}
        <Matched word={word} d={d} />
        {w && <Onward w={w} d={d} c={c} />}
        {w && <Question key={word} w={w} d={d} c={c} />}
        <Forms key={`f${word}`} c={c} w={word} />
        <SameEnd key={`e${word}`} c={c} w={word} />
        {places.length > 0 && (
          <section>
            <h3>Where it stands</h3>
            <Places key={word} d={d} v={v} list={places} />
          </section>
        )}
      </div>
      {panelOpen.value && trying.value!.word === word && <Follows />}
    </article>
  );
}
