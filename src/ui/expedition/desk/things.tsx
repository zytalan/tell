/** The state of things: what lies there, what the scales say, and where one could take hold of it. */
import { useEffect, useState } from 'preact/hooks';
import type { Weight } from '../../../desk/types.ts';
import type { ScriptView, View } from '../../../game/types.ts';
import { desk, view } from '../play.ts';
import { byHeart, count, inWords, nameOf, upper } from '../words.tsx';
import { courseFor, layTogether, order, pick } from './along.ts';
import { placeNames, times, type WordCard } from './corpus.ts';
import { Sign } from './glyphs.tsx';
import { readWord, written } from './reading.ts';
import { FEW, inSentence, Scale } from './scale.tsx';
import { WhatLiesWhere } from './sheets.tsx';
import { belief, corpus, corpusFor, notebook, open, openScript, script, weigh } from './state.ts';
import { Says } from './text.tsx';

/** So many texts of a script are scraps. */
const SCRAPS = 2;
/** With so many signs read somebody has found the way about. */
const AT_HOME = 6;

/** A word as a small thing one can take up: its signs, and how far it is read. */
export function Word({ of, size = 22, says = true }: { of: string; size?: number; says?: boolean }) {
  const b = belief.value;
  const types = of.split('-').map(Number);
  return (
    <button type="button" class="word-of" data-w={of} onClick={() => open({ card: { t: 'word', word: of } })}>
      <span class="cells">
        {types.map((t, i) => (
          <span key={i} class={`c s${t}`}>
            <Sign type={t} size={size} />
          </span>
        ))}
      </span>
      {says && b && <Says r={readWord({ types, figure: false }, b)} />}
    </button>
  );
}

export function SignOf({ type, size = 26, title }: { type: number; size?: number; title?: string }) {
  return (
    <button type="button" class={`sign-of s${type}`} data-s={type} title={title ?? desk.peek()?.signs.types[type]?.name} draggable onDragStart={(e) => e.dataTransfer?.setData('text/sign', String(type))} onClick={() => open({ card: { t: 'sign', type } })}>
      <Sign type={type} size={size} />
    </button>
  );
}

export function Things() {
  const d = desk.value;
  const v = view.value;
  const s = script.value;
  const c = corpus.value;
  const n = notebook.value;
  const [weights, setWeights] = useState<readonly Weight[] | undefined>();
  // The engine weighed the notebook when the desk was laid out. What was written since is weighed here.
  useEffect(() => {
    if (!s || !n) return undefined;
    let here = true;
    setWeights(undefined);
    const t = setTimeout(() => void weigh(s.script, n).then((w) => here && w && setWeights(w)), 250);
    return () => {
      here = false;
      clearTimeout(t);
    };
  }, [s, n]);
  const [every, setAll] = useState(false);
  useEffect(() => {
    if (s) layTogether(s);
  }, [s]);
  if (d && v && !s)
    return (
      <div class="things">
        <header>
          <h2>The state of things</h2>
        </header>
        <p>{v.pieces.some((p) => p.onDesk) ? 'What was found is too worn to be read.' : 'Nothing with writing on it has been found.'}</p>
        <Student v={v} />
      </div>
    );
  if (!d || !v || !s || !c || !n) return null;
  const valued = [...c.signs.keys()].filter((t) => n.values.has(t)).length;
  // Where every shuffle gives the same as the notebook nothing was weighed.
  const all = (weights ?? s.weights).filter((w) => w.of > 0 && (w.found !== w.chance[0] || w.found !== w.chance[1]));
  const scales = all.filter((w) => w.of >= FEW);
  const pictures = [...c.signs.values()].filter((g) => g.picture >= 2 && g.picture * 2 > g.count - g.figure).sort((a, b) => b.picture - a.picture).slice(0, 7);
  const beside = (type: number): WordCard[] => c.list.filter((w) => (w.beside.get(type) ?? 0) >= 1).sort((a, b) => b.beside.get(type)! - a.beside.get(type)! || b.count - a.count).slice(0, 3);
  const places = placeNames(c);
  const often = c.list.filter((w) => w.types.length > 1 && w.count > 2).slice(0, 7);
  const scripts = [...d.scripts].sort((a, b) => corpusFor(b).list.length - corpusFor(a).list.length);
  // A script of which there is one text or two is no more than a name yet: they stand together in one line until somebody asks.
  const scraps = scripts.filter((x) => x !== s && x.texts.length <= SCRAPS);
  const folded = !every && scraps.length > 2;
  return (
    <div class="things">
      <header>
        <h2>The state of things</h2>
      </header>
      <ul class="scripts">
        {scripts.filter((x) => !folded || !scraps.includes(x)).map((x) => (
          <li key={x.script}>
            <button type="button" aria-current={x === s ? 'true' : undefined} onClick={() => openScript(x.script)}>
              Script {x.name}
            </button>
            <span class="quiet">
              {x.texts.length} {x.texts.length === 1 ? 'text' : 'texts'}, {corpusFor(x).signs.size} signs
            </span>
          </li>
        ))}
        {folded && (
          <li>
            <button type="button" onClick={() => setAll(true)}>
              {upper(inWords(scraps.length))} more
            </button>
            <span class="quiet">of which there {scraps.every((x) => x.texts.length === 1) ? 'is one text each' : 'are one or two texts'}</span>
          </li>
        )}
      </ul>
      <section>
        <h3>Script {s.name}</h3>
        <p>
          {upper(count(c.signs.size, 'different sign'))} in {count(c.list.reduce((a, w) => a + w.count, 0), 'word')}. {valued === 0 ? 'None of them is read yet.' : `${upper(count(valued, 'is', 'are'))} read.`}
        </p>
        {n.values.size === 0 && <p>To read a sign is to write down what it stands for: a sound, a word or a number. It then stands in pencil under that sign in every text, and what turns out wrong can be rubbed out.</p>}
        {all.length > scales.length && <p class="quiet">Too few words can be read to the end to weigh them against chance.</p>}
        {scales.map((w) => (
          <div class="weighed" key={w.what}>
            <p>{inSentence(w)}</p>
            <Scale w={w} />
          </div>
        ))}
      </section>
      {pictures.length > 0 && (
        <section>
          <h3>Alone beside figures</h3>
          <p class="quiet">A sign that stands by itself between a word and a figure may be a picture of what was counted, and the word its name. Take up the sign and say what it shows, then the word.</p>
          <ul class="hold">
            {pictures.map((g) => {
              const value = n.values.get(g.type)?.value;
              return (
                <li key={g.type}>
                  <SignOf type={g.type} size={34} />
                  <span class="of">
                    {times(g.picture)}
                    {value && <b>{written(value)}</b>}
                  </span>
                  <span class="with">
                    {beside(g.type).map((w) => (
                      <Word key={w.key} of={w.key} />
                    ))}
                  </span>
                </li>
              );
            })}
          </ul>
        </section>
      )}
      {places.length > 0 && (
        <section>
          <h3>At home in one place</h3>
          <p class="quiet">A word that is written much oftener at one mound than elsewhere may be the name of the place.</p>
          <ul class="hold">
            {places.map((x) => (
              <li key={x.w.key} class="at-home">
                <Word of={x.w.key} />
                <span class="of">
                  {x.times} of {x.w.count} at {nameOf(v.mounds[x.mound]!)}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}
      {pictures.length + places.length === 0 && often.length > 0 && (
        <section>
          <h3>What returns</h3>
          <p class="quiet">Nothing here stands beside figures or belongs to one place. The words that are written most often can be compared best.</p>
          <ul class="with-count">
            {often.map((w) => (
              <li key={w.key}>
                <Word of={w.key} />
                <small>{w.count}</small>
              </li>
            ))}
          </ul>
        </section>
      )}
      <SchoolRow s={s} />
      <Student v={v} />
      {n.values.size < AT_HOME && <WhatLiesWhere />}
    </div>
  );
}

/** Pieces on which somebody wrote the signs one after the other, and what one has heard said by heart: the two lie on different sheets. */
function SchoolRow({ s }: { s: ScriptView }) {
  const row = courseFor(s);
  if (!row) return null;
  const rhymes = desk.value?.evidence.rhymes ?? [];
  const see = (which?: string): void => {
    if (which !== undefined) pick(which);
    order.value = 'row';
    open({ sheet: 'signs', card: undefined });
  };
  return (
    <section>
      <h3>As pupils learnt them</h3>
      <p>
        On {count(row.witnesses.length, 'piece')} somebody did nothing but write the signs down, one after the other.{' '}
        <button type="button" class="link" onClick={() => see()}>
          {row.witnesses.length === 1 ? 'The row' : 'Laid together they make a row'}
        </button>
        {row.witnesses.length > 1 && '.'}
      </p>
      {rhymes.length > 0 && (
        <p>
          What is learnt in a row is often learnt with a verse.{' '}
          {rhymes.map((r, i) => (
            <span key={r.which}>
              {i > 0 && (i === rhymes.length - 1 ? ' and ' : ', ')}
              <button type="button" class="link" onClick={() => see(r.which)}>
                {i === 0 ? upper(byHeart(r.says)) : byHeart(r.says)}
              </button>
            </span>
          ))}{' '}
          can be laid beside it.
        </p>
      )}
    </section>
  );
}

function Student({ v }: { v: View }) {
  return (
    <section>
      <h3>The student</h3>
      <p>
        {v.may.student === true ? (v.student.free > 0 ? `Has time for ${count(v.student.free, 'piece')} of work this autumn.` : 'Has no time left this autumn, except for money.') : v.may.student}{' '}
        <button type="button" class="link" onClick={() => open({ sheet: 'student' })}>
          What they could do
        </button>
      </p>
    </section>
  );
}
