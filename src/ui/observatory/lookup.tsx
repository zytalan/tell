/**
 * Looking things up: one field, and under it whatever in this world is called so, sounds so, means it or happened then. The
 * register behind it is still being written while one types, so the lists grow; what stands first stays first.
 */
import { signal } from '@preact/signals';
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import type { FoundGroup, FoundModel, Hit, Shelf } from '../../worker/queries/find.ts';
import { askAnew } from '../client.ts';
import { spaced } from '../numbers.ts';
import { address, format, go, hasSheet, toSheet, type Observing } from '../router.ts';
import { year } from './state.ts';

/** Whether the register lies open. */
export const looking = signal(false);

/** What was looked up last: whoever comes back finds it there. */
let before = '';

/** Titles and events need a line of their own, a name shares it with what it was the name of. */
const LONG: ReadonlySet<Shelf> = new Set<Shelf>(['event', 'year', 'texts', 'war', 'script']);

/** One thing that can be chosen. */
interface Choice {
  key: string;
  href?: string;
  act?: () => void;
}

export function LookUp() {
  const [text, setText] = useState(before);
  const [open, setOpen] = useState<Shelf>();
  const [found, setFound] = useState<FoundModel>();
  const [failed, setFailed] = useState('');
  const [picked, setPicked] = useState('');
  const field = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const a = address.value as Observing;
  const when = a.year ?? year.peek();

  // The page from which one came gets the hand back.
  useLayoutEffect(() => {
    const from = document.activeElement as HTMLElement | null;
    field.current!.focus({ preventScroll: true });
    field.current!.select();
    return () => {
      if (from?.isConnected && document.activeElement === document.body) from.focus({ preventScroll: true });
    };
  }, []);

  // Every answer comes with a piece of the register that was not there before, until all of it is.
  useEffect(() => {
    let here = true;
    before = text;
    void (async () => {
      for (let steps = 1; here; steps = 2) {
        const f = await askAnew('find', { text, year: when, steps, ...(open ? { open } : {}) });
        if (!here) return;
        setFound(f);
        if (!f.missing) return;
      }
    })().catch((e: Error) => here && setFailed(e.message.split('\n')[0]!));
    return () => {
      here = false;
    };
  }, [text, open, when]);

  const now = text.trim() === '' ? [] : (found?.groups ?? []);
  const choices = now.flatMap((g) => choicesOf(g, a, setText, setOpen));
  const at = Math.max(0, choices.findIndex((c) => c.key === picked));
  const active = choices[at]?.key;
  useEffect(() => {
    if (picked) list.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest' });
  }, [picked]);

  const close = (): void => {
    looking.value = false;
  };
  const choose = (c: Choice | undefined): void => {
    if (!c) return;
    if (c.act) {
      c.act();
      setPicked('');
      field.current!.focus({ preventScroll: true });
    } else if (c.href) {
      close();
      location.hash = c.href;
    }
  };
  const keys = (e: KeyboardEvent): void => {
    if (e.key === 'Escape') close();
    else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      const way = e.key === 'ArrowDown' ? 1 : -1;
      if (choices.length > 0) setPicked(choices[(at + (picked || way < 0 ? way : at === 0 && choices.length > 1 ? 1 : 0) + choices.length) % choices.length]!.key);
    } else if (e.key === 'Enter' && document.activeElement === field.current) choose(choices[at]);
    else return;
    e.preventDefault();
    e.stopPropagation();
  };

  return (
    <div class="lookup" role="dialog" aria-label="Look up" onKeyDown={keys}>
      <div class="asking">
        <input
          ref={field}
          type="text"
          role="combobox"
          aria-label="Look up a name, a word, a meaning, a year or a title"
          aria-expanded={choices.length > 0}
          aria-controls="found"
          aria-activedescendant={active && `found ${active}`.replace(/ /g, '-')}
          aria-autocomplete="list"
          autocomplete="off"
          autocapitalize="off"
          spellcheck={false}
          value={text}
          onInput={(e) => {
            setText(e.currentTarget.value);
            setPicked('');
            setOpen(undefined);
          }}
        />
        <button type="button" onClick={close}>
          Close
        </button>
      </div>
      <div class="found" id="found" ref={list} role="listbox" aria-label="What was found">
        {now.map((g) => (
          <Group key={g.shelf + (g.concept ?? '')} of={g} a={a} active={active} choose={choose} choices={choices} />
        ))}
        {text.trim() === '' && <p class="quiet">A name, a word or what it means, a year, the title of a text. Accents do not matter.</p>}
        {text.trim() !== '' && found && now.length === 0 && found.text === text && <p class="quiet">{found.missing ? 'Nothing so far.' : 'Nothing in this world is called so, sounds so or means that.'}</p>}
      </div>
      <p class="reading lettering" role="status">
        {failed ? `The register cannot be read. ${failed}` : !found ? 'Opening the register' : found.missing ? `Still reading ${found.missing}` : ''}
      </p>
    </div>
  );
}

const keyOf = (g: FoundGroup, h: Hit): string => `${g.shelf} ${g.concept ?? ''}${h.ref.to} ${h.ref.id >= 0 ? h.ref.id : h.ref.text}`;

function choicesOf(g: FoundGroup, a: Observing, setText: (s: string) => void, setOpen: (s: Shelf) => void): Choice[] {
  const out: Choice[] = g.hits.flatMap((h): Choice[] => {
    const key = keyOf(g, h);
    if (g.shelf === 'meanings') return [{ key, act: () => setText(h.ref.text) }];
    return hasSheet(h.ref.to) ? [{ key, href: format(toSheet(a, h.ref.to, h.ref.id, h.year ?? a.year)) }] : [];
  });
  if (g.all > g.hits.length && g.hits.length < 200 && g.shelf !== 'meanings') out.push({ key: `${g.shelf} ${g.concept ?? ''}more`, act: () => setOpen(g.shelf) });
  if (g.concept !== undefined) out.push({ key: `river ${g.concept}`, href: format({ page: 'observe', seed: a.seed, on: 'river', say: g.concept, ...(a.year !== undefined ? { year: a.year } : {}) }) });
  return out;
}

function Group({ of: g, a, active, choices, choose }: { of: FoundGroup; a: Observing; active: string | undefined; choices: readonly Choice[]; choose: (c: Choice | undefined) => void }) {
  const option = (key: string, name: string, content: preact.ComponentChildren) => {
    const c = choices.find((x) => x.key === key);
    const on = { id: `found ${key}`.replace(/ /g, '-'), role: 'option', 'aria-selected': key === active, class: `${name}${key === active ? ' active' : ''}` } as const;
    if (!c) return <span class={name}>{content}</span>;
    return (
      <a
        {...on}
        href={c.href ?? '#'}
        tabIndex={-1}
        onClick={(e) => {
          if (e.ctrlKey || e.metaKey || e.shiftKey || e.button !== 0) return;
          e.preventDefault();
          choose(c);
        }}
      >
        {content}
      </a>
    );
  };
  const rest = g.all - g.hits.length;
  return (
    <section class={LONG.has(g.shelf) ? 'long' : g.shelf === 'meanings' ? 'flow' : ''} role="group" aria-label={g.head}>
      <h2 aria-hidden="true">{g.head}</h2>
      <div class="hits">
        {g.hits.map((h) =>
          option(
            keyOf(g, h),
            'hit',
            <>
              <span class={h.ref.to === 'word' && g.shelf !== 'meanings' ? 'name word' : 'name'}>{upperIn(g.shelf, h.ref.text)}</span>
              {h.line && <span class="line">{h.line}</span>}
            </>,
          ),
        )}
        {choices.some((c) => c.key === `${g.shelf} ${g.concept ?? ''}more`) && option(`${g.shelf} ${g.concept ?? ''}more`, 'hit on', <span class="line">and {spaced(rest)} more</span>)}
        {g.concept !== undefined && option(`river ${g.concept}`, 'hit on', <span class="line">{`Follow it down the river of languages`}</span>)}
      </div>
    </section>
  );
}

/** At the beginning of a line "the writing of ..." begins like a title. */
const upperIn = (shelf: Shelf, s: string): string => (shelf === 'script' ? s.charAt(0).toUpperCase() + s.slice(1) : s);
