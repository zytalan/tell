/**
 * The text as an edition gives it: line by line, every word a small stack. Above the signs as this scribe drew them, under each what
 * it is taken for, under the word how it sounds and what it means. Below the whole the literal English, with a dash for every word
 * that is not understood.
 */
import { useEffect, useMemo, useState } from 'preact/hooks';
import { odd } from '../../../desk/index.ts';
import type { Evidence, PieceId, SpecimenId, Text, TextWord } from '../../../desk/types.ts';
import type { DeskView, ScriptView } from '../../../game/types.ts';
import { nameCase, scholar } from '../../../tongue/phon/index.ts';
import { Hear } from '../../parts/hear.tsx';
import { desk, view } from '../play.ts';
import { pieceFrom, pieceName } from '../words.tsx';
import { courseFor, layTogether, order } from './along.ts';
import { keyOf, type Sum } from './corpus.ts';
import { figureDrawn, Ink, reachOfInk } from './glyphs.tsx';
import { beside } from './object.tsx';
import { readWord, soundOf, translated, written, type Believed, type Cell, type Read } from './reading.ts';
import { NARROW, belief, card, corpusFor, notebook, open, openScript, piece, spot, sumsOfScript, takenFor, width } from './state.ts';

/** What stands under a sign: a point where nobody knows. */
export function Under({ c }: { c: Cell }) {
  if (!c.value) return <span class="v none">·</span>;
  return <span class={`v ${c.trial ? 'trial' : c.hand}${c.value.t === 'sound' ? '' : ' en'}`}>{written(c.value)}</span>;
}

/** How a word sounds and what it means, as linguists write it: *karuma* ‘ox’. */
export function Says({ r }: { r: Read }) {
  // The sound of a single sign stands under it already.
  const sound = r.cells.length > 1 ? soundOf(r) : undefined;
  if (sound === undefined && r.means === undefined && r.name === undefined) return null;
  const guessed = r.hand === 'pencil' && !r.trial ? ' pencil' : '';
  return (
    <span class={r.trial ? 'trial' : undefined}>
      {sound !== undefined && <i class="ipa">{scholar(sound)}</i>}
      {sound !== undefined && (r.means !== undefined || r.name !== undefined) && ' '}
      {r.name !== undefined ? <span class={`name${guessed}`}>{nameCase(r.name)}</span> : r.means !== undefined && <span class={`means${guessed}`}>{r.kind ? r.means : `‘${r.means}’`}</span>}
    </span>
  );
}

export function Stack({ e, w, b, size, at, total }: { e: Evidence; w: TextWord; b: Believed; size: number; at?: string; total?: Sum | undefined }) {
  const r = readWord(w, b);
  const word = !w.figure && !w.picture && !w.types.includes(-1);
  const kind = w.figure ? ' figure' : w.picture ? ' picture' : '';
  const heap = w.figure && r.number !== undefined ? figureDrawn(e, w.signs, w.types, size) : undefined;
  return (
    <span class={`w${kind}${total ? (total.off === 0 ? ' total' : ' total nearly') : ''}`} data-at={at} data-w={word ? keyOf(w.types) : undefined}>
      <span class="cells">
        {heap ?? w.signs.map((id, i) => {
          const type = w.types[i]!;
          return (
            <span key={i} class={type < 0 ? 'c' : `c s${type}`} data-s={type < 0 ? undefined : type} data-i={i}>
              <Ink e={e} id={id} size={size} />
              {r.number === undefined && <Under c={r.cells[i]!} />}
            </span>
          );
        })}
      </span>
      {r.number !== undefined ? <span class="number">{r.number}</span> : <span class="says">{!w.picture && <Says r={r} />}</span>}
    </span>
  );
}

const linesOf = (t: Text): { line: number; words: number[] }[] => {
  const out: { line: number; words: number[] }[] = [];
  t.words.forEach((w, i) => {
    if (out.at(-1)?.line !== w.line) out.push({ line: w.line, words: [] });
    out.at(-1)!.words.push(i);
  });
  return out;
};

/** Breadth of the middle column inside its margins, as the style sheet lays it out. */
const room = (): number => {
  const w = width.value;
  return w <= NARROW ? w - 58 : w <= 1240 ? w - 640 - 74 : w - 804 - 94;
};

/** As large as may be, so that a line of the object is a line on the page. What does not fit even in small is broken. */
function sizeOf(e: Evidence, t: Text, lines: readonly (readonly number[])[], room: number): number {
  const wide = (size: number): number =>
    Math.max(...lines.map((words) => words.reduce((a, i) => a + 20 + t.words[i]!.signs.reduce((b, id) => b + 5 + Math.max(15, inkWidth(e, id) * size), 0), -20)));
  for (const size of [35, 32, 29, 26, 24]) if (wide(size) <= room) return size;
  return 27;
}

function inkWidth(e: Evidence, id: SpecimenId): number {
  const { glyph } = e.specimens[id]!;
  const [x0, x1] = reachOfInk(glyph);
  return glyph.strokes.length === 0 ? 0.62 : x1 - x0;
}

const RUNS: Record<ScriptView['runs'], string> = { ltr: 'from left to right', rtl: 'from right to left', 'columns-rtl': 'in columns, from right to left', 'columns-ltr': 'in columns, from left to right' };
/** How the lines lie on the object: three strokes, the first of them with a head. */
export function Runs({ of }: { of: ScriptView }) {
  const upright = of.runs.startsWith('columns');
  const back = of.runs.endsWith('rtl');
  const d = [0, 1, 2].map((i) => {
    if (upright) {
      const x = back ? 19 - i * 7 : 5 + i * 7;
      return `M${x} 3V${i === 2 ? 13 : 20}${i === 0 ? `M${x - 3} 16.5L${x} 20.5L${x + 3} 16.5` : ''}`;
    }
    const y = 5 + i * 6.5;
    const [a, z] = back ? [22, i === 2 ? 10 : 2] : [2, i === 2 ? 14 : 22];
    return `M${a} ${y}H${z}${i === 0 ? (back ? `M6 ${y - 3}L2 ${y}L6 ${y + 3}` : `M18 ${y - 3}L22 ${y}L18 ${y + 3}`) : ''}`;
  });
  const how = `Runs ${RUNS[of.runs]}${of.sure < 0.45 ? ', as it seems' : ''}`;
  return (
    <svg class="runs" width="24" height="23" viewBox="0 0 24 23" role="img" aria-label={how}>
      <title>{how}</title>
      <path d={d.join('')} />
    </svg>
  );
}

/** So many pieces are named, the rest is counted. */
const NAMED = 8;

/** Pieces by their numbers, to be turned to. */
export function Pieces({ ids }: { ids: readonly PieceId[] }) {
  const [all, setAll] = useState(false);
  const shown = all || ids.length <= NAMED + 1 ? ids : ids.slice(0, NAMED);
  return (
    <>
      {shown.map((x, i) => (
        <span key={x}>
          {i > 0 && (i === shown.length - 1 && shown.length === ids.length ? ' and ' : ', ')}
          <button type="button" class="link" onClick={() => turnTo(x)}>
            {x + 1}
          </button>
        </span>
      ))}
      {shown.length < ids.length && (
        <>
          {' and '}
          <button type="button" class="link" onClick={() => setAll(true)}>
            {ids.length - shown.length} more
          </button>
        </>
      )}
    </>
  );
}


/** What is so in this text and in hardly another. What it means is for whoever reads it. */
function Odd({ s, t }: { s: ScriptView; t: Text }) {
  const values = notebook.value?.values;
  const list = useMemo(() => {
    const worth = new Map([...(values ?? [])].flatMap(([type, v]) => (v.value.t === 'num' ? [[type, v.value.n] as const] : [])));
    // A heap of strokes says how many it is before anybody has read a figure: what is not known at all is left to that.
    const known = t.words.every((w) => !w.figure || w.types.every((x) => worth.has(x)));
    return odd(t, s.texts, known ? worth : undefined);
  }, [t, s, values]);
  if (list.length === 0) return null;
  return (
    <ul class="odd">
      {list.map((o) => {
        const others = [...new Set((o.with ?? []).map((x) => x.piece).filter((x) => x !== t.piece))].sort((x, y) => x - y);
        return (
          <li key={o.what}>
            {o.what}
            {others.length > 0 && (
              <span class="others">
                {others.length === 1 ? ' The other is on ' : ' The others are on '}
                <Pieces ids={others} />.
              </span>
            )}
          </li>
        );
      })}
    </ul>
  );
}

function TextOf({ d, s, t, alone }: { d: DeskView; s: ScriptView; t: Text; alone: boolean }) {
  const b = belief.value!;
  const c = corpusFor(s);
  useEffect(() => layTogether(s), [s]);
  const no = c.texts.indexOf(t);
  const sums = sumsOfScript(s).get(no);
  const lines = linesOf(t);
  const size = sizeOf(d.evidence, t, lines.map((l) => l.words), room());
  const reads = t.words.map((w) => readWord(w, b));
  const understood = reads.some((r, i) => !t.words[i]!.figure && (r.means !== undefined || r.name !== undefined)) || reads.some((r) => r.number !== undefined);
  return (
    <section class="written">
      <p class="how">
        {!alone && <span>{t.block === 0 ? 'The first text. ' : 'Another text on the same piece. '}</span>}
        <button type="button" onClick={() => openScript(s.script)}>
          Script {s.name}
        </button>
        <Runs of={s} />
      </p>
      {takenFor(t.piece, t.block) && <p class="kind">{takenFor(t.piece, t.block)}</p>}
      <Odd key={`${t.piece}/${t.block}`} s={s} t={t} />
      {courseFor(s)?.witnesses.some((w) => w.piece === t.piece && w.block === t.block) && (
        <p class="of-the-row">
          Nothing but signs, one after the other, as pupils write them.{' '}
          <button type="button" class="link" onClick={() => ((order.value = 'row'), open({ sheet: 'signs', card: undefined }))}>
            The whole row
          </button>
        </p>
      )}
      <ol class="lines">
        {lines.map(({ line, words }) => (
          <li key={line}>
            <span class="no">{line + 1}</span>
            <div class="words">
              {words.map((i) => (
                <Stack key={i} e={d.evidence} w={t.words[i]!} b={b} size={size} at={`${t.block}.${i}`} total={sums?.find((x) => x.at === i)} />
              ))}
            </div>
          </li>
        ))}
      </ol>
      {understood ? (
        <ol class="literal">
          {lines.map(({ line, words }) => {
            const said = words.flatMap((i) => (t.words[i]!.figure ? [] : (soundOf(reads[i]!) ?? [])));
            return (
              <li key={line}>
                <span class="no">{line + 1}</span>
                <p>
                  {words.map((i) => {
                    const r = reads[i]!;
                    const what = t.words[i]!.picture && r.number === undefined && r.name === undefined ? undefined : translated(r);
                    if (what === undefined && t.words[i]!.picture) return null;
                    return (
                      <span key={i} class={what === undefined ? 'dash' : r.trial ? 'trial' : r.hand === 'pencil' ? 'pencil' : undefined}>
                        {what ?? '\u2014'}{' '}
                      </span>
                    );
                  })}
                  {said.length > 0 && <Hear say={said} what={`what can be read of line ${line + 1}`} id={`${t.piece}/${t.block}/${line}`} />}
                </p>
              </li>
            );
          })}
        </ol>
      ) : (
        <p class="literal quiet">Nothing of it is understood yet.</p>
      )}
    </section>
  );
}

/** The part of the page in which the text can be seen: on a phone it runs under the register, and the drawer lies over it. */
export function sight(): { box: Element; top: number; bottom: number } | undefined {
  const narrow = width.peek() <= NARROW;
  const box = document.querySelector(narrow ? '.desk' : '.desk .leaf');
  if (!box) return undefined;
  const { top, bottom } = box.getBoundingClientRect();
  if (!narrow) return { box, top, bottom };
  const over = document.querySelector('.desk .register')?.getBoundingClientRect().height ?? 0;
  return { box, top: top + over, bottom: document.querySelector('.desk.with-card .in-hand')?.getBoundingClientRect().top ?? bottom };
}

/** Brings one of some things into the middle of what can be seen, unless one of them is there already. */
export function bringIn(all: readonly Element[], always = false): void {
  const s = sight();
  if (!s || all.length === 0) return;
  const within = (el: Element): boolean => {
    const r = el.getBoundingClientRect();
    return r.top >= s.top && r.bottom <= s.bottom;
  };
  if (!always && all.some(within)) return;
  const r = all[0]!.getBoundingClientRect();
  s.box.scrollBy({ top: (r.top + r.bottom - s.top - s.bottom) / 2, behavior: 'instant' });
}

/** What was taken in hand is brought into sight, unless some of it is in sight already. */
function useInSight(id: PieceId | undefined): void {
  const c = card.value;
  const key = c?.t === 'word' ? `[data-w="${c.word}"]` : c ? `[data-s="${c.type}"]` : '';
  useEffect(() => {
    if (key === '') return;
    bringIn([...document.querySelectorAll(`.text ${key}`)]);
  }, [key, id]);
}

export function TextSheet() {
  useInSight(piece.value);
  const d = desk.value;
  const v = view.value;
  const id = piece.value;
  if (!d || !v || id === undefined) return null;
  const p = v.pieces[id]!;
  const found = d.scripts.flatMap((s) => s.texts.filter((t) => t.piece === id).map((t) => ({ s, t }))).sort((a, b) => a.t.block - b.t.block);
  const [before, after] = [beside(-1), beside(1)];
  const to = (x: PieceId | undefined, on: string) => (
    <button type="button" disabled={x === undefined} onClick={() => x !== undefined && turnTo(x)}>
      {on}
    </button>
  );
  return (
    <article class="text">
      <header>
        <h1>
          <small>{id + 1}</small>
          {pieceName(p)}
        </h1>
        <p class="quiet">{pieceFrom(v, p)}</p>
        <p class="turn">
          {to(before, 'Before')}
          {to(after, 'Next')}
        </p>
      </header>
      {found.length === 0 && <Marks d={d} id={id} />}
      {belief.value && found.map(({ s, t }) => (
        <TextOf key={`${t.piece}/${t.block}`} d={d} s={s} t={t} alone={found.length === 1} />
      ))}
    </article>
  );
}

/** A piece on which too little can be seen for the student to say what it is written in: what there is, as it was drawn. */
function Marks({ d, id }: { d: DeskView; id: PieceId }) {
  const e = d.evidence;
  // Gaps in a row are one gap: how many signs have gone nobody can count.
  const lines = e.pieces[id]!.blocks.flatMap((b) => b.lines).map((l) => l.filter((x, i) => e.specimens[x]!.glyph.strokes.length > 0 || i === 0 || e.specimens[l[i - 1]!]!.glyph.strokes.length > 0));
  const seen = lines.map((l, i) => ({ l, no: i + 1 })).filter(({ l }) => l.some((x) => e.specimens[x]!.glyph.strokes.length > 0));
  return (
    <section class="written">
      <p class="quiet">{seen.length === 0 ? 'There were signs on it. Nothing is left of them.' : 'Its signs are too few, or too worn, to say in which script they are.'}</p>
      {seen.length > 0 && (
        <ol class="lines worn">
          {seen.map(({ l, no }) => (
            <li key={no}>
              <span class="no">{no}</span>
              <div class="words">
                {l.map((x) => (
                  <Ink key={x} e={e} id={x} size={24} />
                ))}
              </div>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}

export function turnTo(id: PieceId): void {
  spot.value = undefined;
  open({ piece: id });
}

/** The signs of all words of the piece in reading order, for the arrow keys. */
export function walk(d: DeskView, id: PieceId): { piece: PieceId; block: number; word: number; sign: number; line: number }[] {
  return d.scripts
    .flatMap((s) => s.texts.filter((t) => t.piece === id))
    .sort((a, b) => a.block - b.block)
    .flatMap((t) => t.words.flatMap((w, word) => w.signs.map((_, sign) => ({ piece: id, block: t.block, word, sign, line: w.line }))));
}
