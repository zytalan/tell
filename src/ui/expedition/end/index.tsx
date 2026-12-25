/** The end, as a plain working page: chances for every answer, the last text read aloud, and then what was. It will be replaced. */
import { useEffect, useState } from 'preact/hooks';
import type { QuestionView, Reveal, View } from '../../../game/types.ts';
import { Reading } from '../desk/index.tsx';
import type { PlaceProps } from '../index.tsx';
import { act, desk, lookAtDesk, wish } from '../play.ts';
import { count, nameOf, Sentence, taken } from '../words.tsx';
import '../pages.css';

export function End({ v }: PlaceProps) {
  return v.season === 'over' ? <Revealed v={v} /> : <Answers v={v} />;
}

function Answers({ v }: { v: View }) {
  const [why, setWhy] = useState('');
  const [key, setKey] = useState('');
  useEffect(() => void lookAtDesk().catch(() => undefined), []);
  const d = desk.value;
  const texts = d?.scripts.flatMap((s) => s.texts.map((t) => ({ key: `${t.piece}/${t.block}`, t, name: `piece ${t.piece + 1}, script ${s.name}, ${count(t.words.length, 'word')}` }))) ?? [];
  const text = texts.find((x) => x.key === key) ?? texts[0];
  const [aloud, setAloud] = useState('');
  return (
    <main class="page plain">
      <h1>The answers</h1>
      <p class="quiet">Every answer gets its chance. Whoever is not sure says so: it costs less to doubt than to be sure and wrong.</p>
      <ol class="asked">
        {v.questions.map((q) => (
          <Question key={q.no} q={q} say={setWhy} />
        ))}
      </ol>
      {text && (
        <section>
          <h2>One text is read aloud</h2>
          <p>
            <select value={text.key} onChange={(e) => setKey(e.currentTarget.value)} aria-label="Text">
              {texts.map((x) => (
                <option key={x.key} value={x.key}>
                  {x.name}
                </option>
              ))}
            </select>{' '}
            <button
              type="button"
              class="link"
              onClick={() =>
                void act({ t: 'aloud', piece: text.t.piece, block: text.t.block }).then((o) => {
                  setWhy(o.ok ? '' : o.why);
                  if (o.ok) setAloud(text.key);
                })
              }
            >
              {aloud === text.key ? 'This one' : 'Take this one'}
            </button>
          </p>
          {d && <Reading d={d} of={text.t} />}
        </section>
      )}
      {why && <p class="refused">{why}</p>}
    </main>
  );
}

function Question({ q, say }: { q: QuestionView; say: (why: string) => void }) {
  const even = 1 / q.options.length;
  const [chances, setChances] = useState<number[]>(q.chances ?? q.options.map(() => even));
  const sum = chances.reduce((a, b) => a + b, 0);
  const set = (i: number, to: number): void => {
    // The others share what is left as they did before.
    const rest = sum - chances[i]!;
    setChances(chances.map((x, k) => (k === i ? to : rest > 1e-6 ? (x / rest) * (1 - to) : (1 - to) / (chances.length - 1))));
  };
  const give = (): void => void act({ t: 'answer', question: q.no, chances }).then((o) => say(o.ok ? '' : o.why));
  return (
    <li>
      <p class="q">
        <Sentence of={q.text} quiet />
      </p>
      <ul>
        {q.options.map((o, i) => (
          <li key={i} class="chance">
            <span>
              <Sentence of={o} quiet />
            </span>
            <input type="range" min={0} max={100} value={Math.round((100 * chances[i]!) / sum)} aria-label={`Chance of answer ${i + 1}`} onInput={(e) => set(i, Number(e.currentTarget.value) / 100)} onChange={give} />
            <small>{Math.round((100 * chances[i]!) / sum)} in 100</small>
          </li>
        ))}
      </ul>
    </li>
  );
}

function Revealed({ v }: { v: View }) {
  const [r, setR] = useState<Reveal | undefined>();
  const [why, setWhy] = useState('');
  useEffect(() => void wish('reveal', {}).then(setR, (e: unknown) => setWhy(String(e))), []);
  if (!r) return <main class="page plain">{why || 'The sheets are laid beside each other.'}</main>;
  return (
    <main class="page plain">
      <h1>What was</h1>
      <p>{r.calibration.text}</p>
      <p>
        Languages spoken: {r.languages.spoken}. Languages read again: {r.languages.read}.
      </p>
      <section>
        <h2>The questions</h2>
        <ol class="asked">
          {r.questions.map((q) => (
            <li key={q.no}>
              <p class="q">
                <Sentence of={q.text} quiet />
              </p>
              <ul>
                {q.options.map((o, i) => (
                  <li key={i} class={i === q.truth ? 'true' : undefined}>
                    <Sentence of={o} quiet /> <span class="quiet">{Math.round(100 * q.chances[i]!)} in 100</span>
                  </li>
                ))}
              </ul>
            </li>
          ))}
        </ol>
      </section>
      {r.story.length > 0 && (
        <section>
          <h2>The story, and what happened</h2>
          {r.story.map((s, i) => (
            <p key={i}>
              {s.told} <span class="quiet">{s.was}</span>
            </p>
          ))}
        </section>
      )}
      <section>
        <h2>The mounds</h2>
        {r.chronicle.map((c) => (
          <div key={c.mound}>
            <p>
              {nameOf(v.mounds[c.mound]!)} was called <i class="word">{taken(c.was)}</i>.
            </p>
            <ul class="quiet">
              {c.layers.map((l) => (
                <li key={l.label}>
                  {l.label}: {l.from} to {l.to}, {l.what}
                </li>
              ))}
            </ul>
          </div>
        ))}
      </section>
      <section>
        <h2>Signs</h2>
        <p>{r.signs.filter((s) => s.yours).map((s) => `${s.name} ${s.right ? 'was' : 'was not what you wrote, but'} ${s.truly}`).join('. ')}.</p>
      </section>
      <section>
        <h2>Languages</h2>
        <ul>
          {r.languages.list.map((l, i) => (
            <li key={i}>
              <i class="word">{taken(l.name)}</i>, {count(l.words, 'word')} on the desk, {Math.round(100 * l.share)} in 100 of them read
            </li>
          ))}
        </ul>
      </section>
      {r.fates.length > 0 && (
        <section>
          <h2>What became of the rest</h2>
          {r.fates.map((f, i) => (
            <p key={i}>{f.text}</p>
          ))}
        </section>
      )}
    </main>
  );
}
