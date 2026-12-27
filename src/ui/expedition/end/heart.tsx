/**
 * What the last speaker says by heart: as it is said now, as it was when somebody last knew what it was, and the way between. Every
 * line of today is tied to the one it comes from; a line without a thread was lost.
 */
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import type { Reveal, RhymeReveal, View } from '../../../game/types.ts';
import { scholar } from '../../../tongue/phon/index.ts';
import type { Form } from '../../../tongue/types.ts';
import { hush, saying } from '../../parts/hear.tsx';
import { chant } from '../house/voice.ts';
import { byHeart, count, typeset, upper } from '../words.tsx';
import { linesBack, wayDown } from './truth.ts';

/** Between the two there is room for the threads. */
const BETWEEN = 84;
/** A pupil of the school in which it was sung for the last time. */
const PUPIL = { sex: 'f', age: 9 } as const;
const GROWN = { sex: 'm', age: 40 } as const;

/** How it was at the beginning, for the head over it: the year follows. */
const THEN: Record<RhymeReveal['which'], string> = { row: 'as children sang it', count: 'as it was counted', door: 'as it was written' };

/** About how wide a word is, in the size of its letters. Marks above and below take no room. */
const breadth = (word: string): number => [...word.normalize('NFD').replace(/\p{M}/gu, '')].reduce((n, c) => n + (/[iıɪlɾrtfjʷʔˀ]/.test(c) ? 0.33 : /[mwæœ]/.test(c) ? 0.8 : 0.54), 0);

type Side = 'now' | 'then';
type Lines = readonly (readonly Form[])[];

export function Heart({ v, r, no }: { v: View; r: Reveal; no: number }) {
  const rhyme = r.rhymes![no]!;
  // A single line is taken word by word: there each word has its own fate.
  const single = rhyme.was.length === 1;
  const rows = (lines: Lines): Lines => (single ? lines.flat().map((w) => [w]) : lines);
  const lines = useMemo((): Record<Side, Lines> => ({ now: rows(rhyme.now), then: rows(rhyme.was) }), [rhyme]);
  const back = useMemo(() => linesBack(lines.now, lines.then), [lines]);
  const way = useMemo(() => wayDown(rhyme.way), [rhyme]);
  const [over, setOver] = useState<[side: Side, line: number] | undefined>();
  const heard = new Set((rhyme.heard ?? []).flatMap((l) => rows([l]).map((x) => x.join(' '))));
  const missed = lines.now.map((l) => !heard.has(l.join(' ')));
  const never = missed.filter(Boolean).length;
  const high = single ? 40 : 30;
  const who: Record<Side, { sex: 'm' | 'f'; age: number }> = { now: v.speaker.who, then: rhyme.which === 'row' ? PUPIL : GROWN };
  const key = (side: Side): string => `end/heart/${no}/${side}`;

  /** The beat the voice has come to in a line, whether the line is said by itself or with all others. */
  const beatIn = (side: Side, line: number): number | undefined => {
    const s = saying.value;
    if (s?.key === `${key(side)}/${line}`) return s.word;
    if (s?.key !== key(side)) return undefined;
    const beat = s.word - lines[side].slice(0, line).reduce((n, l) => n + l.length, 0);
    return beat >= 0 && beat < lines[side][line]!.length ? beat : undefined;
  };
  /** The line under the hand and its fellow on the other side, by their places; -1 for one that was lost. */
  const pair = over && { now: over[0] === 'now' ? over[1] : back.indexOf(over[1]), then: over[0] === 'then' ? over[1] : (back[over[1]] ?? -1) };
  const pointed = (side: Side, line: number): boolean => pair?.[side] === line;

  /** Whoever says both in turn stops as soon as something else is to be heard, or the page is turned. */
  const turn = useRef(0);
  const [inTurn, setInTurn] = useState(false);
  const alone = (): void => {
    turn.current++;
    setInTurn(false);
  };
  useEffect(() => () => (turn.current++, void hush()), []);
  const both = async (): Promise<void> => {
    const mine = ++turn.current;
    setInTurn(true);
    for (const [i, j] of back.entries())
      for (const [side, line] of [['now', i], ...(j === undefined ? [] : [['then', j]])] as [Side, number][]) {
        await chant([lines[side][line]!], `${key(side)}/${line}`, who[side]);
        if (turn.current !== mine) return;
      }
    setInTurn(false);
  };
  const hearAll = (side: Side) => (
    <button type="button" class="link" onClick={() => (alone(), void chant(side === 'now' ? rhyme.now : rhyme.was, key(side), who[side]))}>
      {saying.value?.key === key(side) ? 'Quiet' : 'Hear it'}
    </button>
  );
  const list = (side: Side) => (
    <ol class={`said-${side}`} style={{ '--beats': Math.max(...lines[side].map((l) => l.length)) }}>
      {lines[side].map((l, i) => {
        const beat = beatIn(side, i);
        const lost = side === 'now' ? missed[i] : !back.includes(i);
        return (
          <li key={i} class={[lost ? 'faint' : '', pointed(side, i) ? 'on' : ''].filter(Boolean).join(' ')}>
            <button type="button" title="Hear it" onPointerEnter={() => setOver([side, i])} onPointerLeave={() => setOver(undefined)} onClick={() => (alone(), void chant([l], `${key(side)}/${i}`, who[side]))}>
              {l.map((w, k) => (
                <span key={k} class={beat === k ? 'on' : undefined}>
                  {scholar(w)}
                </span>
              ))}
            </button>
          </li>
        );
      })}
    </ol>
  );
  const [begun] = way;
  // How wide both sides are together, in the size of their letters: the beats of a side stand under each other.
  const wide = [lines.now, lines.then].reduce((sum, side) => {
    const beats = Array.from({ length: Math.max(...side.map((l) => l.length)) }, (_, k) => Math.max(...side.map((l) => (l[k] ? breadth(scholar(l[k])) : 0))));
    return sum + beats.reduce((a, b) => a + b, 0.72 * (beats.length - 1));
  }, 0);
  return (
    <>
      <div class="verso">
        <h2>{upper(byHeart(rhyme.says))}</h2>
        <div class={`then-now${single ? ' single' : ''}${lines.now[0]!.length + lines.then[0]!.length > 9 ? ' long' : ''}`} style={{ '--between': `${BETWEEN}px`, '--high': `${high}px`, '--wide': wide.toFixed(1) }}>
          <div class="over-now">
            <p class="running">as it is said now</p>
            {hearAll('now')}
          </div>
          <div class="over-then">
            <p class="running">
              {THEN[rhyme.which]}
              {begun?.when ? (/^\d/.test(begun.when) ? ` in ${begun.when}` : ` ${begun.when}`) : ''}
            </p>
            {hearAll('then')}
          </div>
          {list('now')}
          <svg preserveAspectRatio="none" viewBox={`0 0 ${BETWEEN} ${Math.max(lines.now.length, lines.then.length) * high}`} width={BETWEEN} height={Math.max(lines.now.length, lines.then.length) * high} aria-hidden="true">
            {back.map((j, i) => {
              if (j === undefined) return null;
              const [a, b] = [(i + 0.5) * high, (j + 0.5) * high];
              const on = pointed('now', i) || beatIn('now', i) !== undefined || beatIn('then', j) !== undefined;
              return <path key={i} class={on ? 'on' : undefined} d={`M4 ${a}C${BETWEEN * 0.45} ${a} ${BETWEEN * 0.55} ${b} ${BETWEEN - 9} ${b}`} />;
            })}
          </svg>
          {list('then')}
        </div>
        <p class="in-turn">
          <button type="button" class="link" onClick={() => (inTurn ? (alone(), void hush()) : void both())}>
            {inTurn ? 'Quiet' : `Hear both, ${single ? 'word by word' : 'line by line'}`}
          </button>
        </p>
        {(!rhyme.heard || never > 0) && (
          <p class="never">{!rhyme.heard ? 'It never came up on your evenings.' : single ? 'What stands in grey on the left never came up on your evenings.' : `${upper(count(never, 'line'))} of it never came up on your evenings, and ${never === 1 ? 'stands' : 'stand'} in grey on the left.`}</p>
        )}
      </div>
      <div class="recto">
        <p class="running">The way from there to here</p>
        <ol class="way-down">
          {way.map((x, i) => (
            <li key={i}>
              <span class="years">{x.when}</span>
              <div>
                <p>{typeset(x.text)}</p>
                {x.quotes && <p class="quoted">{typeset(`"${x.quotes}"`)}</p>}
              </div>
            </li>
          ))}
        </ol>
      </div>
    </>
  );
}
