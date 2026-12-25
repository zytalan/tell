/** A text as it would sound with the values of the notebook: the voice of the player, with holes in it. */
import type { Text } from '../../../desk/types.ts';
import { emptyNotebook, read } from '../../../desk/notebook.ts';
import type { DeskView } from '../../../game/types.ts';
import type { Form } from '../../../tongue/types.ts';
import { taken } from '../words.tsx';

export interface Sounding {
  /** Empty where no sign of the word has a sound. */
  form: Form;
  gaps: boolean;
}

/** Line by line what would be said, as the engine works it out for the evening and for the last text. Numbers are not read. */
export function sounding(d: Pick<DeskView, 'values' | 'evidence'>, text: Text): Sounding[][] {
  const n = { ...emptyNotebook(), values: new Map(d.values.map(({ type, value, hand }) => [type, { value, hand }])) };
  return read(text, n, d.evidence).map((l) => l.words.filter((w) => w.number === undefined).map((w) => ({ form: w.sound, gaps: !w.complete })));
}

/** One word as it stands on the page: what is missing is three points, wherever in the word it was. */
export const written = (w: Sounding): string => (w.form === '' ? '…' : w.gaps ? `${taken(w.form)}…` : taken(w.form));

/** The beginning of a text, so that one knows which it is. Words of which nothing can be said run together into one gap. */
export function Beginning({ d, text, most = 14 }: { d: DeskView; text: Text; most?: number }) {
  const all = sounding(d, text).flat();
  const out: string[] = [];
  for (const w of all) {
    const s = written(w);
    if (s === '…' && out.at(-1) === '…') continue;
    out.push(s);
    if (out.length >= most) break;
  }
  return <i class="word">{out.join(' ')}{all.length > most && out.at(-1) !== '…' ? ' …' : ''}</i>;
}
