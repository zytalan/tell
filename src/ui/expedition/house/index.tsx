/** The house, as a plain working page: what one asks for in the evening, and what was said. It will be replaced. */
import { useEffect, useState } from 'preact/hooks';
import type { AskedFor } from '../../../game/types.ts';
import type { Line, NameTopic, Scene, SentenceChange } from '../../../speaker/types.ts';
import { TOPICS } from '../../../tongue/concepts/lists.ts';
import { SENTENCES } from '../../../tongue/sentences.ts';
import { Hear } from '../../parts/hear.tsx';
import type { PlaceProps } from '../index.tsx';
import { act, busy, desk, lookAtDesk } from '../play.ts';
import { count, taken, upper } from '../words.tsx';
import '../pages.css';

const NAMES: [NameTopic, string][] = [['mounds', 'the mounds'], ['land', 'the land'], ['stars', 'the stars'], ['months', 'the months'], ['gods', 'the gods'], ['people', 'people']];
const CHANGES: [SentenceChange, string][] = [['many', 'of many'], ['yesterday', 'of yesterday'], ['not', 'with not'], ['question', 'as a question'], ['who', 'asking who'], ['you', 'said to you'], ['we', 'said of us']];

/** One line of a scene, words of the language in italics, each to be heard. */
function Said({ of }: { of: Line }) {
  return (
    <p class={of.who}>
      {of.text.split(/(\{\d+\})/).map((part, i) => {
        const at = /^\{(\d+)\}$/.exec(part)?.[1];
        const words = at === undefined ? undefined : (of.said?.[Number(at)] ?? []);
        if (!words) return part;
        const text = words.map(taken).join(' ');
        return (
          <span key={i} class="heard">
            <i class="word">{text}</i> <Hear say={words} what={text} mode={words.length > 1 ? 'sentence' : 'word'} />
          </span>
        );
      })}
    </p>
  );
}

export const SceneText = ({ of }: { of: Scene }) => (
  <div class="scene">
    {of.lines.map((l, i) => (
      <Said key={i} of={l} />
    ))}
  </div>
);

export function House({ v }: PlaceProps) {
  const { who, evenings, here, passing, leavings } = v.speaker;
  const [topic, setTopic] = useState('kings');
  const [sentence, setSentence] = useState(0);
  const [changes, setChanges] = useState<SentenceChange[]>([]);
  const [text, setText] = useState('');
  const [script, setScript] = useState('');
  const [why, setWhy] = useState('');
  const may = v.may.evening;
  useEffect(() => void lookAtDesk().catch(() => undefined), [v]);
  const d = desk.value;
  const ask = (asked: AskedFor): void => void act({ t: 'evening', asked }).then((o) => setWhy(o.ok ? '' : o.why));
  const texts = d?.scripts.flatMap((s) => s.texts.map((t) => ({ key: `${t.piece}/${t.block}`, t, name: `piece ${t.piece + 1}, script ${s.name}, ${count(t.words.length, 'word')}` }))) ?? [];
  const reading = texts.find((x) => x.key === text) ?? texts[0];
  const writing = d?.scripts.find((s) => String(s.script) === script) ?? d?.scripts[0];
  const wait = busy.value;
  return (
    <main class="page plain house">
      <h1>{who.called}</h1>
      <p class="quiet">{who.about}</p>
      {may === true ? (
        <section class="asking">
          <h2>
            {upper(count(v.evenings - v.evening, 'evening'))} left this winter
          </h2>
          <p>
            Ask for words about{' '}
            <select value={topic} onChange={(e) => setTopic(e.currentTarget.value)} aria-label="Topic">
              {TOPICS.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.title}
                </option>
              ))}
            </select>
            . <button type="button" class="link" disabled={wait} onClick={() => ask({ t: 'words', topic })}>Ask</button>
          </p>
          <p>
            Ask how one says{' '}
            <select value={String(sentence)} onChange={(e) => setSentence(Number(e.currentTarget.value))} aria-label="Sentence">
              {SENTENCES.map((s, i) => (
                <option key={i} value={String(i)}>
                  {s.en}
                </option>
              ))}
            </select>{' '}
            {CHANGES.map(([c, name]) => (
              <label key={c} class="check">
                <input type="checkbox" checked={changes.includes(c)} onChange={() => setChanges(changes.includes(c) ? changes.filter((x) => x !== c) : [...changes, c])} />
                {name}
              </label>
            ))}
            . <button type="button" class="link" disabled={wait} onClick={() => ask({ t: 'sentence', sentence, changes })}>Ask</button>
          </p>
          <p>
            Ask for the names of{' '}
            {NAMES.map(([n, name], i) => (
              <span key={n}>
                {i > 0 && (i === NAMES.length - 1 ? ' or ' : ', ')}
                <button type="button" class="link" disabled={wait} onClick={() => ask({ t: 'names', of: n })}>
                  {name}
                </button>
              </span>
            ))}
            .
          </p>
          {reading && (
            <p>
              Read aloud{' '}
              <select value={reading.key} onChange={(e) => setText(e.currentTarget.value)} aria-label="Text">
                {texts.map((x) => (
                  <option key={x.key} value={x.key}>
                    {x.name}
                  </option>
                ))}
              </select>
              , as the notebook reads it. <button type="button" class="link" disabled={wait} onClick={() => ask({ t: 'reading', piece: reading.t.piece, block: reading.t.block })}>Read</button>
            </p>
          )}
          {writing && (
            <p>
              Teach the signs of script{' '}
              <select value={String(writing.script)} onChange={(e) => setScript(e.currentTarget.value)} aria-label="Script">
                {d!.scripts.map((s) => (
                  <option key={s.script} value={String(s.script)}>
                    {s.name}
                  </option>
                ))}
              </select>
              . <button type="button" class="link" disabled={wait} onClick={() => ask({ t: 'write', script: writing.script })}>Teach</button>
            </p>
          )}
          <p>
            <button type="button" class="link" disabled={wait} onClick={() => ask({ t: 'story' })}>Ask for the story</button>,{' '}
            <button type="button" class="link" disabled={wait} onClick={() => ask({ t: 'book' })}>leave a school notebook and a pencil</button>, or{' '}
            <button type="button" class="link" disabled={wait} onClick={() => ask({ t: 'sit' })}>sit there and ask for nothing</button>.
          </p>
          {why && <p class="refused">{why}</p>}
        </section>
      ) : (
        <p class="quiet">{may}</p>
      )}
      {!here && passing && <SceneText of={passing} />}
      {leavings && (
        <section>
          <h2>In the box</h2>
          <ul>
            {leavings.things.map((t, i) => (
              <li key={i}>{t}</li>
            ))}
          </ul>
        </section>
      )}
      {[...evenings].reverse().map((e) => (
        <section key={`${e.when.year}/${e.when.evening}`}>
          <h2>
            Winter {e.when.year}, evening {e.when.evening + 1}
          </h2>
          <SceneText of={e.scene} />
        </section>
      ))}
    </main>
  );
}
