/**
 * A text and the thing it is written on. Both belong together: a word that is pointed at below lights up on the object, a
 * word clicked on the object is explained under it, and when the text is read aloud the light goes from word to word.
 */
import { signal } from '@preact/signals';
import { useEffect, useState } from 'preact/hooks';
import type { Part, TextWord } from '../../worker/queries/rich.ts';
import { useAsk } from '../client.ts';
import { address, format } from '../router.ts';
import { eventHref } from './drawings.tsx';
import { Hear, saying } from './hear.tsx';
import { Dark, drawingOf, Plate } from './plate.tsx';
import { Glyph } from './signs.tsx';
import { hrefOf, Thing, Words } from './thing.tsx';

type Of<T extends Part['t']> = Extract<Part, { t: T }>;

/** The word that is pointed at: which version of the text, which line, which word of it. */
const pointed = signal<[version: number, line: number, word: number] | undefined>(undefined);
/** The text on the object that is open. */
const written = signal<Of<'words'> | undefined>(undefined);

const same = (a: readonly number[] | undefined, b: readonly number[]): boolean => a !== undefined && a.every((x, i) => x === b[i]);
const lineKey = (doc: number, v: number, n: number): string => `text ${doc} ${v} ${n}`;

const wordAt = (at: readonly [number, number, number] | undefined): TextWord | undefined => (at ? written.value?.versions[at[0]]?.lines[at[1]]?.[at[2]] : undefined);

// ---------------------------------------------------------------------------------------------------------------
// The object
// ---------------------------------------------------------------------------------------------------------------

/** As high as the thing asks for on a sheet of the usual breadth, with room for the scale under it. */
const highFor = ([width, height]: readonly [number, number]): string => `${Math.round(Math.max(330, Math.min(620, 150 + (400 * height) / width)))}px`;

/** The plate before the object lies on it. */
export const Awaited = ({ size }: { size: readonly [number, number] }) => (
  <section>
    <div class="object" style={{ '--high': highFor(size) }} aria-busy="true">
      <figure class="plate">
        <Dark />
      </figure>
    </div>
  </section>
);

export function ObjectPlate({ of }: { of: Of<'object'> }) {
  const { value: spec } = useAsk('thing', { doc: of.doc });
  const [drawing, setDrawing] = useState(false);
  const [copy, setCopy] = useState<string>();
  useEffect(() => {
    if (!drawing || !spec || copy) return;
    void drawingOf(spec).then(setCopy);
  }, [drawing, spec]);
  useEffect(() => () => void (pointed.value = undefined), []);

  const text = written.value?.doc === of.doc ? written.value : undefined;
  const word = text && wordAt(pointed.value);
  const [x0, y0, x1, y1] = word?.box ?? [0, 0, 0, 0];
  const air = Math.min(y1 - y0, x1 - x0) * 0.14;
  const mark = word && x1 > x0 ? `<rect x="${x0 - air}" y="${y0 - air}" width="${x1 - x0 + 2 * air}" height="${y1 - y0 + 2 * air}" rx="${air}" fill="none" stroke="#e8a765" stroke-width="1.4" vector-effect="non-scaling-stroke"/>` : '';

  /** The word nearest to where somebody pointed, if it is near enough to have been meant. */
  const pick = (x: number, y: number): void => {
    let best: { at: [number, number, number]; far: number } | undefined;
    text?.versions.forEach((v, i) =>
      v.lines.forEach((l, n) =>
        l.forEach((w, k) => {
          const [a, b, c, d] = w.box;
          const far = Math.hypot(Math.max(a - x, 0, x - c), Math.max(b - y, 0, y - d)) - Math.min(c - a, d - b) * 0.4;
          if (far < (best?.far ?? 0)) best = { at: [i, n, k], far };
        }),
      ),
    );
    pointed.value = best?.at;
  };
  return (
    <div class="object" style={{ '--high': highFor(of.size) }}>
      {drawing ? (
        <figure class="handcopy" aria-label="Hand copy">
          {copy ? <div dangerouslySetInnerHTML={{ __html: copy }} /> : <p class="waiting">It is being drawn.</p>}
        </figure>
      ) : (
        <Plate spec={spec} light={[312, 20]} fine={1200} label={of.note} overlay={mark} onpick={pick} within>
          {word ? <Told word={word} /> : <p>The lamp follows the pointer{of.round ? ', and dragging turns the thing' : ''}. Click a word to read it.</p>}
        </Plate>
      )}
      <p class="about">
        <span>
          <Words text={of.caption} />
        </span>
        <button type="button" class="pull" onClick={() => setDrawing(!drawing)}>
          {drawing ? 'Photograph' : 'Hand copy'}
        </button>
      </p>
    </div>
  );
}

const Reading = ({ of }: { of: TextWord['read'] }) => (
  <>
    {of.map((r, i) => {
      const last = of[i - 1];
      // Signs that are not read aloud hang on the word without a stroke between.
      const tie = i > 0 && r.as !== 'class' && last!.as !== 'class' ? '-' : '';
      return (
        <span key={i}>
          {tie}
          {r.as === 'sound' ? <i class="word">{r.text}</i> : r.as === 'word' ? <span class="caps">{r.text}</span> : r.as === 'class' ? <sup>{r.text}</sup> : r.text}
        </span>
      );
    })}
  </>
);

/** The word that was clicked, in the caption of the photograph. */
const Told = ({ word }: { word: TextWord }) => (
  <p class="told">
    <Reading of={word.read} />, <i class="word">{word.form}</i>
    <Hear say={[word.say]} what={word.form} />, {word.name ? <>the name {named(word.name)}</> : `“${glossOf(word)}”`}
  </p>
);

const named = (name: NonNullable<TextWord['name']>) => (typeof name === 'string' ? name : <Thing of={name} />);
const glossOf = (w: TextWord): string => w.parts.map((p) => p.gloss).filter(Boolean).join('-');

// ---------------------------------------------------------------------------------------------------------------
// What it says
// ---------------------------------------------------------------------------------------------------------------

export function Says({ of }: { of: Of<'says'> }) {
  const dated = of.lines.some((l) => l.event);
  return (
    <ol class={`says${dated ? ' dated' : ''}`}>
      {of.lines.map((l, i) => (
        <li key={i}>
          {l.event && (
            <a class="left" href={eventHref(l.event.id, l.event.year)} title="What it tells of">
              {l.event.year}
            </a>
          )}
          <span class="line">
            <Words text={l.text} />
          </span>
          {l.flaws.map((f, k) => (
            <p key={k} class="flaw">
              <span>{f.what}.</span> <Words text={f.truth} />
            </p>
          ))}
        </li>
      ))}
    </ol>
  );
}

// ---------------------------------------------------------------------------------------------------------------
// Word by word
// ---------------------------------------------------------------------------------------------------------------

const LINES = 14;

export function WordByWord({ of }: { of: Of<'words'> }) {
  const [all, setAll] = useState(false);
  useEffect(() => {
    written.value = of;
    return () => {
      if (written.value === of) written.value = undefined;
    };
  }, [of]);
  const now = saying.value;
  // While a line is read aloud the word being said is the one pointed at.
  useEffect(() => {
    const [kind, doc, v, n] = (now?.key ?? '').split(' ');
    if (kind === 'text' && Number(doc) === of.doc) pointed.value = [Number(v), Number(n), now!.word];
  }, [now]);
  const many = of.versions.some((v) => v.lines.length > LINES + 3);
  return (
    <>
      {of.versions.map((v, i) => (
        <div key={i} class="group">
          {of.versions.length > 1 && (
            <h3>
              In <Thing of={v.language} />
            </h3>
          )}
          <ol class="tokens">
            {(all || v.lines.length <= LINES + 3 ? v.lines : v.lines.slice(0, LINES)).map((line, n) => (
              <li key={n}>
                <span class="left">
                  {line[0]?.row}
                  <Hear say={line.map((w) => w.say)} what="this sentence" mode="sentence" id={lineKey(of.doc, i, n)} />
                </span>
                <span class="row">
                  {line.map((w, k) => (
                    <Token key={k} of={w} signs={v.signs} at={[i, n, k]} row={k > 0 ? w.row : undefined} />
                  ))}
                </span>
              </li>
            ))}
          </ol>
        </div>
      ))}
      {many && (
        <button type="button" class="more" onClick={() => setAll(!all)}>
          {all ? 'Fewer lines' : 'All lines'}
        </button>
      )}
    </>
  );
}

/** One word: its signs, what they are read as, how it was said, what it means. `row` is the line of the object it begins. */
function Token({ of: w, signs, at, row }: { of: TextWord; signs: Of<'words'>['versions'][number]['signs']; at: [number, number, number]; row: number | undefined }) {
  const on = same(pointed.value, at);
  return (
    <span class={`token${on ? ' on' : ''}`} onPointerEnter={() => (pointed.value = at)} onClick={() => (pointed.value = at)}>
      <span class="hand">
        {row && <span class="row-no">{row}</span>}
        {w.signs.map((s, i) => (
          <a key={i} href={hrefOf('sign', s)} aria-label="The sign">
            <Glyph of={signs[s]!} size={24} />
          </a>
        ))}
      </span>
      <span class="read">
        <Reading of={w.read} />
      </span>
      <i class="word">{w.form}</i>
      <small>{w.name ? named(w.name) : glossOf(w)}</small>
    </span>
  );
}

// ---------------------------------------------------------------------------------------------------------------
// Lists of texts
// ---------------------------------------------------------------------------------------------------------------

/** What people wrote, in their own words; whose they are stands below, as on the label of a thing in a case. */
export function Voices({ of }: { of: Of<'voices'> }) {
  return (
    <>
      <ol class="voices">
        {of.rows.map((v) => (
          <li key={v.ref.id}>
            <p>
              <Words text={v.says} />
            </p>
            <p class="whose">
              <Thing of={v.ref} />. <Words text={v.what} />, {v.year}
            </p>
          </li>
        ))}
      </ol>
      {of.text.map((t, i) => (
        <p key={i}>
          <Words text={t} />
        </p>
      ))}
    </>
  );
}

/** What was written in a town: a few of each kind, or all of one kind around the year one looks at. */
export function Papers({ of }: { of: Of<'papers'> }) {
  const [genre, setGenre] = useState<string>();
  const [more, setMore] = useState(false);
  const { value } = useAsk('papers', genre ? { town: of.town, year: of.year, genre: genre as never } : undefined);
  const part = genre ? value?.find((p) => p.t === 'papers') : of;
  const rows = part?.t === 'papers' ? part.rows : of.rows;
  const a = address.value;
  const to = (id: number): string => (a.page === 'observe' ? format({ ...a, sheet: { kind: 'document', id } }) : '#/');
  const shown = more ? of.genres : of.genres.slice(0, 8);
  return (
    <>
      <p>
        <Words text={of.text[0]!} />
      </p>
      <ol class="rows papers">
        {rows.map((r) => (
          <li key={r.ref.id}>
            <span class="left">{r.year}</span>
            <span>
              <a href={to(r.ref.id)}>{r.ref.text}</a>
              <small>{r.what}</small>
            </span>
          </li>
        ))}
      </ol>
      {of.genres.length > 1 && (
        <p class="kinds">
          {genre && (
            <button type="button" onClick={() => setGenre(undefined)}>
              a few of each
            </button>
          )}
          {shown.map((g) => (
            <button type="button" key={g.genre} class={g.genre === genre ? 'on' : undefined} aria-pressed={g.genre === genre} onClick={() => setGenre(g.genre)}>
              {g.count} {g.name}
            </button>
          ))}
          {of.genres.length > 8 && (
            <button type="button" class="more" onClick={() => setMore(!more)}>
              {more ? 'fewer' : `${of.genres.length - 8} more kinds`}
            </button>
          )}
        </p>
      )}
    </>
  );
}
