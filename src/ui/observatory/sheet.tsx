/** One sheet of paper at a time about whatever was asked for: a person, a town, a war. The worker writes it, this lays it out. */
import { useEffect, useRef, useState } from 'preact/hooks';
import type { Kind, ListRow, Part, SheetModel } from '../../worker/queries/rich.ts';
import type { Args } from '../../worker/queries/index.ts';
import { useAsk } from '../client.ts';
import { Boring } from '../parts/boring.tsx';
import { Chain, eventHref, Kin, Spans, TimeCurve } from '../parts/drawings.tsx';
import { Compare, Endings, Family, Glossary, Laws, Sentences, SoundChart } from '../parts/language.tsx';
import { Awaited, ObjectPlate, Papers, Says, Voices, WordByWord } from '../parts/document.tsx';
import { Hear } from '../parts/hear.tsx';
import { Path, Reflexes } from '../parts/path.tsx';
import { Rhyme, Row } from '../parts/rhyme.tsx';
import { Figures, Shapes, SignTable, Strokes } from '../parts/signs.tsx';
import { hrefOf, subject, Words } from '../parts/thing.tsx';
import { address, format, hereNow, partOf, travel, withoutSheet, type SheetKind } from '../router.ts';
import { heading, lit, year as shown } from './state.ts';

/** Sheets with drawings that gain from a larger piece of paper. */
const WIDE: ReadonlySet<SheetKind> = new Set(['word', 'script', 'sign', 'document']);

/** Sheets that lie under the one on top, for the way back: what they were about, and their address. */
let under: { key: string; title: string; hash: string }[] = [];

/** Whether a key was touched last, and not a mouse. Only then the page moves the mark that shows where one is. */
let byKeys = false;
if (typeof window !== 'undefined') {
  window.addEventListener('keydown', () => (byKeys = true), true);
  window.addEventListener('pointerdown', () => (byKeys = false), true);
}

export function SheetView({ kind, id, onplace }: { kind: SheetKind; id: number; onplace: (m: SheetModel) => void }) {
  const a = address.value;
  // The year of the address, not of the ruler: while the ruler moves, a sheet does not change.
  const year = (a.page === 'observe' ? a.year : undefined) ?? shown.peek();
  const { value, error, late } = useAsk('sheet', { kind: kind as Kind, id, year });
  const [full, setFull] = useState(false);
  const body = useRef<HTMLDivElement>(null);
  const title = useRef<HTMLHeadingElement>(null);
  const key = `${kind} ${id}`;
  const here = value && value.kind === kind && value.id === id ? value : undefined;
  const close = a.page === 'observe' ? format(withoutSheet(a, year)) : '#/';
  subject.value = key;

  useEffect(() => {
    body.current!.scrollTop = 0;
  }, [key]);
  useEffect(() => {
    if (!here) return;
    const now = { key, title: here.title, hash: hereNow() };
    const before = under.findIndex((u) => u.key === key);
    under = [...(before >= 0 ? under.slice(0, before) : under), now].slice(-40);
    onplace(here);
    heading.value = here.title;
    // Whoever goes about with the keys, and came by a link that is gone now, goes on from here.
    if (byKeys && document.activeElement === document.body) title.current?.focus({ preventScroll: true });
    lit.value = here.life && { life: here.life, years: here.parts.flatMap((p) => (p.t === 'annals' ? greatest(p).map((x) => x.year) : [])) };
  }, [here !== undefined, key]);
  // Whoever has come for one part finds it at the top, also when what stands above it grows, until they move the paper themselves.
  const part = a.page === 'observe' ? a.part : undefined;
  useEffect(() => {
    const paper = body.current!;
    const sheet = paper.querySelector('article');
    if (!part || !here || !sheet) return undefined;
    const watch = new ResizeObserver(() => {
      const own = sheet.querySelector(`[data-part="${part}"]`);
      if (own) paper.scrollTop += own.getBoundingClientRect().top - paper.getBoundingClientRect().top - 14;
    });
    watch.observe(sheet);
    const stop = (): void => watch.disconnect();
    const HANDS = ['wheel', 'pointerdown', 'keydown'] as const;
    for (const h of HANDS) paper.addEventListener(h, stop, { passive: true });
    return () => {
      stop();
      for (const h of HANDS) paper.removeEventListener(h, stop);
    };
  }, [key, part, here !== undefined]);
  useEffect(() => {
    const leave = (e: KeyboardEvent): void => {
      if (e.key !== 'Escape' || e.defaultPrevented) return;
      under = [];
      travel(close);
    };
    window.addEventListener('keydown', leave);
    return () => window.removeEventListener('keydown', leave);
  }, [close]);
  useEffect(() => {
    const paper = body.current!.parentElement!;
    return () => {
      lit.value = undefined;
      heading.value = '';
      // The hand goes back to what lay under the paper.
      if (byKeys && (document.activeElement === document.body || paper.contains(document.activeElement))) document.querySelector<HTMLElement>('.globe:not([inert]), .river .water')?.focus({ preventScroll: true });
    };
  }, []);

  const below = here && under.at(-1)?.key !== key ? under.at(-1) : under.at(-2);
  const model = here ?? (late ? value : undefined);
  return (
    <aside class={`sheet${full ? ' full' : ''}${WIDE.has(kind) ? ' drawn' : ''}`} aria-label={model?.title ?? 'A sheet'}>
      <div class="slip">
        {below ? <a href={below.hash}>Back to {below.title.replace(/^(The|A|An) /, (x) => x.toLowerCase())}</a> : <span />}
        <span class="ends">
          <button type="button" class="pull" onClick={() => setFull(!full)}>
            {full ? 'Smaller' : 'Larger'}
          </button>
          <a href={close} onClick={() => (under = [])}>
            Close
          </a>
        </span>
      </div>
      <div class="body" ref={body} tabIndex={-1}>
        {error ? (
          <p class="waiting">This sheet could not be written. {error.message.split('\n')[0]}</p>
        ) : value === null && !late ? (
          <p class="waiting">There is no such thing in this world.</p>
        ) : model ? (
          <article class={`of-${model.kind}${here ? '' : ' late'}`}>
            <h1 ref={title} tabIndex={-1} class={model.kind === 'word' ? 'word' : undefined}>
              {model.cite ? (
                <>
                  {model.title.slice(0, -model.cite.length)}
                  <i class="word">{model.cite}</i>
                </>
              ) : (
                model.title
              )}
            </h1>
            {(model.said || model.means) && (
              <p class="said">
                {model.say && <Hear say={[model.say]} what={model.title} />}
                {model.said && <span class="ipa">{model.said}</span>}
                {model.said && model.means && ', '}
                {model.means && <>“{model.means}”</>}
              </p>
            )}
            <div class="opening">
              {model.opening.map((t, i) => (
                <p key={i}>
                  <Words text={t} />
                </p>
              ))}
            </div>
            {model.parts.map((p, i) => {
              const key = `${model.kind}${model.id} ${i}`;
              return p.t === 'later' ? <Later key={key} of={p} year={year} /> : <Section key={key} of={p} year={year} />;
            })}
          </article>
        ) : (
          <p class="waiting soon">The sheet is being written.</p>
        )}
      </div>
      {model && !here && !error && <p class="writing soon">The next sheet is being written.</p>}
    </aside>
  );
}

/** What is being done while a part is not there yet, as long as whoever does it has not said so himself. */
const DOING: Record<Extract<Part, { t: 'later' }>['ask']['query'], string> = {
  grammar: 'The sentence is being put together.', signs: 'The signs are being drawn.', papers: 'The texts are being read.', standsIn: 'The texts are being read.', voices: 'The texts of the time are being read.', relics: 'The last speaker is being asked.',
  object: 'The object is being brought to the lamp.', wording: 'The words are being taken apart.', strokes: 'The sign is being drawn.',
};

/** Parts that take longer to find out come when they are ready, some of them piece by piece. */
function Later({ of, year }: { of: Extract<Part, { t: 'later' }>; year: number }) {
  // Every one of these questions has a list of parts for an answer.
  const { value, error, doing } = useAsk(of.ask.query as 'grammar', of.ask.args as Args<'grammar'>);
  const now = doing ?? DOING[of.ask.query];
  if (error)
    return (
      <section class="coming">
        {of.head && <h2>{of.head}</h2>}
        <p>This could not be found out. {error.message.split('\n')[0]}</p>
      </section>
    );
  if (!value || (value.length === 0 && doing)) return of.size ? <Awaited size={of.size} /> : (
    <section class="coming" aria-busy="true">
      <h2>{of.head}</h2>
      <p>{now}</p>
    </section>
  );
  return (
    <>
      {value.map((p, i) => (
        <Section key={i} of={p} year={year} />
      ))}
      {doing && (
        <p class="coming more-of-it" aria-busy="true">
          {now}
        </p>
      )}
    </>
  );
}

function Section({ of, year }: { of: Part; year: number }) {
  return (
    <section data-part={'head' in of && of.head ? partOf(of.head) : undefined}>
      {'head' in of && of.head && <h2>{of.head}</h2>}
      <Inside of={of} year={year} />
    </section>
  );
}

function Inside({ of, year }: { of: Part; year: number }) {
  switch (of.t) {
    case 'prose':
      return (
        <>
          {of.text.map((t, i) => (
            <p key={i}>
              <Words text={t} />
            </p>
          ))}
        </>
      );
    case 'annals':
      return <Annals of={of} />;
    case 'list':
      return <List of={of} />;
    case 'curve':
      return <TimeCurve of={of} year={year} />;
    case 'spans':
      return <Spans of={of} year={year} most={7} />;
    case 'kin':
      return <Kin of={of} />;
    case 'chain':
      return <Chain links={of.links} />;
    case 'lines':
      return <Family of={of} year={year} />;
    case 'sounds':
      return <SoundChart of={of} />;
    case 'laws':
      return <Laws of={of} />;
    case 'compare':
      return <Compare of={of} />;
    case 'gloss':
      return <Sentences of={of} />;
    case 'endings':
      return <Endings of={of} />;
    case 'glossary':
      return <Glossary of={of} />;
    case 'path':
      return <Path of={of} year={year} />;
    case 'reflexes':
      return <Reflexes of={of} />;
    case 'shapes':
      return <Shapes of={of} />;
    case 'signs':
      return <SignTable of={of} />;
    case 'figures':
      return <Figures of={of} />;
    case 'strokes':
      return <Strokes of={of} />;
    case 'object':
      return <ObjectPlate key={of.doc} of={of} />;
    case 'says':
      return <Says of={of} />;
    case 'words':
      return <WordByWord of={of} />;
    case 'papers':
      return <Papers of={of} />;
    case 'table':
      return <Table of={of} />;
    case 'voices':
      return <Voices of={of} />;
    case 'row':
      return <Row of={of} />;
    case 'rhyme':
      return <Rhyme of={of} />;
    case 'later':
      return null;
  }
}

type AnnalsPart = Extract<Part, { t: 'annals' }>;

/** Two rows more are no reason for a button. */
const cut = (rows: number, show: number): number => (rows <= show + 2 ? rows : show);

/** The rows that made the greatest stir, in the order of time. */
function greatest(of: AnnalsPart): AnnalsPart['rows'] {
  const chosen = new Set([...of.rows].sort((a, b) => b.weight - a.weight).slice(0, cut(of.rows.length, of.show)));
  return of.rows.filter((r) => chosen.has(r));
}

/** What happened, in order: first only what made the greatest stir, on request all of it. */
function Annals({ of }: { of: AnnalsPart }) {
  const [all, setAll] = useState(false);
  const rows = all ? of.rows : greatest(of);
  return (
    <>
      <ol class="rows">
        {rows.map((r, i) => (
          <li key={i}>
            {r.event === undefined ? (
              <span class="left">{r.year}</span>
            ) : (
              <a class="left" href={eventHref(r.event, r.year)}>
                {r.year}
              </a>
            )}
            <span>
              <Words text={r.text} />
            </span>
          </li>
        ))}
      </ol>
      <More all={all} rest={of.rows.length - rows.length} set={setAll} />
    </>
  );
}

/** Rows in their order: the first of them, or, where they weigh something, the weightiest. */
function first(rows: readonly ListRow[], show: number): readonly ListRow[] {
  const n = cut(rows.length, show);
  if (rows.length <= n || rows[0]!.weight === undefined) return rows.slice(0, n);
  const chosen = new Set([...rows].sort((a, b) => b.weight! - a.weight!).slice(0, n));
  return rows.filter((r) => chosen.has(r));
}

function List({ of }: { of: Extract<Part, { t: 'list' }> }) {
  const [all, setAll] = useState(false);
  const rows = all ? of.rows : first(of.rows, of.show);
  const wide = of.rows.some((r) => r.left.length > 6);
  return (
    <>
      {of.note && (
        <p class="note">
          <Words text={of.note} />
        </p>
      )}
      {of.as === 'boring' ? (
        <Boring rows={of.rows} shown={rows} />
      ) : (
        <ol class={`rows${wide ? ' wide' : ''}${of.as === 'stories' ? ' stories' : ''}`}>
          {rows.map((r, i) => (
            <li key={i}>
              <span class="left">{r.left}</span>
              <span>
                {r.title && (
                  <h3>
                    <a href={hrefOf(r.title.to as SheetKind, r.title.id, r.title.year, r.title.part)}>{r.title.text}</a>
                  </h3>
                )}
                <Words text={r.text} />
              </span>
            </li>
          ))}
        </ol>
      )}
      <More all={all} rest={of.rows.length - rows.length} set={setAll} />
    </>
  );
}

function Table({ of }: { of: Extract<Part, { t: 'table' }> }) {
  return (
    <>
      <table class="beside">
        <thead>
          <tr>
            <td />
            {of.columns.map((c, i) => (
              <th key={i} scope="col">
                <Words text={c} />
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {of.rows.map((r) => (
            <tr key={r.label}>
              <th scope="row">{r.label}</th>
              {r.cells.map((c, i) => (
                <td key={i}>
                  <Words text={c} />
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      {of.note && (
        <p>
          <Words text={of.note} />
        </p>
      )}
    </>
  );
}

function More({ all, rest, set }: { all: boolean; rest: number; set: (all: boolean) => void }) {
  if (!all && rest <= 0) return null;
  return (
    <button type="button" class="more" onClick={() => set(!all)}>
      {all ? 'Fewer' : `${rest} more`}
    </button>
  );
}
