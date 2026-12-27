/**
 * Sounds that answer each other between the texts and one of the lists. They come out of the words that were matched; whoever sees
 * that z stands where today they say ɾ writes it down as a rule, and from then on the page carries the old words over by it.
 */
import { signal } from '@preact/signals';
import { useMemo, useState } from 'preact/hooks';
import { english } from '../../../desk/plain.ts';
import type { KnownWord } from '../../../desk/types.ts';
import { weighLaws } from '../../../desk/weigh.ts';
import { bare, check, correspondences, scholar } from '../../../tongue/phon/index.ts';
import type { Form } from '../../../tongue/types.ts';
import { Hear } from '../../parts/hear.tsx';
import { desk } from '../play.ts';
import { inWords } from '../words.tsx';
import { typesOf } from './corpus.ts';
import { carried, readWord, soundOf } from './reading.ts';
import { inSentence, Scale } from './scale.tsx';
import { Choice } from './signs.tsx';
import { belief, corpus, notebook, open, script, write } from './state.ts';
import { Word } from './things.tsx';

const list = signal<number | undefined>(undefined);

export interface Pair {
  word: string;
  old: Form;
  now: KnownWord;
}

const letter = (id: number): string => (id === 0 ? '\u2205' : scholar(String.fromCharCode(id)));

export function LawsSheet() {
  const d = desk.value;
  const s = script.value;
  const c = corpus.value;
  const n = notebook.value;
  const b = belief.value;
  const [draft, setDraft] = useState('');
  const e = d?.evidence;
  const pairs = useMemo((): Pair[] => {
    if (!e || !n || !b || !c) return [];
    return n.equations.flatMap((q) => {
      const now = q.known === undefined ? undefined : e.words[q.known];
      const old = c.words.has(q.word) ? soundOf(readWord({ types: typesOf(q.word), figure: false }, b)) : undefined;
      return now && old ? [{ word: q.word, old, now }] : [];
    });
  }, [e, n, b, c]);
  if (!d || !s || !c || !n || !e) return null;
  const have = e.sources.filter((x) => pairs.some((p) => p.now.source === x.id)).sort((x, y) => pairs.filter((p) => p.now.source === y.id).length - pairs.filter((p) => p.now.source === x.id).length);
  const to = have.find((x) => x.id === list.value) ?? have[0];
  const mine = pairs.filter((p) => p.now.source === to?.id);
  const rules = to ? n.laws.filter((l) => l.from === s.script && l.to === to.id).map((l) => l.rule) : [];
  const table = correspondences(mine.map((p) => [bare(p.old), bare(p.now.form)] as const));
  const total = new Map<number, number>();
  for (const x of table) total.set(x.a, (total.get(x.a) ?? 0) + x.count);
  const answers = table.filter((x) => x.a !== x.b && (x.count >= 2 || mine.length < 6)).sort((x, y) => y.count / (total.get(y.a)! + 2) - x.count / (total.get(x.a)! + 2)).slice(0, 24);
  const same = table.filter((x) => x.a === x.b).reduce((a, x) => a + x.count, 0);
  const wrong = draft.trim() === '' ? undefined : check(draft.trim());
  const put = (next: readonly string[], what: string): void => void write(what, [{ t: 'laws', from: s.script, to: to!.id, rules: [...next] }]);
  const add = (): void => {
    if (!to || draft.trim() === '' || wrong) return;
    put([...rules, draft.trim()], 'a sound law');
    setDraft('');
  };
  return (
    <article class="laws-sheet">
      <header>
        <h1>Sound laws</h1>
        <p class="quiet">Words change by rule: where one old sound became another, it did so in every word. What was matched shows which answers which.</p>
      </header>
      {!to ? (
        <p>
          Nothing is matched yet. As soon as a word of the texts stands beside a word of a list, with a sound under every sign, their sounds are compared here.{' '}
          <button type="button" class="link" onClick={() => open({ sheet: 'text' })}>
            Back to the texts
          </button>
        </p>
      ) : (
        <>
          <Choice label="List" now={String(to.id)} onpick={(x) => (list.value = Number(x))} of={have.map((x) => [String(x.id), `with ${x.title.replace(/^The/, 'the')} (${pairs.filter((p) => p.now.source === x.id).length})`] as const)} />
          <section>
            <h2>What answers what</h2>
            <p class="quiet">
              From {inWords(mine.length)} matched {mine.length === 1 ? 'word' : 'words'}. {same > 0 ? `${same} sounds are the same in both.` : ''}
            </p>
            {answers.length > 0 ? (
              <ul class="answers">
                {answers.map((x) => (
                  <li key={`${x.a}/${x.b}`}>
                    <button type="button" title="Begin a rule with it" onClick={() => setDraft(`${letter(x.a)} > ${letter(x.b)}`)}>
                      <span class="ipa">{letter(x.a)}</span> <span class="colon">:</span> <span class="ipa">{letter(x.b)}</span>
                    </button>
                    <span class="quiet">
                      in {x.count} of {total.get(x.a)}
                    </span>
                    <span class="ipa quiet">
                      {x.words.slice(0, 2).map((i) => `${scholar(mine[i]!.old)} : ${scholar(bare(mine[i]!.now.form))}`).join(', ')}
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p>Nothing returns often enough to be a rule.</p>
            )}
          </section>
          <section>
            <h2>Rules</h2>
            {rules.length > 0 && (
              <ol class="rules">
                {rules.map((r, i) => (
                  <li key={`${i}${r}`}>
                    <span class="ipa">{r}</span>
                    <button type="button" class="link quiet" onClick={() => put(rules.filter((_, k) => k !== i), 'striking out a rule')}>
                      Strike it out
                    </button>
                  </li>
                ))}
              </ol>
            )}
            <div class="seek">
              <input
                type="text"
                class="ipa"
                placeholder="p > f / V_V"
                aria-label="A rule"
                value={draft}
                spellcheck={false}
                autocomplete="off"
                onInput={(ev) => setDraft(ev.currentTarget.value)}
                onKeyDown={(ev) => ev.key === 'Enter' && add()}
              />
            </div>
            <p class="quiet">{wrong ? <span class="refused">{wrong.message}</span> : 'The old sound, > , the new one; after a stroke where it happens: V_V between vowels, _# at the end of the word.'}</p>
            {draft.trim() !== '' && !wrong && (
              <button type="button" class="step" onClick={add}>
                Write it down
              </button>
            )}
          </section>
          {rules.length > 0 && <Explained script={s.script} to={to.id} />}
          <section>
            <h2>The matched words</h2>
            <ul class="pairs">
              {mine.map((p) => {
                const then = carried(p.old, n.laws, s.script, to.id);
                return (
                  <li key={p.word}>
                    <Word of={p.word} says={false} />
                    <span class="ipa">{scholar(p.old)}</span>
                    <span class="ipa">{rules.length > 0 ? scholar(then) : ''}</span>
                    <span>
                      <i class="ipa">{scholar(p.now.form)}</i> <Hear say={[p.now.form]} what={scholar(p.now.form)} />
                    </span>
                    <span class="quiet">{english(p.now.means)}</span>
                  </li>
                );
              })}
            </ul>
          </section>
        </>
      )}
    </article>
  );
}

function Explained({ script: no, to }: { script: number; to: number }) {
  const d = desk.value!;
  const n = notebook.value!;
  const w = useMemo(() => weighLaws(d.evidence, d.scripts.find((s) => s.script === no)?.texts ?? [], n, no, to), [d.evidence, d.scripts, n, no, to]);
  if (w.of < 3) return null;
  return (
    <div class="weighed">
      <p>{inSentence(w)}</p>
      <Scale w={w} />
    </div>
  );
}
