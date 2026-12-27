/**
 * The card of a sign: its drawing, how often and where in the word it stands, what it is taken for, all drawings of it. Here two
 * signs are put together that are one, and drawings are taken out that do not belong.
 */
import { signal } from '@preact/signals';
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { english } from '../../../desk/plain.ts';
import type { Hand, MoundId, SpecimenId, TypeId, Value } from '../../../desk/types.ts';
import type { DeskView, View } from '../../../game/types.ts';
import { scholar } from '../../../tongue/phon/index.ts';
import type { Form } from '../../../tongue/types.ts';
import { busy, desk, view } from '../play.ts';
import { letters } from '../lettering.ts';
import { count, nameOf, upper } from '../words.tsx';
import { keyOf, number, times, type Corpus, type SignCard } from './corpus.ts';
import { Ink, Sign } from './glyphs.tsx';
import { Echo } from './match.tsx';
import { choose } from './object.tsx';
import { findMeanings, opened, written } from './reading.ts';
import type { Near } from './scales.worker.ts';
import { askEye, corpus, eye, fellowsOf, heard, lookAlikes, looking, merge, notebook, open, setValue, split, tried, typeName, write } from './state.ts';
import { SignOf, Word } from './things.tsx';
import { rareLetters, readTyped } from './typed.ts';

type Kind = Value['t'];
const KINDS: [Kind, string][] = [['sound', 'a sound'], ['word', 'a word or a thing'], ['num', 'a number'], ['class', 'a class'], ['divider', 'parts words']];
/** What signs that are not read say of the word beside them: the sort of thing it is. The commonest ones of the dictionary of meanings. */
const FIELDS = ['people', 'kin', 'faith', 'space', 'land', 'water', 'beasts', 'herding', 'plants', 'farming', 'food', 'vessels', 'stone', 'craft', 'cloth', 'house', 'time', 'war', 'rule', 'speech', 'motion'];

/** What the last value was, so that three hundred sounds are not each begun with a choice. */
const kind = signal<Kind>('sound');

function Bars({ g }: { g: SignCard }) {
  const most = Math.max(1, g.first, g.middle, g.last);
  // Apart far enough for the words under them.
  const step = Math.round(letters() * 3.9);
  return (
    <svg class="bars" width={step * 3 + 6} height="64" viewBox={`0 0 ${step * 3 + 6} 64`} role="img" aria-label={`${upper(times(g.first))} at the beginning of a word, ${times(g.middle)} in the middle, ${times(g.last)} at the end`}>
      {([['first', g.first], ['middle', g.middle], ['last', g.last]] as const).map(([name, n], i) => {
        const h = Math.round((n / most) * 34);
        return (
          <g key={name} transform={`translate(${i * step} 0)`}>
            <rect x="0" y={47 - h} width={step - 6} height={Math.max(h, n > 0 ? 1.5 : 0)} />
            <text x="0" y={43 - h}>
              {n}
            </text>
            <text x="0" y="61" class="of">
              {name}
            </text>
          </g>
        );
      })}
      <path d={[0, 1, 2].map((i) => `M${i * step} 47.5h${step - 6}`).join('')} />
    </svg>
  );
}

function Meanings({ onpick, eyes }: { onpick: (means: string) => void; eyes?: preact.ComponentChildren }) {
  const e = desk.value!.evidence;
  const [text, setText] = useState('');
  const [at, setAt] = useState(0);
  const found = useMemo(() => findMeanings(e, text), [e, text]);
  return (
    <div class="seek">
      <input
        type="text"
        placeholder="What it shows or means, in English"
        aria-label="What it shows or means, in English"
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
          else if (ev.key === 'Enter' && found[at]) {
            onpick(found[at]!.means);
            setText('');
          } else if (ev.key === 'Escape') ev.currentTarget.blur();
          else return;
          ev.preventDefault();
        }}
      />
      {found.length > 0 ? (
        <ul class="found" role="listbox">
          {found.map((m, i) => (
            <li key={m.means} role="option" aria-selected={i === at}>
              <button type="button" onClick={() => (onpick(m.means), setText(''))}>
                {m.en} <small>{m.lists === 0 ? 'nobody told a word for it' : m.lists === 1 ? 'in one list' : `in ${m.lists} lists`}</small>
              </button>
            </li>
          ))}
        </ul>
      ) : (
        eyes
      )}
    </div>
  );
}

/** How sure they are, beside what they think of first. */
const share = (x: number, top: number): string => (x >= 0.6 ? 'clearly' : x >= 0.35 * top ? 'perhaps' : 'hardly');

/** What the student sees in it. They know as little as anybody, but have good eyes. */
function Eye({ type, onpick }: { type: TypeId; onpick: (means: string) => void }) {
  const seen = eye.value.get(type);
  if (!seen)
    return looking.value.has(type) ? (
      <p class="quiet">The student is looking at it.</p>
    ) : (
      <p class="quiet">
        <button type="button" class="link" onClick={() => void askEye(type)}>
          Ask the student
        </button>{' '}
        what it looks like.
      </p>
    );
  const things = seen.things.filter((x) => x.sure > 0.03 && x.means.length > 0).slice(0, 5);
  if (things.length === 0 || seen.nothing > 0.9) return <p class="quiet">The student sees nothing in it.</p>;
  return (
    <div class="eyes">
      <p class="quiet">The student sees</p>
      <ul>
        {things.map((x) => (
          <li key={x.thing}>
            <span>
              {x.means.slice(0, 3).map((m, i) => (
                <span key={m}>
                  {i > 0 && ', '}
                  <button type="button" class="link" onClick={() => onpick(m)}>
                    {english(m)}
                  </button>
                </span>
              ))}
            </span>
            <small>{share(x.sure, things[0]!.sure)}</small>
          </li>
        ))}
      </ul>
    </div>
  );
}

function SoundField({ type, c }: { type: TypeId; c: Corpus }) {
  const n = notebook.value!;
  const d = desk.value!;
  const v = n.values.get(type)?.value;
  const known = heard.value;
  const el = useRef<HTMLInputElement>(null);
  const [text, setText] = useState<string | undefined>();
  const r = useMemo(() => (text === undefined || text.trim() === '' ? undefined : readTyped(text, known)), [text, known]);
  const good = r && r.wrong === undefined && r.form !== '' ? r.form : undefined;
  const then = useMemo(() => (good === undefined ? [] : opened(c, d.evidence, n, new Map([[type, good]]), 6)), [good, c, d.evidence, n, type]);
  const put = (x: string): void => {
    setText(x);
    const y = readTyped(x, known);
    tried.value = x.trim() !== '' && y.wrong === undefined && y.form !== '' ? new Map([[type, y.form]]) : undefined;
  };
  const keep = (hand: Hand, form: Form | undefined = good): void => {
    const f = form ?? (v?.t === 'sound' ? v.form : undefined);
    if (f === undefined) return;
    setText(undefined);
    void setValue(type, { t: 'sound', form: f }, hand);
  };
  const rare = useMemo(() => rareLetters(known), [known]);
  return (
    <>
      <div class="sound-field">
        <input
          ref={el}
          data-value
          class={text !== undefined ? 'typing' : undefined}
          value={text ?? (v?.t === 'sound' ? scholar(v.form) : '')}
          placeholder="ka"
          aria-label={`The sound of ${typeName(type)}`}
          spellcheck={false}
          autocomplete="off"
          autocapitalize="off"
          onInput={(e) => put(e.currentTarget.value)}
          onFocus={(e) => e.currentTarget.select()}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              keep(e.ctrlKey || e.metaKey ? 'ink' : 'pencil');
              e.currentTarget.blur();
            } else if (e.key === 'Escape') {
              e.preventDefault();
              setText(undefined);
              tried.value = undefined;
              const t = e.currentTarget;
              setTimeout(() => t.blur());
            }
          }}
        />
        <span class="understood">
          {r?.wrong !== undefined ? (
            <span class="refused">{r.wrong} is no sound I know a letter for.</span>
          ) : good !== undefined ? (
            <>
              <i class="ipa">{scholar(good)}</i>
              {r!.others.length > 0 && (
                <span class="quiet">
                  , or{' '}
                  {r!.others.map((f, i) => (
                    <button key={i} type="button" class="ipa link" onClick={() => put(scholar(f))}>
                      {scholar(f)}
                    </button>
                  ))}
                </span>
              )}
            </>
          ) : null}
        </span>
      </div>
      <p class="hands-on">
        <button type="button" class="step" disabled={good === undefined} onClick={() => keep('pencil')}>
          Pencil it in
        </button>
        <button type="button" class="step" data-ink disabled={good === undefined && v?.t !== 'sound'} onClick={() => keep('ink')}>
          Ink it
        </button>
      </p>
      {rare.length > 0 && (
        <p class="rare ipa" aria-label="Letters for sounds one has heard">
          {rare.map((x) => (
            <button key={x} type="button" title="A letter for a sound one has heard" onClick={() => (put((text ?? '') + x), el.current?.focus())}>
              {x}
            </button>
          ))}
        </p>
      )}
      {then.length > 0 && (
        <>
          <p class="lead">Then one could read</p>
          <ul class="echoes">
            {then.map((o) => (
              <Echo key={o.word} word={o.word} sounds={o.sounds} times={o.count} like={o.like} />
            ))}
          </ul>
        </>
      )}
    </>
  );
}

function ValueOf({ type, c }: { type: TypeId; c: Corpus }) {
  const held = notebook.value!.values.get(type);
  const v = held?.value;
  const picture = (c.signs.get(type)?.picture ?? 0) * 2 > (c.signs.get(type)?.count ?? 0);
  const [as, setAs] = useState<Kind>(v?.t ?? (picture ? 'word' : (c.signs.get(type)?.figure ?? 0) * 2 > (c.signs.get(type)?.count ?? 0) ? 'num' : kind.peek()));
  const put = (value: Value, hand: Hand = 'pencil'): void => void setValue(type, value, hand);
  return (
    <section class="value-of">
      <h3>What it says</h3>
      {v && (
        <p class="now-says">
          <span class={`v ${held!.hand}${v.t === 'sound' ? '' : ' en'}`}>{v.t === 'divider' ? 'It parts words' : written(v)}</span> <span class="quiet">in {held!.hand}.</span>{' '}
          {held!.hand === 'pencil' && v.t !== 'sound' && (
            <button type="button" class="link" data-ink onClick={() => put(v, 'ink')}>
              Ink it
            </button>
          )}{' '}
          <button type="button" class="link" onClick={() => void setValue(type, undefined, 'pencil')}>
            Rub it out
          </button>
        </p>
      )}
      <p class="kinds" role="radiogroup" aria-label="What kind of sign it is">
        {KINDS.map(([k, what]) => (
          <button
            key={k}
            type="button"
            role="radio"
            aria-checked={as === k}
            onClick={() => {
              setAs(k);
              if (k === 'sound' || k === 'word') kind.value = k;
              tried.value = undefined;
            }}
          >
            {what}
          </button>
        ))}
      </p>
      {as === 'sound' && <SoundField key={type} type={type} c={c} />}
      {as === 'word' && <Meanings onpick={(means) => put({ t: 'word', means })} eyes={<Eye type={type} onpick={(means) => put({ t: 'word', means })} />} />}
      {as === 'num' && (
        <p class="numbers">
          {[1, 2, 3, 5, 6, 8, 10, 12, 20, 50, 60, 100, 120, 600, 1000].map((x) => (
            <button key={x} type="button" aria-pressed={v?.t === 'num' && v.n === x} onClick={() => put({ t: 'num', n: x })}>
              {x}
            </button>
          ))}
          <input
            data-value
            inputMode="numeric"
            size={4}
            placeholder="another"
            aria-label="Another number"
            onKeyDown={(e) => {
              const x = Number(e.currentTarget.value);
              if (e.key === 'Enter' && Number.isInteger(x) && x > 0) put({ t: 'num', n: x }, e.ctrlKey || e.metaKey ? 'ink' : 'pencil');
            }}
          />
        </p>
      )}
      {as === 'class' && (
        <p class="numbers">
          {FIELDS.map((f) => (
            <button key={f} type="button" aria-pressed={v?.t === 'class' && v.field === f} onClick={() => put({ t: 'class', field: f })}>
              {f}
            </button>
          ))}
        </p>
      )}
      {as === 'divider' && (
        <p>
          It stands between words and says nothing.{' '}
          <button type="button" class="link" onClick={() => put({ t: 'divider' })}>
            So it is
          </button>
        </p>
      )}
    </section>
  );
}

function Beside({ g }: { g: SignCard }) {
  const row = (m: ReadonlyMap<TypeId, number>): [TypeId, number][] => [...m].sort((a, b) => b[1] - a[1]).slice(0, 6);
  const [a, b] = [row(g.before), row(g.after)];
  if (a.length + b.length === 0) return null;
  const line = (what: string, list: [TypeId, number][]) =>
    list.length > 0 && (
      <li>
        <span class="quiet">{what}</span>
        <span class="signs-of">
          {list.map(([t, n]) => (
            <span key={t}>
              <SignOf type={t} size={24} />
              <small>{n}</small>
            </span>
          ))}
        </span>
      </li>
    );
  return (
    <section class="beside">
      <h3>Beside it</h3>
      <ul>
        {line('before it', a)}
        {line('after it', b)}
      </ul>
    </section>
  );
}

/** Signs of other scripts that are written down as the same: what one of them says, all say. */
function Fellows({ type, d }: { type: TypeId; d: DeskView }) {
  const all = fellowsOf(d, type).slice(1);
  if (all.length === 0) return null;
  return (
    <section class="fellows">
      <h3>The same in {all.length === 1 ? 'another script' : 'other scripts'}</h3>
      <ul>
        {all.map((t) => (
          <li key={t}>
            <SignOf type={t} size={38} />
            <span class="quiet">script {d.scripts.find((s) => s.script === d.signs.types[t]!.script)?.name}</span>
            <button type="button" class="link" disabled={busy.value} title="What is written with them stays" onClick={() => void write('two signs parted', [{ t: 'unpair', type: t }])}>
              not the same
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

function Drawings({ type, g, d, v }: { type: TypeId; g: SignCard; d: DeskView; v: View }) {
  const [out, setOut] = useState<ReadonlySet<SpecimenId> | undefined>();
  const [all, setAll] = useState(false);
  const mounds = [...g.mounds].sort((a, b) => b[1].length - a[1].length || a[0] - b[0]);
  const most = all ? Infinity : 60;
  let left = most;
  const touch = (id: SpecimenId): void => {
    if (!out) {
      choose(d, id);
      return;
    }
    const next = new Set(out);
    if (!next.delete(id)) next.add(id);
    setOut(next);
  };
  return (
    <section class="drawings">
      <h3>
        All drawings
        {g.count > 1 && (
          <button type="button" class="link" onClick={() => setOut(out ? undefined : new Set())}>
            {out ? 'Leave them' : 'Take some out'}
          </button>
        )}
      </h3>
      {out && (
        <p class="quiet">
          Touch those that are another sign.{' '}
          {out.size > 0 && (
            <button type="button" class="link" disabled={busy.value} onClick={() => void split(type, [...out]).then((ok) => ok && setOut(undefined))}>
              Make {out.size === 1 ? 'it a sign of its own' : `these ${number(out.size)} a sign of their own`}
            </button>
          )}
        </p>
      )}
      {mounds.map(([m, ids]: [MoundId, SpecimenId[]]) => {
        const here = ids.slice(0, Math.max(0, left));
        left -= ids.length;
        if (here.length === 0) return null;
        return (
          <div class="from" key={m}>
            <p>
              {nameOf(v.mounds[m]!)} <small>{ids.length}</small>
            </p>
            <ul>
              {here.map((id) => (
                <li key={id}>
                  <button type="button" aria-pressed={out?.has(id)} title={`On piece ${d.evidence.specimens[id]!.piece + 1}`} onClick={() => touch(id)}>
                    <Ink e={d.evidence} id={id} size={28} />
                  </button>
                </li>
              ))}
            </ul>
          </div>
        );
      })}
      {g.count > 60 && !all && (
        <button type="button" class="link more" onClick={() => setAll(true)}>
          All {g.count}
        </button>
      )}
    </section>
  );
}

function Alike({ type, d }: { type: TypeId; d: DeskView }) {
  const [near, setNear] = useState<Near | undefined>();
  useEffect(() => {
    let here = true;
    void lookAlikes(type).then((x) => here && x && setNear(x));
    return () => {
      here = false;
    };
  }, [type, d.signs]);
  if (!near || near.length === 0) return null;
  return (
    <section class="alike">
      <h3>The same sign as</h3>
      <p class="quiet">These look most like it. If one of them is the same sign by another hand, put it here.</p>
      <ul>
        {near.slice(0, 7).map(({ type: t }) => (
          <li key={t}>
            <SignOf type={t} size={38} />
            <button type="button" class="link" disabled={busy.value} title={`${typeName(t)}, ${d.signs.types[t]!.members.length} drawings, becomes ${typeName(type)}`} onClick={() => void merge(type, t)}>
              the same
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function SignPage({ type }: { type: TypeId }) {
  const d = desk.value;
  const v = view.value;
  const c = corpus.value;
  const [over, setOver] = useState(false);
  const [all, setAll] = useState(false);
  const body = useRef<HTMLDivElement>(null);
  useEffect(() => {
    setAll(false);
    body.current?.scrollTo(0, 0);
  }, [type]);
  if (!d || !v || !c || !notebook.value) return null;
  const t = d.signs.types[type]!;
  const g = c.signs.get(type) ?? { type, count: 0, first: 0, middle: 0, last: 0, alone: 0, figure: 0, picture: 0, before: new Map(), after: new Map(), words: new Set<string>(), pieces: new Map(), mounds: new Map() };
  const words = c.list.filter((w) => g.words.has(w.key));
  const beside = c.list.filter((w) => w.beside.has(type)).sort((a, b) => b.beside.get(type)! - a.beside.get(type)! || b.count - a.count);
  const drop = (e: DragEvent): void => {
    e.preventDefault();
    setOver(false);
    const other = Number(e.dataTransfer?.getData('text/sign') || NaN);
    if (Number.isInteger(other) && other !== type && d.signs.types[other]?.script === t.script) void merge(type, other);
  };
  return (
    <article class="index-card sign-card">
      <header>
        <p class="what">
          <span>
            Sign {t.name}, {count(t.members.length, 'drawing')} on {count(new Set(t.members.map((id) => d.evidence.specimens[id]!.piece)).size, 'piece')}
          </span>
          <button type="button" onClick={() => open({ card: undefined })} title="Put the card away (Esc)">
            Put away
          </button>
        </p>
      </header>
      <div class="body" ref={body}>
        <div class="portrait">
          <span
            class={`large s${type}${over ? ' over' : ''}`}
            title="Drop another sign here if it is the same"
            onDragOver={(e) => {
              e.preventDefault();
              setOver(true);
            }}
            onDragLeave={() => setOver(false)}
            onDrop={drop}
          >
            <Sign type={type} size={118} />
          </span>
          <div>
            {g.first + g.middle + g.last > 0 && <Bars g={g} />}
            <p class="quiet">
              {[g.alone > 0 && `${times(g.alone)} a word by itself`, g.figure > 0 && `${times(g.figure)} in figures`, g.picture > 0 && `${times(g.picture)} alone beside a figure`].filter(Boolean).map((x, i) => (i === 0 ? upper(x as string) : x)).join(', ')}
            </p>
          </div>
        </div>
        <ValueOf key={type} type={type} c={c} />
        <Fellows type={type} d={d} />
        {beside.length > 0 && (
          <section>
            <h3>Words beside it</h3>
            <ul class="with-count">
              {beside.slice(0, 8).map((w) => (
                <li key={w.key}>
                  <Word of={w.key} />
                  <small>{times(w.beside.get(type)!)}</small>
                </li>
              ))}
            </ul>
          </section>
        )}
        <Beside g={g} />
        {words.length > 0 && (
          <section>
            <h3>Words with it</h3>
            <ul class="with-count">
              {(all ? words : words.slice(0, 10)).map((w) => (
                <li key={keyOf(w.types)}>
                  <Word of={w.key} />
                  <small>{w.count}</small>
                </li>
              ))}
            </ul>
            {words.length > 10 && !all && (
              <button type="button" class="link more" onClick={() => setAll(true)}>
                {words.length - 10} more
              </button>
            )}
          </section>
        )}
        <Alike type={type} d={d} />
        {g.count > 0 && <Drawings key={`d${type}`} type={type} g={g} d={d} v={v} />}
      </div>
    </article>
  );
}
