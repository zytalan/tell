/**
 * The night side of the desk: the piece under the lamp or the copy one would publish of it, and below it all pieces small, in rows
 * by mound and layer. What is pointed at anywhere on the desk is lit here too.
 */
import { effect, signal } from '@preact/signals';
import { useEffect, useRef, useState } from 'preact/hooks';
import type { PieceId, SpecimenId } from '../../../desk/types.ts';
import type { DeskView, View } from '../../../game/types.ts';
import type { ObjectSpec } from '../../../view/tablet/types.ts';
import { drawingOf, Plate } from '../../parts/plate.tsx';
import { photographOf } from '../photograph.tsx';
import { desk, view, wish } from '../play.ts';
import { layerOf, nameOf, numeral, pieceFrom, pieceName } from '../words.tsx';
import { keyOf, type Corpus } from './corpus.ts';
import { boxesOn, reachOf, type Box } from './register.ts';
import { NARROW, card, corpusFor, lit, open, openScript, piece, pointed, script, spot, takenFor, together, width, write } from './state.ts';

const drawn = signal(false);

// ---------------------------------------------------------------------------------------------------------------
// Under the lamp
// ---------------------------------------------------------------------------------------------------------------

/** Where the drawings of a sign or a word lie on a piece: one list of drawings for every place. */
function placesOn(d: DeskView, id: PieceId, what: { type?: number; word?: string }): { ids: SpecimenId[]; word: boolean }[] {
  const out: { ids: SpecimenId[]; word: boolean }[] = [];
  for (const s of d.scripts)
    for (const t of s.texts) {
      if (t.piece !== id) continue;
      for (const w of t.words) {
        if (what.word !== undefined && keyOf(w.types) === what.word) out.push({ ids: w.signs, word: true });
        if (what.type !== undefined) w.types.forEach((x, i) => x === what.type && out.push({ ids: [w.signs[i]!], word: false }));
      }
    }
  return out;
}

const around = (boxes: readonly Box[]): Box => [Math.min(...boxes.map((b) => b[0])), Math.min(...boxes.map((b) => b[1])), Math.max(...boxes.map((b) => b[2])), Math.max(...boxes.map((b) => b[3]))];

export function Object_() {
  const d = desk.value;
  const v = view.value;
  const id = piece.value;
  const [part, setPart] = useState<PieceId | undefined>();
  const [spec, setSpec] = useState<ObjectSpec | undefined>();
  const [copy, setCopy] = useState<string | undefined>();
  const [over, setOver] = useState(false);
  const whole = d && id !== undefined ? together(d, id) : [];
  const now = part !== undefined && whole.includes(part) ? part : id;
  useEffect(() => {
    if (now === undefined) return undefined;
    let here = true;
    setCopy(undefined);
    void wish('photograph', { piece: now }).then((s) => here && setSpec(s), () => undefined);
    return () => {
      here = false;
    };
  }, [now]);
  useEffect(() => {
    if (!drawn.value || !spec || copy) return undefined;
    let here = true;
    void drawingOf(spec).then((x) => here && setCopy(x));
    return () => {
      here = false;
    };
  }, [drawn.value, spec, copy]);
  if (!d || !v || id === undefined || now === undefined) return <p class="lamp-side dark">No piece lies under the lamp.</p>;

  // The text belongs to the first of the pieces that were laid together, and their places are those of the whole object.
  const boxes = spec ? boxesOn(spec, d.evidence, id) : new Map<SpecimenId, Box>();
  const marks = placesOn(d, id, lit.value).flatMap(({ ids, word }) => {
    const b = ids.flatMap((x) => (boxes.has(x) && d.evidence.specimens[x]!.legibility > 0 ? [boxes.get(x)!] : []));
    return b.length > 0 ? [{ box: around(b), word }] : [];
  });
  const at = spot.value;
  const mine = at && at.piece === id ? d.scripts.flatMap((s) => s.texts).find((t) => t.piece === id && t.block === at.block)?.words[at.word] : undefined;
  const here = mine && mine.signs[at!.sign] !== undefined ? boxes.get(mine.signs[at!.sign]!) : undefined;
  const line = (b: Box, air: number, more: string): string => `<rect x="${b[0] - air}" y="${b[1] - air}" width="${b[2] - b[0] + 2 * air}" height="${b[3] - b[1] + 2 * air}" fill="none" vector-effect="non-scaling-stroke" ${more}/>`;
  const overlay = marks.map((m) => line(m.box, 0.6, `stroke="var(--lit)" stroke-width="${m.word ? 1.1 : 1.5}"`)).join('') + (here ? line(here, 1.1, 'stroke="var(--ivory)" stroke-width="1"') : '');
  const pick = (x: number, y: number): void => {
    let best: SpecimenId | undefined;
    let least = Infinity;
    for (const [s, b] of boxes) {
      const far = Math.hypot(Math.max(b[0] - x, 0, x - b[2]), Math.max(b[1] - y, 0, y - b[3])) - Math.min(b[2] - b[0], b[3] - b[1]) * 0.4;
      if (far < least && far < 0.5) [best, least] = [s, far];
    }
    if (best !== undefined) choose(d, best);
  };
  const p = v.pieces[now]!;
  /** Another piece is held against this one, edge to edge. Whether they fit the engine knows, and says so if not. */
  const against = (e: DragEvent): void => {
    setOver(false);
    const other = Number(e.dataTransfer?.getData(PIECE) || NaN);
    if (!Number.isInteger(other)) return;
    e.preventDefault();
    if (!whole.includes(other)) void write('laying two pieces together', [{ t: 'join', a: id, b: other }]);
  };
  return (
    <div
      class={`lamp-side${over ? ' over' : ''}${whole.length > 1 ? ' in-parts' : ''}`}
      onDragOver={(e) => {
        if (!e.dataTransfer?.types.includes(PIECE)) return;
        e.preventDefault();
        setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={against}
    >
      {drawn.value ? (
        <figure class="plate copied" aria-label="Hand copy">
          {copy ? <div class="handcopy" dangerouslySetInnerHTML={{ __html: copy }} /> : <div class="handcopy">It is being drawn.</div>}
          <figcaption>
            <p>{pieceName(p)}</p>
            <p>{pieceFrom(v, p)}</p>
          </figcaption>
        </figure>
      ) : (
        <Plate spec={spec} fine={1100} light={[312, 22]} label="The piece under the lamp. The arrow keys move the lamp, with shift they turn the piece." overlay={overlay} onpick={pick}>
          <p>{pieceName(p)}</p>
          <p>{pieceFrom(v, p)}</p>
        </Plate>
      )}
      <p class="pulls">
        {whole.length > 1 && (
          <span class="part-of">
            Part
            {whole.map((x, i) => (
              <button key={x} type="button" aria-pressed={x === now} aria-label={`Part ${i + 1}`} onClick={() => setPart(x)} title={`Piece ${x + 1}. It was laid together with the others.`}>
                {i + 1}
              </button>
            ))}
          </span>
        )}
        {whole.length > 1 && now !== id && (
          <button type="button" title="This part and the others are two pieces again" onClick={() => void write('parting two pieces', [{ t: 'part', a: now }])}>
            Take apart
          </button>
        )}
        <button type="button" onClick={() => (drawn.value = !drawn.value)}>
          {drawn.value ? 'Photograph' : 'Hand copy'}
        </button>
      </p>
    </div>
  );
}

/** A drawing was pointed at on the object: its word is taken out, with the hand on the sign. */
export function choose(d: DeskView, id: SpecimenId): void {
  const s = d.evidence.specimens[id]!;
  for (const x of d.scripts)
    for (const t of x.texts) {
      if (t.piece !== s.piece || t.block !== s.block) continue;
      const word = t.words.findIndex((w) => w.signs.includes(id));
      if (word >= 0) take({ piece: t.piece, block: t.block, word, sign: t.words[word]!.signs.indexOf(id) });
    }
}

/**
 * Lay the hand on a place in a text. The first time its word is taken out, the second time the sign itself. With the keys one walks
 * without asking for the sign.
 */
export function take(to: { piece: PieceId; block: number; word: number; sign: number }, walking = false): void {
  const d = desk.peek()!;
  const was = spot.peek();
  spot.value = to;
  const t = d.scripts.flatMap((s) => s.texts).find((x) => x.piece === to.piece && x.block === to.block);
  const w = t?.words[to.word];
  const type = w?.types[to.sign];
  if (!w || type === undefined) return;
  // Only with the card of the word in hand is it the second time.
  const c = card.peek();
  const again = !walking && c?.t === 'word' && c.word === keyOf(w.types) && was && was.piece === to.piece && was.block === to.block && was.word === to.word && was.sign === to.sign;
  const whole = !w.figure && !w.picture && !w.types.includes(-1) && w.types.length > 0;
  if (whole && !again) open({ piece: to.piece, card: { t: 'word', word: keyOf(w.types) } }, walking);
  else if (type >= 0) open({ piece: to.piece, card: { t: 'sign', type } }, walking);
  else open({ piece: to.piece, card: undefined }, walking);
}

// ---------------------------------------------------------------------------------------------------------------
// The dark on a phone
// ---------------------------------------------------------------------------------------------------------------

/** On a phone the dark lies over the sheet like a blind. Whether it is down, with the piece and all the others to be seen. */
export const unfolded = signal(true);

/** A small angle that says which way something goes. */
export const Tip = ({ up }: { up: boolean }) => (
  <svg class="tip" width="16" height="9" viewBox="0 0 16 9" aria-hidden="true">
    <path d={up ? 'M1.5 7.5L8 1.5L14.5 7.5' : 'M1.5 1.5L8 7.5L14.5 1.5'} />
  </svg>
);

const Aside = ({ on }: { on: boolean }) => (
  <svg class="tip" width="9" height="16" viewBox="0 0 9 16" aria-hidden="true">
    <path d={on ? 'M1.5 1.5L7.5 8L1.5 14.5' : 'M7.5 1.5L1.5 8L7.5 14.5'} />
  </svg>
);

/** The lower edge of the blind, which stays in sight over every text: what lies under the lamp, the pieces beside it, and the pull. */
export function Lintel() {
  const v = view.value;
  const id = piece.value;
  if (!v || !desk.value || id === undefined) return null;
  const p = v.pieces[id]!;
  const to = (step: 1 | -1) => {
    const x = beside(step);
    return (
      <button type="button" class="next" aria-label={step > 0 ? 'The next piece' : 'The piece before'} disabled={x === undefined} onClick={() => x !== undefined && ((spot.value = undefined), open({ piece: x }))}>
        <Aside on={step > 0} />
      </button>
    );
  };
  return (
    <div class="lintel">
      <button type="button" class="pull" aria-expanded={unfolded.value} title={unfolded.value ? 'Put the picture away' : 'Look at the piece'} onClick={() => (unfolded.value = !unfolded.value)}>
        <Small id={id} />
        <h1>
          <small>{id + 1}</small>
          {pieceName(p)}
          <span>{pieceFrom(v, p)}</span>
        </h1>
        <Tip up={unfolded.value} />
      </button>
      {to(-1)}
      {to(1)}
    </div>
  );
}

/** The photograph as small as a stamp, while the large one is out of sight. */
function Small({ id }: { id: PieceId }) {
  const [src, setSrc] = useState('');
  useEffect(() => {
    let here = true;
    setSrc('');
    void photographOf(id).then((x) => here && setSrc(x), () => undefined);
    return () => {
      here = false;
    };
  }, [id]);
  return <span class="stamp">{src && <img src={src} alt="" />}</span>;
}

// ---------------------------------------------------------------------------------------------------------------
// All pieces
// ---------------------------------------------------------------------------------------------------------------

const HIGH = 62;
/** What a piece is called while it is carried to another. */
const PIECE = 'text/piece';

interface Row {
  key: string;
  mound: string;
  layer: string;
  pieces: PieceId[];
}

/** Pieces in rows by mound and layer, from the top down as they came out of the ground. */
function rowsOf(d: DeskView, v: View, ids: readonly PieceId[]): Row[] {
  const rows = new Map<string, Row & { at: number }>();
  for (const id of ids) {
    const p = v.pieces[id]!;
    const c = p.context === undefined ? undefined : v.contexts[p.context];
    const l = c && layerOf(v, c.layer);
    const key = `${p.mound}/${l ? l.id : 'top'}`;
    let r = rows.get(key);
    if (!r) rows.set(key, (r = { key, mound: nameOf(v.mounds[p.mound]!), layer: l ? numeral(l) : 'surface', pieces: [], at: p.mound * 1000 + (d.evidence.pieces[id]?.layer ?? 0) + (l ? 1 : 0) }));
    r.pieces.push(id);
  }
  return [...rows.values()].sort((a, b) => a.at - b.at);
}

export function Contacts() {
  const d = desk.value;
  const v = view.value;
  const s = script.value;
  const all = useRef<HTMLElement>(null);
  // The strip of a phone goes along when one turns to the next piece.
  const now = piece.value;
  useEffect(() => {
    const el = all.current;
    const at = el?.querySelector('.now')?.getBoundingClientRect();
    if (!el || !at || width.peek() > NARROW || !unfolded.value) return;
    const box = el.getBoundingClientRect();
    if (at.left < box.left + 8 || at.right > box.right - 8) el.scrollBy({ left: (at.left + at.right - box.left - box.right) / 2, behavior: 'instant' });
  }, [now, unfolded.value]);
  if (!d || !v) return null;
  return (
    <nav class="contacts" aria-label="All pieces on the desk" ref={all}>
      {[...d.scripts].sort((a, b) => (a === s ? -1 : b === s ? 1 : b.texts.length - a.texts.length)).map((x) => (
        <Sheet key={x.script} d={d} v={v} name={x.name} no={x.script} mine={x === s} c={corpusFor(x)} ids={[...new Set(x.texts.map((t) => t.piece))].filter((id) => scriptOf(d, id) === x.script)} />
      ))}
      <Sheet d={d} v={v} mine={false} ids={unsorted(d)} />
    </nav>
  );
}

/** Pieces with signs on them which the student could give to no script. */
const unsorted = (d: DeskView): PieceId[] => d.evidence.pieces.flatMap((p) => (p.blocks.length > 0 && scriptOf(d, p.id) === undefined ? [p.id] : []));

/** A stone with two scripts lies with the first of them. */
const scriptOf = (d: DeskView, id: PieceId): number | undefined => d.scripts.find((s) => s.texts.some((t) => t.piece === id))?.script;

/** The pieces of one script; without one, those whose marks nobody can give to any. */
function Sheet({ d, v, name, no, mine, c, ids }: { d: DeskView; v: View; name?: string; no?: number; mine: boolean; c?: Corpus; ids: PieceId[] }) {
  if (ids.length === 0) return null;
  return (
    <section class={mine ? 'mine' : undefined}>
      <h2>
        {no === undefined ? (
          'In no script'
        ) : (
          <button type="button" onClick={() => openScript(no)} aria-current={mine ? 'true' : undefined}>
            Script {name}
          </button>
        )}
      </h2>
      {rowsOf(d, v, ids).map((r, i, all) => (
        <div class="row" key={r.key}>
          <p>
            {all[i - 1]?.mound !== r.mound && <span>{r.mound}</span>}
            <small>{r.layer}</small>
          </p>
          <ul>
            {r.pieces.map((id) => (
              <Contact key={id} id={id} {...(c ? { c } : {})} d={d} v={v} />
            ))}
          </ul>
        </div>
      ))}
    </section>
  );
}

/**
 * One small photograph. Until it is developed the signs are there as light lines on the black. The marks of what is pointed at are
 * drawn straight into the picture: three hundred of these should not be thought about anew for every movement of the hand.
 */
function Contact({ id, c, d, v }: { id: PieceId; c?: Corpus; d: DeskView; v: View }) {
  const p = v.pieces[id]!;
  const box = useRef<HTMLButtonElement>(null);
  const marks = useRef<SVGPathElement>(null);
  const [src, setSrc] = useState('');
  const [frame, setFrame] = useState<{ reach: Box; boxes: Map<SpecimenId, Box> } | undefined>();
  useEffect(() => {
    let here = true;
    const el = box.current!;
    // Only what is seen, or nearly, is developed: the others wait until somebody scrolls there.
    const watch = new IntersectionObserver(
      (list) => {
        if (!list.some((x) => x.isIntersecting)) return;
        watch.disconnect();
        void wish('photograph', { piece: id }).then((spec) => here && spec && setFrame({ reach: reachOf(spec), boxes: boxesOn(spec, d.evidence, id) }), () => undefined);
        void photographOf(id).then((x) => here && setSrc(x), () => undefined);
      },
      { root: el.closest('.contacts'), rootMargin: '300px' },
    );
    watch.observe(el);
    return () => {
      here = false;
      watch.disconnect();
    };
  }, [id, d.evidence]);
  useEffect(
    () =>
      effect(() => {
        const { type, word } = lit.value;
        const el = marks.current;
        if (!el || !frame || !c) return;
        const ids = [...(type === undefined ? [] : (c.signs.get(type)?.pieces.get(id) ?? []))];
        if (word !== undefined) for (const u of c.words.get(word)?.uses ?? []) if (c.texts[u.text]!.piece === id) ids.push(...c.texts[u.text]!.words[u.word]!.signs);
        el.setAttribute('d', ids.map((x) => frame.boxes.get(x)).map((b) => (b ? `M${b[0]} ${b[1]}H${b[2]}V${b[3]}H${b[0]}Z` : '')).join(''));
      }),
    [frame, c],
  );
  const now = piece.value === id, taken = takenFor(id, 0);
  // The same frame as `snapshot` gives the picture: the piece, and a fiftieth of black around it.
  const [x0, y0, x1, y1] = frame?.reach ?? [0, 0, p.size * 10, p.size * 8];
  const long = Math.max(x1 - x0, y1 - y0);
  const [w, h] = [Math.max(long * 0.42, x1 - x0) / 0.96, Math.max(long * 0.42, y1 - y0) / 0.96];
  const view_ = `${(x0 + x1) / 2 - w / 2} ${(y0 + y1) / 2 - h / 2} ${w} ${h}`;
  const wide = Math.min(118, Math.round((HIGH * w) / h));
  return (
    <li>
      <button
        ref={box}
        type="button"
        class={`contact${now ? ' now' : ''}`}
        aria-current={now ? 'true' : undefined}
        draggable
        onDragStart={(e) => e.dataTransfer?.setData(PIECE, String(id))}
        title={`${pieceName(p)}. ${pieceFrom(v, p)}. ${taken === undefined ? '' : `${taken} `}Draw it onto the object above to try whether the edges fit.`}
        aria-label={`${pieceName(p)}. ${pieceFrom(v, p)}`}
        style={{ width: `${wide}px`, height: `${HIGH}px` }}
        onClick={() => {
          pointed.value = undefined;
          spot.value = undefined;
          open({ piece: id });
        }}
      >
        {src && <img src={src} alt="" />}
        {frame && (
          <svg viewBox={view_} aria-hidden="true">
            <path ref={marks} class="marked" vector-effect="non-scaling-stroke" />
          </svg>
        )}
      </button>
    </li>
  );
}

/** The next piece of the script at hand, or of those that are in none, in the order of the contact sheet. */
export function beside(step: 1 | -1): PieceId | undefined {
  const [d, v, s, id] = [desk.peek(), view.peek(), script.peek(), piece.peek()];
  if (!d || !v || id === undefined) return undefined;
  const all = rowsOf(d, v, scriptOf(d, id) === undefined ? unsorted(d) : [...new Set((s?.texts ?? []).map((t) => t.piece))]).flatMap((r) => r.pieces);
  return all[all.indexOf(id) + step];
}
