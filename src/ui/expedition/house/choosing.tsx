/** What one asks for tonight: a sentence that has begun, and the ways it can go on. Nothing here is a form. */
import { useEffect, useRef, useState } from 'preact/hooks';
import type { TypeId } from '../../../desk/types.ts';
import type { AskedFor, DeskView, View } from '../../../game/types.ts';
import { MOST_SHOWN, type SentenceChange } from '../../../speaker/types.ts';
import { TOPICS } from '../../../tongue/concepts/lists.ts';
import { SENTENCES } from '../../../tongue/sentences.ts';
import { Photograph } from '../photograph.tsx';
import { busy, late } from '../play.ts';
import { byHeart, nameOf, pieceName, taken } from '../words.tsx';
import { askedBefore, CHANGES, drawings, firstSentences, heartOf, her, lessons, NAMED, readable, sentence, sentenceOf, she, textKey, type Before, type Readable } from './asking.ts';
import { Beginning } from './aloud.tsx';
import { Running } from './running.tsx';
import { Drawn } from './signs.tsx';
import { VoiceSwitch } from './switch.tsx';
import { undecided } from './voice.ts';

type Open = 'words' | 'sentence' | 'reading';

interface Props {
  v: View;
  d: DeskView | undefined;
  why: string;
  onAsk: (asked: AskedFor) => void;
}

/** "the burnt clay tablet from Numvehunyu" */
export function pieceIn(v: View, piece: number): string {
  const p = v.pieces[piece];
  return p ? `the ${pieceName(p).split(',')[0]!.toLowerCase()} from ${nameOf(v.mounds[p.mound]!)}` : 'a tablet';
}

export function Choosing({ v, d, why, onAsk }: Props) {
  const { who } = v.speaker;
  const [open, setOpen] = useState<Open | undefined>();
  const [draft, setDraft] = useState<AskedFor | undefined>();
  const before = askedBefore(v.speaker.evenings);
  const texts = d ? readable(d) : [];
  const teach = d ? lessons(d, v.speaker.signs) : [];
  const pictures = d ? drawings(d) : [];
  const take = (a: AskedFor): void => {
    setOpen(undefined);
    setDraft(a);
  };
  if (draft) return <Finished {...{ v, d, why, onAsk, draft, setDraft, teach, pictures }} />;
  const end = (o: Open, text: string) => (
    <button type="button" class="end" aria-expanded={open === o} onClick={() => setOpen(open === o ? undefined : o)}>
      {text}
    </button>
  );
  return (
    <div class={`choosing${open ? ' opened' : ''}`}>
      <div class="begun" role="group" aria-label="Tonight you ask">
        <p class="lead">Tonight you ask</p>
        <ul>
          <li class={open === 'words' ? 'open' : undefined}>
            {end('words', 'about …')}
            {open === 'words' && <Topics before={before} take={take} />}
          </li>
          <li class={open === 'sentence' ? 'open' : undefined}>
            {end('sentence', 'how one says …')}
            {open === 'sentence' && <Sentences before={before} take={take} />}
          </li>
          <li>
            what{' '}
            <Running
              or="or"
              of={NAMED.map(([of, name]) => (
                <button type="button" class={`end${before.names.has(of) ? ' had' : ''}`} onClick={() => take({ t: 'names', of })}>
                  {name}
                </button>
              ))}
            />{' '}
            are called
          </li>
          {pictures.length > 0 && (
            <li>
              <button type="button" class="end" onClick={() => take({ t: 'show', types: [] })}>
                what a sign may show …
              </button>
            </li>
          )}
          <li>
            <button type="button" class="end" onClick={() => take({ t: 'story' })}>
              {v.speaker.story === 0 ? 'for a story' : 'how the story goes on'}
            </button>
          </li>
          {(v.speaker.rhymes ?? []).length > 0 && (
            <li>
              to hear once more{' '}
              <Running
                or="or"
                of={v.speaker.rhymes!.map(({ which, says }) => (
                  <button type="button" class={`end${before.again.has(which) ? ' had' : ''}`} onClick={() => take({ t: 'again', which })}>
                    {byHeart(says)}
                  </button>
                ))}
              />
            </li>
          )}
        </ul>
      </div>
      <div class="begun" role="group" aria-label="or you">
        <p class="lead">or you</p>
        <ul>
          {texts.length > 0 && d && (
            <li class={open === 'reading' ? 'open' : undefined}>
              {end('reading', `read to ${her(who)} from …`)}
              {open === 'reading' && <Texts {...{ v, d, texts, before, take }} />}
            </li>
          )}
          {teach.length > 0 && (
            <li>
              <button type="button" class="end" onClick={() => take({ t: 'write', script: teach[0]!.script })}>
                show {her(who)} the signs
              </button>
            </li>
          )}
          {!before.book && (
            <li>
              <button type="button" class="end" onClick={() => take({ t: 'book' })}>
                leave {her(who)} a notebook and a pencil
              </button>
            </li>
          )}
          <li>
            <button type="button" class="end" onClick={() => take({ t: 'sit' })}>
              ask for nothing, and sit
            </button>
          </li>
        </ul>
      </div>
      {/* Signs and texts come from the desk, which takes a while after a summer: then there is more to choose from. */}
      {!d && v.pieces.length > 0 && <p class="laying">The tablets are still being laid out.</p>}
    </div>
  );
}

const Topics = ({ before, take }: { before: Before; take: (a: AskedFor) => void }) => (
  <p class="many">
    <Running
      of={TOPICS.map((t) => (
        <button type="button" class={before.topics.has(t.id) ? 'had' : undefined} onClick={() => take({ t: 'words', topic: t.id })}>
          {t.title}
        </button>
      ))}
    />
  </p>
);

function Sentences({ before, take }: { before: Before; take: (a: AskedFor) => void }) {
  const [all, setAll] = useState(false);
  const few = firstSentences(before);
  const list = all ? SENTENCES.map((_, i) => i) : few;
  return (
    <ul class="sentences">
      {list.map((i) => (
        <li key={i}>
          <button type="button" class={before.sentences.has(i) ? 'had' : undefined} onClick={() => take({ t: 'sentence', sentence: i, changes: [] })}>
            {sentenceOf(i)}
          </button>
        </li>
      ))}
      {!all && (
        <li>
          <button type="button" class="rest" onClick={() => setAll(true)}>
            and {SENTENCES.length - list.length} others
          </button>
        </li>
      )}
    </ul>
  );
}

const FEW = 5;

const Texts = ({ before, take, ...rest }: { v: View; d: DeskView; texts: Readable[]; before: Before; take: (a: AskedFor) => void }) => (
  <TextsWith {...rest} had={before.texts} take={(piece, block) => take({ t: 'reading', piece, block })} />
);

/** Texts to choose one from, each with its photograph and with what can be said of it; also for print and for the last text. */
export function TextsWith({ v, d, texts, had, take }: { v: View; d: DeskView; texts: Readable[]; had: ReadonlySet<string>; take: (piece: number, block: number) => void }) {
  const [all, setAll] = useState(false);
  const list = all ? texts : texts.slice(0, FEW);
  return (
    <ul class="to-read">
      {list.map(({ text }) => (
        <li key={textKey(text)}>
          <Photograph piece={v.pieces[text.piece]!} />
          <button type="button" class={had.has(textKey(text)) ? 'had' : undefined} onClick={() => take(text.piece, text.block)}>
            <Beginning d={d} text={text} />
          </button>
        </li>
      ))}
      {!all && texts.length > FEW && (
        <li>
          <span />
          <button type="button" class="rest" onClick={() => setAll(true)}>
            and {texts.length - FEW} others
          </button>
        </li>
      )}
    </ul>
  );
}

interface FinishedProps extends Props {
  draft: AskedFor;
  setDraft: (a: AskedFor | undefined) => void;
  teach: ReturnType<typeof lessons>;
  pictures: ReturnType<typeof drawings>;
}

/** The sentence stands there whole. What belongs to it can still be changed, and one can still think of something else. */
function Finished({ v, d, why, onAsk, draft, setDraft, teach, pictures }: FinishedProps) {
  const { who } = v.speaker;
  const s = sentence(draft, who, { story: v.speaker.story, ...(draft.t === 'reading' ? { piece: pieceIn(v, draft.piece) } : draft.t === 'again' ? { heart: heartOf(v.speaker, draft.which) } : {}) });
  const go = useRef<HTMLButtonElement>(null);
  // The line stays until one has gone in, even when the voice has been turned on by it.
  const [first] = useState(() => undecided.peek());
  const empty = draft.t === 'show' && draft.types.length === 0;
  const whole = useRef<HTMLDivElement>(null);
  useEffect(() => {
    go.current?.focus({ preventScroll: true });
    // Chosen at the end of a long list, the sentence stands above the window, where the list began.
    const { top, bottom } = whole.current!.getBoundingClientRect();
    if (top < 90 || bottom > innerHeight) whole.current!.scrollIntoView({ block: 'center', behavior: 'instant' });
  }, []);
  useEffect(() => {
    const key = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') setDraft(undefined);
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, []);
  const text = draft.t === 'reading' ? d?.scripts.flatMap((x) => x.texts).find((t) => t.piece === draft.piece && t.block === draft.block) : undefined;
  const lesson = draft.t === 'write' ? teach.find((x) => x.script === draft.script) : undefined;
  return (
    <div class="choosing finished" ref={whole}>
      <p class="whole">
        {s.begins} <em>{s.ends}</em>
        {draft.t === 'sentence' ? '.'.slice(/[?!.]$/.test(s.ends) ? 1 : 0) : s.stop}
      </p>
      {draft.t === 'sentence' && <Changes now={draft.changes} set={(changes) => setDraft({ ...draft, changes })} />}
      {text && d && (
        <div class="read-small">
          <Photograph piece={v.pieces[text.piece]!} />
          <p>
            <Beginning d={d} text={text} most={60} />
          </p>
        </div>
      )}
      {lesson && d && (
        <>
          {teach.length > 1 && (
            <p class="which">
              Those of{' '}
              <Running
                stop="."
                of={teach.map((x) => (
                  <button type="button" aria-pressed={x === lesson} onClick={() => setDraft({ t: 'write', script: x.script })}>
                    script {x.name}
                  </button>
                ))}
              />
            </p>
          )}
          <ul class="lesson">
            {lesson.types.map((id) => {
              const value = d.values.find((x) => x.type === id)?.value;
              return (
                <li key={id}>
                  <Drawn glyph={d.evidence.specimens[d.signs.types[id]!.best]!.glyph} size={44} />
                  <i class="word">{value?.t === 'sound' ? taken(value.form) : ''}</i>
                </li>
              );
            })}
          </ul>
        </>
      )}
      {draft.t === 'show' && d && <Pictures d={d} from={pictures} now={draft.types} set={(types) => setDraft({ t: 'show', types })} had={askedBefore(v.speaker.evenings).shown} />}
      {why && <p class="refused">{why}</p>}
      <p class="go">
        <button type="button" class={`step${late.value ? ' meanwhile' : ''}`} ref={go} disabled={busy.value || empty} onClick={() => onAsk(draft)}>
          {late.value ? 'Somebody is coming to the door' : 'Go in'}
        </button>
        {!late.value && (
          <button type="button" class="less" onClick={() => setDraft(undefined)}>
            Something else
          </button>
        )}
      </p>
      {first && (
        <p class="can-be-heard">
          What {she(who)} says in {who.sex === 'f' ? 'her' : 'his'} own language can be heard. <VoiceSwitch />.
        </p>
      )}
    </div>
  );
}

function Changes({ now, set }: { now: readonly SentenceChange[]; set: (c: SentenceChange[]) => void }) {
  return (
    <p class="changes">
      And what becomes of it with{' '}
      <Running
        or="or"
        stop={now.length > 0 ? '.' : ','}
        of={CHANGES.map(([c, name]) => (
          <button type="button" aria-pressed={now.includes(c)} onClick={() => set(now.includes(c) ? now.filter((x) => x !== c) : [...now, c])}>
            {name}
          </button>
        ))}
      />
      {now.length === 0 && ' if one wants to know.'}
    </p>
  );
}

const PAGE = 36;

function Pictures({ d, from, now, set, had }: { d: DeskView; from: ReturnType<typeof drawings>; now: readonly TypeId[]; set: (t: TypeId[]) => void; had: ReadonlySet<TypeId> }) {
  const [at, setAt] = useState(0);
  const [all, setAll] = useState(false);
  const script = from[at]!;
  const list = all ? script.types : script.types.slice(0, PAGE);
  const full = now.length >= MOST_SHOWN;
  return (
    <div class="pictures">
      <p class="which">
        {now.length === 0 ? 'Lay out what you want to ask about, at most twelve.' : full ? 'Twelve are enough for one evening.' : ''}
        {from.length > 1 && (
          <>
            {' '}
            From{' '}
            <Running
              stop="."
              of={from.map((x, i) => (
                <button type="button" aria-pressed={i === at} onClick={() => (setAt(i), setAll(false))}>
                  script {x.script}
                </button>
              ))}
            />
          </>
        )}
      </p>
      <ul class="lesson">
        {list.map((id) => {
          const on = now.includes(id);
          const type = d.signs.types[id]!;
          return (
            <li key={id}>
              <button type="button" aria-pressed={on} disabled={full && !on} class={had.has(id) && !on ? 'had' : undefined} aria-label={`Sign ${type.name}`} onClick={() => set(on ? now.filter((x) => x !== id) : [...now, id])}>
                <Drawn glyph={d.evidence.specimens[type.best]!.glyph} size={44} />
              </button>
            </li>
          );
        })}
      </ul>
      {!all && script.types.length > PAGE && (
        <button type="button" class="rest" onClick={() => setAll(true)}>
          and {script.types.length - PAGE} others
        </button>
      )}
    </div>
  );
}
