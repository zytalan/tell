/**
 * The first morning: one page. Whose house this is, what one has come for and how a year goes, and beside it the letter with the
 * questions. Whoever has read it knows who they are, who she is, what is asked, and that nothing runs while one thinks.
 */
import type { View } from '../../game/types.ts';
import { YEARS } from '../../game/rules.ts';
import { she } from './house/asking.ts';
import { HearHer } from './voice.tsx';
import { inWords, Sentence, typeset, upper } from './words.tsx';

/** Why one asks somebody alive about it at all. That there is a daughter among the living stands in the question itself, if it is asked. */
const asksForTheMother = (v: View): boolean => v.questions.some((q) => q.text.text.includes('the mother of the one the last speaker speaks'));

/** How far the farthest mound is, in round numbers. */
function within(v: View): number {
  const far = Math.max(50, ...v.mounds.map((m) => m.km));
  const step = far > 500 ? 100 : 50;
  return Math.ceil(far / step) * step;
}

export function Morning({ v, on }: { v: View; on: () => void }) {
  const books = v.sources.filter((s) => s.kind === 'notebook');
  const { who } = v.speaker;
  const [her, hers] = who.sex === 'f' ? ['her', 'hers'] : ['his', 'his'];
  return (
    <main class="morning">
      <article>
        <h1>The first morning</h1>
        <div class="told">
          <p>
            In this house lives {who.called}
            <HearHer say={[who.name]} what={who.called} />
            {typeset(who.about.slice(who.about.indexOf(',')))}
          </p>
          <p class="spoken">Languages spoken: 1</p>
          <p>
            Within {within(v)} km of it lie {inWords(v.mounds.length)} hills that were towns. {upper(her)} people have a name for each of them. What was written in them nobody can read any more. You have come to find out what it says.{' '}
            {asksForTheMother(v) ? `One of the languages in the ground is the mother of ${hers}. Which one, nobody knows.` : `Whether one of the languages in the ground was the mother of ${hers}, nobody knows.`}
          </p>
          <p>
            In summer the teams dig. In autumn what they found lies on your desk. In winter there are {inWords(v.evenings)} evenings in this house, and the words {she(who)} tells you can be laid under the signs. A week goes by when you let it, and a season when you are done with it. There are {inWords(YEARS)} years at most.
          </p>
          <p>Before you others wrote down words of languages that are silent now. {books.length === 1 ? 'One of their notebooks is' : `${upper(inWords(books.length))} of their notebooks are`} here.</p>
          <ul class="books">
            {books.map((b) => (
              <li key={b.id}>
                <span>{b.title}</span>
                <span class="quiet">{b.about}</span>
              </li>
            ))}
          </ul>
        </div>
      </article>
      <article class="post">
        <p class="quiet">From the Institute</p>
        <p>
          We should like to have answers to {inWords(v.questions.length)} questions, and with each of them how sure you are. They are asked for at the end. Whether they are right nobody here can tell.
        </p>
        <ol>
          {v.questions.map((q) => (
            <li key={q.no}>
              <span>
                <Sentence of={q.text} quiet />
              </span>
            </li>
          ))}
        </ol>
        <p>
          You have a foreman, {inWords(v.teams.length)} teams and a student. The money lasts for {v.money} weeks of work of one team this summer. What there is next year depends on what is found.
        </p>
        <div class="onward">
          <button type="button" class="step" ref={(el) => el?.focus({ preventScroll: true })} onClick={on}>
            Unfold the map
          </button>
        </div>
      </article>
    </main>
  );
}
