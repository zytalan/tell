/** All signs of a script: in the order in which they were found, by how often they stand, as a chart of sounds, and as pupils learnt them. */
import { signal } from '@preact/signals';
import { useEffect, useMemo } from 'preact/hooks';
import type { TypeId } from '../../../desk/types.ts';
import type { DeskView } from '../../../game/types.ts';
import { scholar } from '../../../tongue/phon/index.ts';
import { SEG_MASK, SEGMENTS } from '../../../tongue/phon/segments.ts';
import type { Form } from '../../../tongue/types.ts';
import { desk } from '../play.ts';
import { count, upper } from '../words.tsx';
import { courseFor, layTogether, order, type Order } from './along.ts';
import { times, type Corpus } from './corpus.ts';
import { Sign } from './glyphs.tsx';
import type { Course } from './laying.ts';
import { RowSheet, Turns, Witnesses } from './rows.tsx';
import { belief, corpus, open, script } from './state.ts';
import { Under } from './text.tsx';

const only = signal(false);

/** A choice written as words in a line, the chosen one marked. */
export function Choice<T extends string>({ of, now, onpick, label }: { of: readonly (readonly [T, string])[]; now: T; onpick: (x: T) => void; label: string }) {
  return (
    <p class="kinds" role="radiogroup" aria-label={label}>
      {of.map(([k, what]) => (
        <button key={k} type="button" role="radio" aria-checked={k === now} onClick={() => onpick(k)}>
          {what}
        </button>
      ))}
    </p>
  );
}

function One({ type, size = 34 }: { type: TypeId; size?: number }) {
  const b = belief.value!;
  const tried = b.tried?.get(type);
  const v = b.n.values.get(type);
  return (
    <button type="button" class={`one c s${type}`} data-s={type} draggable onDragStart={(e) => e.dataTransfer?.setData('text/sign', String(type))} onClick={() => open({ card: { t: 'sign', type } })}>
      <Sign type={type} size={size} />
      <Under c={tried !== undefined ? { type, value: { t: 'sound', form: tried }, trial: true } : v ? { type, value: v.value, hand: v.hand } : { type }} />
    </button>
  );
}

export function SignsSheet() {
  const d = desk.value;
  const s = script.value;
  const c = corpus.value;
  const b = belief.value;
  const row = s && courseFor(s);
  // The row is put together as soon as somebody looks at the signs, and those of the other scripts when one of them is before them.
  const all = order.value === 'row' && d ? d.scripts : s ? [s] : [];
  useEffect(() => all.forEach(layTogether), [d, s, order.value]);
  if (!d || !s || !c || !b) return null;
  const now: Order = order.value === 'row' && row === null ? 'often' : order.value;
  const types = d.signs.types.filter((t) => t.script === s.script && t.members.length > 0);
  const list = now === 'found' ? types : [...types].sort((x, y) => (c.signs.get(y.id)?.count ?? 0) - (c.signs.get(x.id)?.count ?? 0) || x.id - y.id);
  const valued = types.filter((t) => b.n.values.has(t.id)).length;
  const shown = only.value && now !== 'chart' ? list.filter((t) => !b.n.values.has(t.id)) : list;
  return (
    <article class="signs-sheet">
      <header>
        <h1>The signs of script {s.name}</h1>
        <p class="quiet">
          {types.length} different ones, {valued === 0 ? 'none of them read yet' : `${valued} of them read`}. What you write under one stands under it in every text.
        </p>
        <Choice
          label="Order"
          now={now}
          onpick={(x) => (order.value = x)}
          of={[['often', 'by how often they stand'], ['found', 'as they were found'], ['chart', 'by their sounds'], ...(row || now === 'row' ? [['row', 'as pupils learnt them'] as const] : [])]}
        />
      </header>
      {now === 'row' ? (
        row ? (
          <Row c={row} />
        ) : (
          <p class="sorting">The pieces are being laid together.</p>
        )
      ) : now === 'chart' ? (
        <Chart d={d} c={c} types={list.map((t) => t.id)} />
      ) : (
        <>
          {valued > 0 && (
            <p class="only">
              <button type="button" class="link" onClick={() => (only.value = !only.value)}>
                {only.value ? 'All of them' : 'Only those that are not read'}
              </button>
            </p>
          )}
          <ul class="all-signs">
            {shown.map((t) => (
              <li key={t.id} title={t.name}>
                <span class="n">{c.signs.get(t.id)?.count ?? 0}</span>
                <One type={t.id} />
              </li>
            ))}
          </ul>
        </>
      )}
    </article>
  );
}

function Row({ c }: { c: Course }) {
  const lost = c.signs.filter((t) => t < 0).length;
  return (
    <>
      <p class="only quiet">
        {upper(count(c.signs.length - lost, 'sign'))} in one order, put together from {count(c.witnesses.length, 'piece')} on which somebody wrote nothing else. So pupils learn their signs, line by line.{lost > 0 && ` ${upper(count(lost, 'place'))} ${lost === 1 ? 'is' : 'are'} empty.`}
      </p>
      <RowSheet c={c} />
      <Witnesses c={c} />
      <Turns c={c} />
    </>
  );
}

const vowel = (id: number): boolean => SEGMENTS[id]?.kind === 'V';
/** A vowel without its length and its nose: they share a column. */
const plainVowel = (id: number): number => id & ~3;

/** Where a value stands in the chart: consonant and vowel, 0 for none. Undefined: it is more than a chart of two sides can hold. */
export function placeInChart(form: Form): [consonant: number, vowel: number] | undefined {
  const ids = [...form].map((ch) => ch.charCodeAt(0) & SEG_MASK);
  if (ids.length === 0 || ids.length > 2) return undefined;
  if (ids.length === 1) return vowel(ids[0]!) ? [0, plainVowel(ids[0]!)] : [ids[0]!, 0];
  return !vowel(ids[0]!) && vowel(ids[1]!) ? [ids[0]!, plainVowel(ids[1]!)] : undefined;
}

const letter = (id: number): string => (id === 0 ? '' : scholar(String.fromCharCode(id)));

function Chart({ d, c, types }: { d: DeskView; c: Corpus; types: readonly TypeId[] }) {
  const b = belief.value!;
  // The scaffold: the sounds of the last speaker, who still has most of those of the ancestors. Without them, all one was told.
  const told = useMemo(() => {
    const speaker = d.evidence.sources.find((s) => s.kind === 'speaker')?.id;
    const mine = d.evidence.words.filter((w) => w.source === speaker);
    const count = new Map<number, number>();
    for (const w of mine.length > 20 ? mine : d.evidence.words) for (const ch of w.form) count.set(ch.charCodeAt(0) & SEG_MASK, (count.get(ch.charCodeAt(0) & SEG_MASK) ?? 0) + 1);
    // A sound heard once or twice may be a loan, or a slip of the ear.
    return new Set([...count].filter(([, n]) => n >= 3).map(([id]) => id));
  }, [d.evidence]);
  const cells = new Map<string, TypeId[]>();
  const [rows, columns] = [new Set<number>(), new Set<number>()];
  for (const id of told) if (vowel(id)) columns.add(plainVowel(id));
  else if (id > 0) rows.add(id);
  const more: TypeId[] = [];
  const rest: TypeId[] = [];
  for (const t of types) {
    const tried = b.tried?.get(t);
    const v = b.n.values.get(t)?.value;
    const form = tried ?? (v?.t === 'sound' ? v.form : undefined);
    if (form === undefined) {
      (v ? more : rest).push(t);
      continue;
    }
    const at = placeInChart(form);
    if (!at) {
      more.push(t);
      continue;
    }
    rows.add(at[0]);
    columns.add(at[1]);
    const key = at.join('/');
    (cells.get(key) ?? cells.set(key, []).get(key)!).push(t);
  }
  const R = [...rows].sort((x, y) => x - y);
  const C = [...columns].sort((x, y) => x - y);
  const frequent = rest.filter((t) => (c.signs.get(t)?.count ?? 0) > 0);
  return (
    <>
      <div class="chart" role="table" aria-label="Signs by consonant and vowel" style={{ gridTemplateColumns: `28px repeat(${C.length}, minmax(${C.length > 9 ? 34 : 44}px, 1fr))` }}>
        <span role="columnheader" />
        {C.map((v) => (
          <span key={v} class="letter-of" role="columnheader">
            {letter(v) || '\u2013'}
          </span>
        ))}
        {R.map((r) => [
          <span key={r} class="letter-of row-of" role="rowheader">
            {letter(r) || '\u2013'}
          </span>,
          ...C.map((v) => (
            <span key={`${r}/${v}`} class="cell" role="cell">
              {(cells.get(`${r}/${v}`) ?? []).map((t) => {
                const hand = b.tried?.has(t) ? 'trial' : b.n.values.get(t)?.hand;
                return (
                  <button key={t} type="button" class={`c s${t} ${hand}`} data-s={t} title={scholar(b.tried?.get(t) ?? (b.n.values.get(t)!.value as { form: Form }).form)} onClick={() => open({ card: { t: 'sign', type: t } })}>
                    <Sign type={t} size={25} />
                  </button>
                );
              })}
            </span>
          )),
        ])}
      </div>
      {more.length > 0 && (
        <section>
          <h2>Other values</h2>
          <ul class="all-signs">
            {more.map((t) => (
              <li key={t}>
                <One type={t} size={28} />
              </li>
            ))}
          </ul>
        </section>
      )}
      {rest.length > 0 && (
        <section class="margin-of">
          <h2>Without a place</h2>
          <ul>
            {frequent.map((t) => (
              <li key={t}>
                <button type="button" class={`c s${t}`} data-s={t} title={`${d.signs.types[t]!.name}, ${times(c.signs.get(t)!.count)}`} onClick={() => open({ card: { t: 'sign', type: t } })}>
                  <Sign type={t} size={24} />
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}
