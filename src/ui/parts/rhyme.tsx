/** Things that are learnt by heart: the row of signs, and what is left of it in people who no longer know what it was. */
import { useState } from 'preact/hooks';
import type { Beat, Part } from '../../worker/queries/rich.ts';
import { Hear } from './hear.tsx';
import { Glyph } from './signs.tsx';
import { Thing, Words } from './thing.tsx';

type Of<T extends Part['t']> = Extract<Part, { t: T }>;

const Paragraphs = ({ text }: { text: Of<'row'>['text'] }) => (
  <>
    {text.map((t, i) => (
      <p key={i}>
        <Words text={t} />
      </p>
    ))}
  </>
);

/** The signs in the order in which children learnt them; what is sung in one breath stands together. */
export function Row({ of }: { of: Of<'row'> }) {
  const [all, setAll] = useState(false);
  const count = of.lines.reduce((n, l) => n + l.length, 0);
  let left = all || count <= of.show + 12 ? Infinity : of.show;
  return (
    <>
      <Paragraphs text={of.text} />
      <p class="listen">
        <Hear say={of.lines.flat().map((x) => x.say)} what="the row" id="row" /> Hear it from the beginning
      </p>
      <ol class="verses">
        {of.lines.map((l, i) => {
          if (left <= 0) return null;
          left -= l.length;
          return (
            <li key={i}>
              {l.map((x) => (
                <Thing key={x.ref.id} of={{ to: 'sign', id: x.ref.id }} class="beat">
                  <span class="stand">
                    <Glyph of={x.glyph} size={36} room={46} />
                  </span>
                  <span class="word">{x.text}</span>
                </Thing>
              ))}
            </li>
          );
        })}
      </ol>
      {count > of.show + 12 && (
        <button type="button" class="more" onClick={() => setAll(!all)}>
          {all ? 'Fewer' : `${count - of.show} more`}
        </button>
      )}
    </>
  );
}

/** Above, how it went when somebody still knew what it was; below, what is said today. */
export function Rhyme({ of }: { of: Of<'rhyme'> }) {
  const lost = of.lines.some((l) => l.some((b) => b.lost !== undefined));
  return (
    <>
      <Paragraphs text={of.text} />
      <p class="note">
        Above {of.was}, below {of.now}.{lost && ' Where something is lost, the year stands by which nobody said it any more.'}
      </p>
      <ol class="verses rhyme">
        {of.lines.map((l, i) => (
          <li key={i}>
            {l.map((b, k) => (
              <Piece key={k} of={b} />
            ))}
          </li>
        ))}
      </ol>
      <h3>As it is said now</h3>
      <ol class="said-now">
        {of.today.map((l, i) => (
          <li key={i}>
            <Hear say={l.say} what={`line ${i + 1}`} id={`${of.head} ${i}`} />
            <span>
              {l.words.map((w, k) => (
                <span key={k}>
                  <i class="word">{w.text}</i>
                  {w.means && (
                    <>
                      {' '}
                      <Thing of={w.means} class="caps" />
                    </>
                  )}{' '}
                </span>
              ))}
            </span>
          </li>
        ))}
      </ol>
      <Paragraphs text={of.after} />
    </>
  );
}

function Piece({ of: b }: { of: Beat }) {
  return (
    <span class={`beat${b.now ? '' : ' lost'}${b.first.length > 1 ? ' grown' : ''}`}>
      <span class="old">
        {b.first.map((x, i) => (
          <span key={i}>
            {x.glyph && (
              <Thing of={{ to: 'sign', id: x.ref!.id }} class="stand">
                <Glyph of={x.glyph} size={32} room={42} />
              </Thing>
            )}
            {x.means && <span class="caps">{x.means}</span>}
            <span class="word">{x.text}</span>
          </span>
        ))}
      </span>
      {b.now ? <span class="new word">{b.now.text}</span> : <small>{b.lost}</small>}
      {b.word && <Thing of={{ ...b.word.ref, text: b.word.ref.means ?? '' }} class="caps" />}
    </span>
  );
}
