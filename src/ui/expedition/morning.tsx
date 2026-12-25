/**
 * The first morning: one page. Who sent you, what is on the table, who lives in the house, and the letter with the questions.
 */
import type { View } from '../../game/types.ts';
import { inWords, Sentence, upper } from './words.tsx';
import { Hear } from '../parts/hear.tsx';

export function Morning({ v, on }: { v: View; on: () => void }) {
  const books = v.sources.filter((s) => s.kind === 'notebook');
  const { who } = v.speaker;
  return (
    <main class="morning">
      <article>
        <h1>The first morning</h1>
        <div class="told">
          <p>
            The Institute has sent you here with a foreman, {inWords(v.teams.length)} teams and a student. On the map lie {inWords(v.mounds.length)} mounds, the farthest {v.country.reach} kilometres from this house. The summer has {inWords(v.weeks)} weeks,
            and the money lasts for {v.money} weeks of work of one team.
          </p>
          <p>Others were here before you. They have left {books.length === 1 ? 'a notebook' : `${inWords(books.length)} notebooks`} with words of languages that nobody speaks any more.</p>
          <ul class="books">
            {books.map((b) => (
              <li key={b.id}>
                <span>{b.title}</span>
                <span class="quiet">{b.about}</span>
              </li>
            ))}
          </ul>
          <p>
            In the house lives {upper(who.about.replace(/\.$/, ''))}
            {'. '}
            <span class="heard">
              <Hear say={[who.name]} what={who.called} />
            </span>
          </p>
          <p class="spoken">Languages spoken: 1</p>
        </div>
      </article>
      <article class="post">
        <p class="quiet">From the Institute</p>
        <p>We should like to have answers to {inWords(v.questions.length)} questions, and with each of them how sure you are. Whether they are right nobody here can tell.</p>
        <ol>
          {v.questions.map((q) => (
            <li key={q.no}>
              <span>
                <Sentence of={q.text} quiet />
              </span>
            </li>
          ))}
        </ol>
        <button type="button" class="step" ref={(el) => el?.focus({ preventScroll: true })} onClick={on}>
          Unfold the map
        </button>
      </article>
    </main>
  );
}
