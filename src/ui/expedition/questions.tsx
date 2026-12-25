/** The seven questions, with the answers one can choose from. They can be read at any time; answered they are at the end. */
import type { PlaceProps } from './index.tsx';
import { Sentence } from './words.tsx';

export function Questions({ v }: PlaceProps) {
  return (
    <main class="page questions">
      <h1>The questions</h1>
      <p class="quiet">Asked by the Institute on the first morning. One of the answers under each is the right one.</p>
      <ol class="asked">
        {v.questions.map((q) => (
          <li key={q.no}>
            <p class="q">
              <Sentence of={q.text} />
            </p>
            <ul>
              {q.options.map((o, i) => (
                <li key={i}>
                  <Sentence of={o} quiet />
                </li>
              ))}
            </ul>
          </li>
        ))}
      </ol>
    </main>
  );
}
