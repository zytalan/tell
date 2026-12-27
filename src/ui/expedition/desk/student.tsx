/** The student: what they offer to do, what it costs, what they found, each finding with its reasons, to be taken over or left. */
import { signal } from '@preact/signals';
import type { ComponentChildren } from 'preact';
import { useState } from 'preact/hooks';
import { called } from '../../../desk/plain.ts';
import { WORTH_A_PENCIL } from '../../../desk/notebook.ts';
import type { PieceId } from '../../../desk/types.ts';
import type { Action, DeskView, Found as FoundThings, ReportView, StudentTask, View } from '../../../game/types.ts';
import { aText, GENRE } from '../../../text/kinds.ts';
import type { Genre } from '../../../text/types.ts';
import { bare, scholar } from '../../../tongue/phon/index.ts';
import { act, busy, desk, overnight, view } from '../play.ts';
import { count, inWords, listed, nameOf, upper, withNames } from '../words.tsx';
import { Prose, Sign } from './glyphs.tsx';
import { notebook, open, past, script, typeName, write } from './state.ts';
import { Pieces } from './text.tsx';
import { Word } from './things.tsx';

/** What they could do, as they would say it, and what one gets of it. */
const TASKS: [StudentTask, string, string][] = [
  ['counts', 'Count the signs', 'how many there are, which stand at the beginning of words and which at the end'],
  ['kind', 'Say what kind of script it is', 'letters, syllables or words, by the number of signs and the length of words'],
  ['numbers', 'Look for the figures', 'which signs are numbers, by lists that add up'],
  ['endings', 'Look for endings', 'what changes at the end of words that begin alike'],
  ['grid', 'Lay the signs in a grid', 'signs that share a consonant or a vowel, by endings that change after the same beginning'],
  ['names', 'Look for names of places', 'words that are written at one mound only'],
  ['edges', 'Try which edges fit', 'broken pieces that belong together'],
  ['where', 'Say where to dig next', 'the mounds from which most can be hoped for'],
  ['try', 'Try to read it', 'a night with all lists: sounds for signs, and words that may be known'],
];

const working = signal<string>('');
const why = signal('');
/** Reports that have come while the page is open. */
const brought = signal(0);

async function ask(task: StudentTask, what: string): Promise<void> {
  const n = script.peek()?.script ?? 0;
  why.value = '';
  working.value = what;
  try {
    const found = task === 'try' ? await overnight({ script: n }) : undefined;
    const o = await act({ t: 'student', task, script: n, ...(found ? { found } : {}) });
    if (!o.ok) why.value = o.why;
    // The engine keeps the student's work among the steps that can be taken back.
    else {
      past.value = [...past.peek(), { what: 'the student\u2019s work', actions: 1 }];
      brought.value++;
    }
  } catch (e) {
    why.value = e instanceof Error ? e.message : String(e);
  } finally {
    working.value = '';
  }
}

const sureness = (x: number): string => (x >= 0.8 ? 'Quite sure.' : x >= 0.5 ? 'Thinks so.' : x >= 0.25 ? 'Not sure.' : 'A guess.');

function Joins({ r, d, v }: { r: ReportView; d: DeskView; v: View }) {
  if (!r.joins || r.joins.length === 0) return null;
  const done = (a: number, b: number): boolean => d.joins.some(([x, y]) => (x === a && y === b) || (x === b && y === a));
  const left = r.joins.filter((j) => !done(j.a, j.b));
  return (
    <>
      <ul class="lines-of">
        {r.joins.map((j) => (
          <li key={`${j.a}/${j.b}`}>
            <span>
              Pieces{' '}
              <button type="button" class="link" onClick={() => open({ piece: j.a })}>
                {j.a + 1}
              </button>{' '}
              and{' '}
              <button type="button" class="link" onClick={() => open({ piece: j.b })}>
                {j.b + 1}
              </button>
              <span class="quiet">, {nameOf(v.mounds[v.pieces[j.a]!.mound]!)}</span>
            </span>
            {done(j.a, j.b) ? (
              <button type="button" class="link quiet" disabled={busy.value} onClick={() => void write('parting two pieces', [{ t: 'part', a: j.b }])}>
                Take them apart
              </button>
            ) : (
              <button type="button" class="link" disabled={busy.value} onClick={() => void write('laying two pieces together', [{ t: 'join', a: j.a, b: j.b }])}>
                Lay them together
              </button>
            )}
          </li>
        ))}
      </ul>
      {left.length > 1 && (
        <button type="button" class="step" disabled={busy.value} onClick={() => void write('laying pieces together', left.map((j): Action => ({ t: 'join', a: j.a, b: j.b })))}>
          Lay all of them together
        </button>
      )}
    </>
  );
}

/** What speaks for one word, a line for each reason. Shut, for there are two dozen of them. */
function Because({ why }: { why: readonly string[] | undefined }) {
  if (!why || why.length === 0) return null;
  return (
    <details class="because-of">
      <summary>Why</summary>
      <ul class="because">
        {why.map((w, i) => (
          <li key={i}>
            <Prose text={`${upper(w)}.`} size={18} />
          </li>
        ))}
      </ul>
    </details>
  );
}

/** So many lines of a report are shown before one asks for the rest. */
const LINES = 24;

/** One thing that the student has found of a word, in all its spellings. */
interface Line {
  words: string[];
  is: ComponentChildren;
  sure: number;
  why: readonly string[] | undefined;
  there: boolean;
  /** What is written down when it is taken over. */
  notes: Action[];
}

/** What words may be: the word of a list, the name of a mound, or only what it means. The spellings of one word are one line. */
function linesOf(f: FoundThings, d: DeskView, v: View): Line[] {
  const n = notebook.value!, out = new Map<string, Line>();
  const add = (key: string, word: string, there: boolean, note: Action, x: Pick<Line, 'is' | 'sure' | 'why'>): void => {
    const had = out.get(key);
    if (!had) out.set(key, { ...x, words: [word], there, notes: [note] });
    else out.set(key, { ...had, words: [...had.words, word], there: had.there && there, notes: [...had.notes, note] });
  };
  for (const { word, known, mound, sure, why } of f.equations) {
    const k = known === undefined ? undefined : d.evidence.words[known], m = mound === undefined ? undefined : v.mounds[mound], q = { ...(known === undefined ? {} : { known }), ...(mound === undefined ? {} : { mound }) };
    add(`${known}/${mound}/${sure}`, word, n.equations.some((x) => x.word === word && x.known === known && x.mound === mound), { t: 'equate', word, ...q, hand: 'pencil' }, {
      is: k ? <><i class="ipa">{scholar(k.form)}</i> {called(k.means)}</> : m && <i class="ipa">{nameOf(m)}</i>, sure, why,
    });
  }
  for (const { word, means, sure, why } of f.meanings ?? []) add(`${means}/${sure}`, word, n.meanings.get(word)?.means === means, { t: 'meaning', word, means, hand: 'pencil' }, { is: called(means), sure, why });
  return [...out.values()].sort((a, b) => b.sure - a.sure);
}

const chance = (x: number): string => (x >= 0.75 ? 'quite sure' : x >= WORTH_A_PENCIL ? 'likely' : x >= 0.2 ? 'perhaps' : 'a guess');

/** What the texts seem to be, by kind, the commonest first, with the way to each of them. */
function Kinds({ of }: { of: NonNullable<FoundThings['texts']> }) {
  const by = new Map<Genre, PieceId[]>();
  for (const { kind, piece } of of) by.set(kind, [...new Set([...(by.get(kind) ?? []), piece])]);
  if (by.size === 0) return null;
  return (
    <>
      <p>Of {count(of.length, 'text')} they can say what they seem to be without reading them.</p>
      <ul class="kinds-of">
        {[...by].sort((a, b) => b[1].length - a[1].length).map(([kind, pieces]) => (
          <li key={kind}>
            {upper(pieces.length === 1 ? aText(kind) : `${inWords(pieces.length)} ${GENRE[kind][1]}`)}: <Pieces ids={[...pieces].sort((a, b) => a - b)} />
          </li>
        ))}
      </ul>
    </>
  );
}

function Found({ r, d, v }: { r: ReportView; d: DeskView; v: View }) {
  const [all, setAll] = useState(false);
  const n = notebook.value!;
  const f = r.found;
  if (!f) return null;
  const values = f.values.filter(([type]) => d.signs.types[type]).sort((a, b) => b[2] - a[2]).slice(0, 40);
  const lines = linesOf(f, d, v), some = all || lines.length <= LINES + 2 ? lines : lines.slice(0, LINES);
  if (values.length + lines.length === 0 && r.task !== 'numbers') return null;
  const likely = r.task === 'numbers' || [...values.map((x) => x[2]), ...lines.map((x) => x.sure)].some((x) => x >= WORTH_A_PENCIL);
  return (
    <>
      {f.texts && <Kinds of={f.texts} />}
      {some.length > 0 && (
        <ul class="lines-of">
          {some.map((x, i) => (
            <li key={i}>
              <Word of={x.words[0]!} says={false} />
              <span class="is">
                {x.is} <small>{chance(x.sure)}{x.words.length > 1 && `, also in ${x.words.length === 2 ? 'another spelling' : `${inWords(x.words.length - 1)} other spellings`}`}</small>
              </span>
              {x.there ? (
                <span class="quiet">in the notebook</span>
              ) : (
                <button type="button" class="link" onClick={() => void write('a line of the student', x.notes)}>
                  Pencil it in
                </button>
              )}
              <Because why={x.why} />
            </li>
          ))}
        </ul>
      )}
      {some.length < lines.length && (
        <button type="button" class="link more" onClick={() => setAll(true)}>
          {lines.length - some.length} more
        </button>
      )}
      {values.length > 0 && (
        <ul class="values-of">
          {values.map(([type, form, sure]) => {
            const has = n.values.get(type)?.value;
            const there = has?.t === 'sound' && has.form === bare(form);
            return (
              <li key={type}>
                <button type="button" class={`c s${type}${there ? ' there' : ''}`} data-s={type} disabled={there} title={`${typeName(type)}, ${chance(sure)}. ${there ? 'In the notebook' : 'Pencil it in'}`} onClick={() => void write('a line of the student', [{ t: 'value', type, value: { t: 'sound', form }, hand: 'pencil' }])}>
                  <Sign type={type} size={26} />
                  <span class={`v ${sure >= WORTH_A_PENCIL ? '' : 'pencil'}`}>{scholar(form)}</span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
      {likely && (
        <button type="button" class="step" disabled={busy.value} onClick={() => void write('what the student found', [{ t: 'jot', report: r.id }])}>
          {r.task === 'numbers' ? 'Take it over, in pencil' : 'Take over what is likely, in pencil'}
        </button>
      )}
    </>
  );
}

export function StudentSheet() {
  const d = desk.value;
  const v = view.value;
  const s = script.value;
  if (!d || !v || !notebook.value) return null;
  const may = v.may.student;
  // Without a text only the ground is left to think about.
  const tasks = s ? TASKS : TASKS.filter(([task]) => task === 'where');
  return (
    <article class="student-sheet">
      <header>
        <h1>The student</h1>
        <p class="quiet">
          {may !== true ? may : v.student.free > 0 ? `Has time for ${count(v.student.free, 'piece')} of work this autumn. They know as much as you, are quicker, and may be wrong.` : 'Has done what there was time for. Every further piece of work costs one of the team-weeks that are left, and they would be there next summer.'}
        </p>
      </header>
      {may === true && (
        <ul class="tasks">
          {tasks.map(([task, what, gives]) => (
            <li key={task}>
              <button type="button" disabled={busy.value || working.value !== ''} onClick={() => void ask(task, what)}>
                {what}
              </button>
              <span class="quiet">{working.value === what ? 'Is at it. You can go on meanwhile.' : gives}</span>
            </li>
          ))}
        </ul>
      )}
      {s && <p class="quiet scope">All but the edges is about the script at hand, script {s.name}.</p>}
      {why.value && (
        <p class="refused" role="alert">
          {why.value}
        </p>
      )}
      <ol class="found-reports">
        {[...v.student.done].reverse().map((r) => (
          <li key={r.id}>
            <h2>
              <Prose text={withNames(upper(r.what), v)} size={21} />
            </h2>
            <p class="quiet">
              {TASKS.find(([t]) => t === r.task)?.[1]}
              {r.task === 'edges' || r.script === '' ? '' : `, script ${r.script}`}, year {r.year}. {sureness(r.sure)}
            </p>
            {!r.joins && r.why.length > 0 && r.task !== 'names' && (
              <ul class="because">
                {r.why.map((w, i) => (
                  <li key={i}>
                    <Prose text={`${withNames(upper(w), v)}.`} size={18} />
                  </li>
                ))}
              </ul>
            )}
            <Joins r={r} d={d} v={v} />
            <Found r={r} d={d} v={v} />
            {r.mounds && r.mounds.length > 1 && <p>After it {listed(r.mounds.slice(1, 5).map((m) => nameOf(v.mounds[m]!)))}.</p>}
          </li>
        ))}
      </ol>
    </article>
  );
}
