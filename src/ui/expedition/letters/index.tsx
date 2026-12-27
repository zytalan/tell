/**
 * Letters: sheets lying one on the other, the newest on top, each in the way its writer writes. Whoever wants to answer prints
 * something; that is the other half of the page, and under it what has been printed.
 */
import { useEffect, useRef, useState } from 'preact/hooks';
import type { DeskView, LetterView, View } from '../../../game/types.ts';
import { ordinal } from '../../../worker/play/standing.ts';
import { Drawn } from '../house/signs.tsx';
import type { PlaceProps } from '../index.tsx';
import { act, desk, game, lookAtDesk, overnight } from '../play.ts';
import { Sentence } from '../words.tsx';
import { answered, headOf, howSure, inPrint, onTop, pile, unread } from './letters.ts';
import { Print } from './print.tsx';
import './letters.css';

export function Letters({ v }: PlaceProps) {
  const working = useRef(false);
  useEffect(() => void lookAtDesk().catch(() => undefined), [v]);
  // Somebody else works on what was printed. It takes them a while, and their letter comes when it comes.
  useEffect(() => {
    const [errand] = v.errands;
    if (!errand || working.current) return;
    working.current = true;
    void overnight({ errand })
      .then((found) => act({ t: 'post', found }))
      .finally(() => (working.current = false));
  }, [v.errands.length]);
  const spring = v.may.publish === true;
  return (
    <main class={`letters${spring ? ' spring' : ''}`}>
      <h1 class="unseen">Letters</h1>
      <Pile v={v} d={desk.value} />
      <div class="answers-to-them">
        {spring && <Print v={v} d={desk.value} />}
        <InPrint v={v} spring={spring} />
      </div>
    </main>
  );
}

/** Heads of older letters that look out from under the one on top. More than that would be a list. */
const SEEN = 6;

/** Letters that have lain on top, game by game, for as long as the browser stays on the page. */
const had = new Map<string, Set<number>>();
const hadIn = (v: View): Set<number> => {
  const key = `${v.seed}/${game.peek()?.no ?? ''}`;
  return had.get(key) ?? had.set(key, new Set()).get(key)!;
};

function Pile({ v, d }: { v: View; d: DeskView | undefined }) {
  const [on, setOn] = useState(() => onTop(v.letters, hadIn(v)));
  const [all, setAll] = useState(false);
  const sheet = useRef<HTMLElement>(null);
  const many = useRef(v.letters.length);
  // What has just come lies on top, whatever was being read.
  useEffect(() => {
    if (v.letters.length !== many.current) setOn(onTop(v.letters, hadIn(v)));
    many.current = v.letters.length;
  }, [v.letters.length]);
  const { top, under } = pile(v.letters, on);
  if (top) hadIn(v).add(top.id);
  const fresh = new Set(unread(v.letters, hadIn(v)));
  if (!top) return <p class="no-post">Nothing has come yet.</p>;
  const seen = all ? under : under.slice(-SEEN);
  return (
    <div class="pile">
      <article class={`post from-${top.from}`} key={top.id} ref={sheet} tabIndex={-1}>
        <Written l={top} v={v} d={d} />
      </article>
      {under.length > 0 && (
        <div class="under-it">
          {seen.length < under.length && (
            <button type="button" class="older" onClick={() => setAll(true)}>
              and {under.length - seen.length} older
            </button>
          )}
          <ol aria-label="Older letters">
            {seen.map((l) => {
              const h = headOf(v.letters, l);
              return (
                <li key={l.id} class={`from-${l.from}${fresh.has(l) ? ' unread' : ''}`} style={{ '--aside': `${((l.id * 37) % 9) - 4}px` }}>
                  <button
                    type="button"
                    onClick={() => {
                      setOn(l.id);
                      requestAnimationFrame(() => sheet.current?.focus({ preventScroll: false }));
                    }}
                  >
                    <span>{h.who}</span> <span class="date">{h.date}</span>
                  </button>
                </li>
              );
            })}
          </ol>
        </div>
      )}
    </div>
  );
}

/** A letter as its writer writes: an office with number and date, a colleague by hand, a teacher on lines. */
function Written({ l, v, d }: { l: LetterView; v: View; d: DeskView | undefined }) {
  const h = headOf(v.letters, l);
  const drawn = (name: string) => {
    const t = d?.signs.types.find((x) => x.name === name);
    return t && t.members.length > 0 ? d!.evidence.specimens[t.best]!.glyph : undefined;
  };
  return (
    <>
      <header>
        <h2>{h.who}</h2>
        {h.no !== undefined && <p class="no">No. {h.no}</p>}
        <p class="date">{h.date}</p>
      </header>
      {l.text.map((t, i) => (
        <p key={i}>
          <Sentence of={t} />
        </p>
      ))}
      {l.reading && l.reading.length > 0 && (
        <ul class="their-reading" aria-label="Their values">
          {l.reading.map((r, i) => {
            const g = drawn(r.sign);
            return (
              <li key={i}>
                {g ? <Drawn glyph={g} size={30} /> : <span />}
                <span class="nr">{r.sign}</span>
                <Sentence of={{ text: '{0}', said: [r.form] }} names={false} />
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}

function InPrint({ v, spring }: { v: View; spring: boolean }) {
  const years = inPrint(v);
  if (years.length === 0) return spring ? null : <p class="nothing-printed">Nothing of yours is in print.</p>;
  return (
    <section class="in-print">
      <h2>In print</h2>
      <dl>
        {years.map(({ year, papers }) => (
          <div key={year}>
            <dt>
              <span class="unseen">{ordinal(year)} year</span>
              <span aria-hidden="true">{year}</span>
            </dt>
            <dd>
              {papers.map((p, i) => {
                const a = answered(v, p.what);
                return (
                  <p key={i}>
                    <Sentence of={p.text} />
                    {a && (
                      <>
                        : <i><Sentence of={a} /></i>
                      </>
                    )}
                    . <span class="sure">{p.what.sure >= 0.9 ? 'You would swear to it' : howSure(p.what.sure).replace(/^./, (x) => x.toUpperCase())}.</span>
                  </p>
                );
              })}
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
