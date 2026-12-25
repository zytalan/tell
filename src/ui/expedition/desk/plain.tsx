/** A text in two lines, its signs and what is read of them, for pages on which it is only quoted. */
import { useMemo } from 'preact/hooks';
import type { SpecimenId, Text, Value } from '../../../desk/types.ts';
import type { DeskView } from '../../../game/types.ts';
import { toPath } from '../../../script/draw.ts';
import { taken } from '../words.tsx';
import '../pages.css';

export function said(v: Value | undefined): string {
  if (!v) return '';
  switch (v.t) {
    case 'sound':
      return taken(v.form);
    case 'word':
      return v.means;
    case 'class':
      return `(${v.field})`;
    case 'num':
      return String(v.n);
    case 'divider':
      return '|';
  }
}

function Sign({ d, of, size = 26 }: { d: DeskView; of: SpecimenId; size?: number }) {
  const { glyph } = d.evidence.specimens[of]!;
  return (
    <svg class="sign" width={Math.max(6, glyph.width * size)} height={size} viewBox={`-3 -3 ${glyph.width * 100 + 6} 106`} aria-hidden="true">
      <path d={toPath(glyph, 100)} />
    </svg>
  );
}

/** A text as far as the notebook reads it, and its signs. */
export function Reading({ d, of }: { d: DeskView; of: Text }) {
  const values = useMemo(() => new Map(d.values.map((x) => [x.type, x.value])), [d]);
  return (
    <>
      <p class="line-of-signs">
        {of.words.map((w, i) => (
          <span key={i}>
            {w.signs.map((x) => (
              <Sign key={x} d={d} of={x} size={22} />
            ))}
          </span>
        ))}
      </p>
      <p class="as-read">
        {of.words
          .map((w) => w.types.map((t) => said(values.get(t)) || '·').join(w.types.every((t) => values.get(t)?.t === 'sound') ? '' : '-'))
          .join(' ')}
      </p>
    </>
  );
}
