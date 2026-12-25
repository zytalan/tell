/** One sheet of paper at a time about whatever was asked for: a person, a town, a war. The worker writes it, this lays it out. */
import { useEffect, useRef, useState } from 'preact/hooks';
import type { Kind, Part, SheetModel } from '../../worker/queries/rich.ts';
import type { Args } from '../../worker/queries/index.ts';
import { useAsk } from '../client.ts';
import { Chain, eventHref, Kin, Spans, TimeCurve } from '../parts/drawings.tsx';
import { Compare, Endings, Family, Glossary, Laws, Sentences, SoundChart } from '../parts/language.tsx';
import { ObjectPlate, Papers, Says, WordByWord } from '../parts/document.tsx';
import { Hear } from '../parts/hear.tsx';
import { Path, Reflexes } from '../parts/path.tsx';
import { Figures, Shapes, SignTable, Strokes } from '../parts/signs.tsx';
import { subject, Words } from '../parts/thing.tsx';
import { address, format, type SheetKind } from '../router.ts';
import { heading, lit, year as shown } from './state.ts';

/** Sheets with drawings that gain from a larger piece of paper. */
const WIDE: ReadonlySet<SheetKind> = new Set(['word', 'script', 'sign', 'document']);

/** Sheets that lie under the one on top, for the way back: what they were about, and their address. */
let under: { key: string; title: string; hash: string }[] = [];

export function SheetView({ kind, id, onplace }: { kind: SheetKind; id: number; onplace: (m: SheetModel) => void }) {
  const a = address.value;
  // The year of the address, not of the ruler: while the ruler moves, a sheet does not change.
  const year = (a.page === 'observe' ? a.year : undefined) ?? shown.peek();
  const { value, error, late } = useAsk('sheet', { kind: kind as Kind, id, year });
  const [full, setFull] = useState(false);
  const body = useRef<HTMLDivElement>(null);
  const key = `${kind} ${id}`;
  const here = value && value.kind === kind && value.id === id ? value : undefined;
  const close = a.page === 'observe' ? format({ page: 'observe', seed: a.seed, year, ...(a.show ? { show: a.show } : {}) }) : '#/';
  subject.value = key;

  useEffect(() => {
    body.current!.scrollTop = 0;
  }, [key]);
  useEffect(() => {
    if (!here) return;
    const now = { key, title: here.title, hash: location.hash };
    const before = under.findIndex((u) => u.key === key);
    under = [...(before >= 0 ? under.slice(0, before) : under), now].slice(-40);
    onplace(here);
    heading.value = here.title;
    lit.value = here.life && { life: here.life, years: here.parts.flatMap((p) => (p.t === 'annals' ? greatest(p).map((x) => x.year) : [])) };
  }, [here !== undefined, key]);
  useEffect(() => {
    const leave = (e: KeyboardEvent): void => {
      if (e.key !== 'Escape' || e.defaultPrevented) return;
      under = [];
      location.hash = close;
    };
    window.addEventListener('keydown', leave);
    return () => window.removeEventListener('keydown', leave);
  }, [close]);
  useEffect(
    () => () => {
      lit.value = undefined;
      heading.value = '';
    },
    [],
  );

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
          <article class={`${model.kind}${here ? '' : ' late'}`}>
            <h1 class={model.kind === 'word' ? 'word' : undefined}>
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
        ) : null}
      </div>
    </aside>
  );
}

/** Parts that take longer to find out come when they are ready; until then only their heading stands there. */
function Later({ of, year }: { of: Extract<Part, { t: 'later' }>; year: number }) {
  // Every one of these questions has a list of parts for an answer.
  const { value } = useAsk(of.ask.query as 'grammar', of.ask.args as Args<'grammar'>);
  if (!value)
    return (
      <section class="coming">
        <h2>{of.head}</h2>
      </section>
    );
  return (
    <>
      {value.map((p, i) => (
        <Section key={i} of={p} year={year} />
      ))}
    </>
  );
}

function Section({ of, year }: { of: Part; year: number }) {
  return (
    <section>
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

function List({ of }: { of: Extract<Part, { t: 'list' }> }) {
  const [all, setAll] = useState(false);
  const rows = all ? of.rows : of.rows.slice(0, cut(of.rows.length, of.show));
  const wide = of.rows.some((r) => r.left.length > 6);
  return (
    <>
      {of.note && (
        <p class="note">
          <Words text={of.note} />
        </p>
      )}
      <ol class={`rows${wide ? ' wide' : ''}`}>
        {rows.map((r, i) => (
          <li key={i}>
            <span class="left">{r.left}</span>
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

function More({ all, rest, set }: { all: boolean; rest: number; set: (all: boolean) => void }) {
  if (!all && rest <= 0) return null;
  return (
    <button type="button" class="more" onClick={() => set(!all)}>
      {all ? 'Fewer' : `${rest} more`}
    </button>
  );
}
