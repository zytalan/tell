/** Names in sentences: every one is a link to the sheet about the thing. */
import { signal } from '@preact/signals';
import type { ComponentChildren } from 'preact';
import type { Ref, Rich } from '../../worker/queries/rich.ts';
import { address, format, hasSheet, type SheetKind } from '../router.ts';

/** The thing whose sheet is open, as "town 170": a sheet does not link to itself. */
export const subject = signal('');

/** The address of a sheet in the world that is open, with the map left as it is. */
export function hrefOf(kind: SheetKind, id: number): string {
  const a = address.value;
  return a.page === 'observe' ? format({ ...a, sheet: { kind, id } }) : '#/';
}

export function Thing({ of, children, class: name }: { of: Pick<Ref, 'to' | 'id' | 'means'> & { text?: string }; children?: ComponentChildren; class?: string }) {
  const words = children ?? of.text;
  const title = of.means && `“${of.means}”`;
  if (!hasSheet(of.to) || subject.value === `${of.to} ${of.id}`) return <span title={title} class={name}>{words}</span>;
  return (
    <a href={hrefOf(of.to, of.id)} title={title} class={name}>
      {words}
    </a>
  );
}

/** A sentence as the worker wrote it. */
export function Words({ text }: { text: Rich }) {
  return (
    <>
      {text.map((b, i) => (typeof b === 'string' ? b : 'ipa' in b ? <span key={i} class="ipa">{b.ipa}</span> : <Thing key={i} of={b} />))}
    </>
  );
}
