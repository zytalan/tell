/** Names in sentences: every one is a link to the sheet about the thing. */
import { signal } from '@preact/signals';
import type { ComponentChildren } from 'preact';
import type { Ref, Rich } from '../../worker/queries/rich.ts';
import { address, format, hasSheet, partOf, toSheet, type SheetKind } from '../router.ts';
import { Hear } from './hear.tsx';

/** The thing whose sheet is open, as "town 170": a sheet does not link to itself. */
export const subject = signal('');

/** The address of a sheet in the world that is open, with the map left as it is, unless the thing belongs to one year. */
export function hrefOf(kind: SheetKind, id: number, year?: number, part?: string): string {
  const a = address.value;
  return a.page === 'observe' ? format({ ...toSheet(a, kind, id, year ?? a.year), ...(part ? { part: partOf(part) } : {}) }) : '#/';
}

export function Thing({ of, children, class: name }: { of: Pick<Ref, 'to' | 'id' | 'means' | 'caps' | 'year'> & { text?: string }; children?: ComponentChildren; class?: string }) {
  const words = children ?? of.text;
  const title = of.means && `“${of.means}”`;
  // Words of the languages stand in italics wherever they turn up; names are only names.
  const own = of.caps ? 'caps' : of.to === 'word' || (of.to === 'sign' && of.text !== undefined) ? 'word' : undefined;
  if (own) name = name ? `${own} ${name}` : own;
  if (!hasSheet(of.to) || subject.value === `${of.to} ${of.id}`) return <span title={title} class={name}>{words}</span>;
  return (
    <a href={hrefOf(of.to, of.id, of.year)} title={title} class={name}>
      {words}
    </a>
  );
}

/** A word that stands by itself: its page is a click away, and so is its sound. */
export function Word({ of, class: name }: { of: Ref; class?: string }) {
  return (
    <span class="heard">
      <Thing of={of} {...(name ? { class: name } : {})} />
      {of.say && <Hear say={[of.say]} what={of.text} />}
    </span>
  );
}

/** A sentence as the worker wrote it. */
export function Words({ text }: { text: Rich }) {
  return (
    <>
      {text.map((b, i) => {
        if (typeof b === 'string') return b;
        if ('ipa' in b) return <span key={i} class="ipa">{b.ipa}</span>;
        if ('cite' in b) return <i key={i} class="word">{b.cite}</i>;
        return b.say ? <Word key={i} of={b} /> : <Thing key={i} of={b} />;
      })}
    </>
  );
}
