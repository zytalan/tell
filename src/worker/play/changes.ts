/**
 * A view of a late summer is half a megabyte, and a week changes a few hundredths of it. So the engine sends what is new, and the
 * page puts it into the view it has. What has not changed keeps its identity there, and so need not be drawn again.
 */
import type { View } from '../../game/types.ts';

/** Lists of things that keep their place in the list: only those that are new or different travel. */
const LISTS = ['mounds', 'layers', 'contexts', 'wares', 'pieces', 'sources', 'questions', 'letters', 'published'] as const satisfies readonly (keyof View)[];
type ListName = (typeof LISTS)[number];

export interface Changes {
  whole: Partial<View>;
  lists: Partial<Record<ListName, { length: number; items: [at: number, item: unknown][] }>>;
}

const isList = (key: string): key is ListName => (LISTS as readonly string[]).includes(key);

/** Remembers what the page has. */
export class Sent {
  private readonly last = new Map<string, string>();
  private readonly lengths = new Map<string, number>();

  /** What the page lacks to have this view. */
  changes(view: View): Changes {
    const out: Changes = { whole: {}, lists: {} };
    for (const key of Object.keys(view) as (keyof View)[]) {
      const value = view[key];
      if (!isList(key)) {
        if (this.news(key, value)) Object.assign(out.whole, { [key]: value });
        continue;
      }
      const list = value as readonly unknown[];
      const items = list.flatMap((item, at): [number, unknown][] => (this.news(`${key} ${at}`, item) ? [[at, item]] : []));
      const had = this.lengths.get(key) ?? -1;
      const length = had !== list.length;
      this.lengths.set(key, list.length);
      // What has fallen off the end is forgotten, or it would not be sent when the list grows again.
      for (let at = list.length; at < had; at++) this.last.delete(`${key} ${at}`);
      if (items.length > 0 || length) out.lists[key] = { length: list.length, items };
    }
    return out;
  }

  private news(key: string, value: unknown): boolean {
    const now = JSON.stringify(value) ?? '';
    if (this.last.get(key) === now) return false;
    this.last.set(key, now);
    return true;
  }
}

export function apply(view: View | undefined, { whole, lists }: Changes): View {
  const out = { ...view, ...whole } as View;
  for (const [key, change] of Object.entries(lists) as [ListName, NonNullable<Changes['lists'][ListName]>][]) {
    const list = ((view?.[key] ?? []) as unknown[]).slice(0, change.length);
    for (const [at, item] of change.items) list[at] = item;
    Object.assign(out, { [key]: list });
  }
  return out;
}
