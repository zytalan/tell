/**
 * What the last speaker says by heart: as it is said now, as it was when somebody last knew what it was, and the way between. Every
 * line of today is tied to the one it comes from; a line without a thread was lost.
 */
import { useMemo, useState } from 'preact/hooks';
import type { Reveal, View } from '../../../game/types.ts';
import { scholar } from '../../../tongue/phon/index.ts';
import type { Form } from '../../../tongue/types.ts';
import { saying } from '../../parts/hear.tsx';
import { HearAll } from '../heart.tsx';
import { chant } from '../house/voice.ts';
import { byHeart, count, typeset, upper } from '../words.tsx';
import { dated, linesBack } from './truth.ts';

/** Between the two there is room for the threads. */
const BETWEEN = 58;
/** A pupil of the school in which it was sung for the last time. */
const PUPIL = { sex: 'f', age: 9 } as const;
const GROWN = { sex: 'm', age: 40 } as const;

type Lines = readonly (readonly Form[])[];

export function Heart({ v, r, no }: { v: View; r: Reveal; no: number }) {
  const rhyme = r.rhymes![no]!;
  // A single line is taken word by word: there each word has its own fate.
  const single = rhyme.was.length === 1;
  const rows = (lines: Lines): Lines => (single ? lines.flat().map((w) => [w]) : lines);
  const [now, was] = useMemo(() => [rows(rhyme.now), rows(rhyme.was)], [rhyme]);
  const back = useMemo(() => linesBack(now, was), [now, was]);
  const [over, setOver] = useState<[side: 'now' | 'was', line: number] | undefined>();
  const heard = new Set((rhyme.heard ?? []).flatMap((l) => rows([l]).map((x) => x.join(' '))));
  const missed = now.map((l) => !heard.has(l.join(' ')));
  const from = dated(rhyme.way[0] ?? '').year;
  const high = single ? 40 : 31;
  const lit = (i: number, j: number): boolean => (over ? (over[0] === 'now' ? over[1] === i : over[1] === j) : said('now', i, now) || said('was', j, was));
  const key = (side: 'now' | 'was'): string => `end/heart/${no}/${side}`;
  /** Whether the voice is at this line. */
  const said = (side: 'now' | 'was', line: number, lines: Lines): boolean => {
    const s = saying.value;
    if (s?.key === `${key(side)}/${line}`) return true;
    if (s?.key !== key(side)) return false;
    const before = lines.slice(0, line).reduce((n, l) => n + l.length, 0);
    return s.word >= before && s.word < before + lines[line]!.length;
  };
  const then = rhyme.which === 'row' ? PUPIL : GROWN;
  const side = (which: 'now' | 'was', lines: Lines) => (
    <ol class={which} style={{ '--high': `${high}px` }}>
      {lines.map((l, i) => (
        <li key={i} class={`${which === 'now' && missed[i] ? 'missed' : ''}${which === 'was' && !back.includes(i) ? ' lost' : ''}${said(which, i, lines) ? ' on' : ''}`}>
          <button type="button" title="Hear it" onPointerEnter={() => setOver([which, i])} onPointerLeave={() => setOver(undefined)} onClick={() => void chant([l], `${key(which)}/${i}`, which === 'now' ? v.speaker.who : then)}>
            {l.map((w, k) => (
              <span key={k}>{scholar(w)}</span>
            ))}
          </button>
        </li>
      ))}
    </ol>
  );
  const never = missed.filter(Boolean).length;
  return (
    <>
      <div class="verso">
        <h2>{upper(byHeart(rhyme.says))}</h2>
        <div class={`then-now${single ? ' single' : ''}`} style={{ '--between': `${BETWEEN}px` }}>
          <p class="running">as it is said now</p>
          <span />
          <p class="running">as it was{from === undefined ? ' then' : ` in ${from}`}</p>
          {side('now', now)}
          <svg width={BETWEEN} height={Math.max(now.length, was.length) * high} aria-hidden="true">
            {back.map((j, i) => {
              if (j === undefined) return null;
              const [a, b] = [(i + 0.5) * high, (j + 0.5) * high];
              return <path key={i} class={lit(i, j) ? 'on' : undefined} d={`M4 ${a}C${BETWEEN * 0.45} ${a} ${BETWEEN * 0.55} ${b} ${BETWEEN - 8} ${b}`} />;
            })}
          </svg>
          {side('was', was)}
          <p class="hear-it">
            <HearAll lines={rhyme.now} id={key('now')} who={v.speaker.who} />
          </p>
          <span />
          <p class="hear-it">
            <HearAll lines={rhyme.was} id={key('was')} who={then} />
          </p>
        </div>
        {(!rhyme.heard || never > 0) && (
          <p class="never">{!rhyme.heard ? 'It never came up on your evenings.' : single ? 'What stands in grey never came up on your evenings.' : `${upper(count(never, 'line'))} of it never came up on your evenings, and ${never === 1 ? 'stands' : 'stand'} in grey.`}</p>
        )}
      </div>
      <div class="recto">
        <p class="running">The way from there to here</p>
        <ol class="way-down">
          {rhyme.way.map((w, i) => {
            const { year, about, text } = dated(typeset(w));
            return (
              <li key={i}>
                <span class="years">{year === undefined ? '' : about ? `about ${year}` : year}</span>
                <p>{text}</p>
              </li>
            );
          })}
        </ol>
      </div>
    </>
  );
}
