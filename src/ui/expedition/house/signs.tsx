/** Signs as they were drawn: a line of them on the paper, and nothing beside it that says what they are. */
import type { Glyph } from '../../../script/types.ts';
import { toPath } from '../../../script/draw.ts';

/** Room around a sign inside its picture, in hundredths of its height, so that no stroke is cut. */
const EDGE = 5;

export function Drawn({ glyph, size, class: name = 'drawn' }: { glyph: Glyph; size: number; class?: string }) {
  const wide = Math.max(14, glyph.width * 100) + 2 * EDGE;
  return (
    <svg class={name} width={(wide * size) / 100} height={((100 + 2 * EDGE) * size) / 100} viewBox={`${-EDGE} ${-EDGE} ${wide} ${100 + 2 * EDGE}`} aria-hidden="true">
      <path d={toPath(glyph, 100)} />
    </svg>
  );
}

export interface Mark {
  sign?: string;
  glyph: Glyph;
  gap: boolean;
}

/** Signs in words: after a sign with a gap the next word begins, and a word is not broken. */
export function inWords(line: readonly Mark[]): Mark[][] {
  const out: Mark[][] = [[]];
  for (const s of line) {
    out.at(-1)!.push(s);
    if (s.gap) out.push([]);
  }
  return out.filter((w) => w.length > 0);
}

/** Room between two signs of a word and between two words, in heights of a sign: as in `.sign-line` (house.css). */
const NEXT = 0.11;
const WORD = 0.7;

/** How long a line is, in heights of a sign. */
const long = (line: readonly Mark[]): number =>
  inWords(line).reduce((n, w) => n + WORD + w.reduce((x, s) => x + NEXT + (Math.max(14, s.glyph.width * 100) + 2 * EDGE) / 100, -NEXT), -WORD);

/** A line of signs in somebody's hand. For whoever cannot see it, only how many there are: more nobody knows. */
export function SignLine({ of }: { of: readonly Mark[] }) {
  return (
    <span class="sign-line" role="img" aria-label={`${of.length} signs`}>
      {inWords(of).map((w, i) => (
        <span key={i}>
          {w.map((s, k) => (
            <Drawn key={k} glyph={s.glyph} size={100} />
          ))}
        </span>
      ))}
    </span>
  );
}

/** A sheet out of the school notebook with signs on its lines. A line stays a line: the hand is as large as the longest allows. */
export function SignSheet({ lines, called, name }: { lines: readonly (readonly Mark[])[]; called: string; name?: boolean }) {
  const most = Math.max(1, ...lines.slice(name ? 1 : 0).map(long));
  return (
    <div class="page-of-signs" role="group" aria-label={called}>
      {lines.map((l, i) => (
        <p key={i} class={name && i === 0 ? 'name' : undefined} style={{ '--long': (name && i === 0 ? long(l) : most).toFixed(2) }}>
          <SignLine of={l} />
        </p>
      ))}
    </div>
  );
}
