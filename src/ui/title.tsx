/**
 * The first page: an object under a lamp, and what one can do. A game that was begun comes first; then the two ways into a
 * world; then the worlds themselves, those that are offered, those opened before, and one's own.
 */
import { signal } from '@preact/signals';
import type { ComponentChildren } from 'preact';
import { useEffect } from 'preact/hooks';
import type { TitlePlate } from '../../tools/commands/plate.ts';
import type { Saved } from '../game/types.ts';
import { Games, PLACES, type Game } from '../worker/play/games.ts';
import { game, openGame } from './expedition/play.ts';
import { nowhere } from './frame.ts';
import { Plate } from './parts/plate.tsx';
import { isReady } from './ready.ts';
import { go } from './router.ts';
import { night, paper, rememberSeed, seeds } from './settings.ts';
import { OFFERED } from '../game/offered.ts';

/** The object on the first page: a real document of a real world, prepared by `npm run cli -- plate`. */
const plate = signal<TitlePlate | undefined>(undefined);

/** The world that is marked in the list, and the word somebody wrote below it; once there is one, it counts. */
const marked = signal(seeds.peek()[0] ?? OFFERED[0]!.seed);
const own = signal('');
const byOwn = signal(false);
/** Whether all worlds that are offered are shown. */
const all = signal(false);

/** Games begun in this browser, the one played last first. */
const games = signal<Game[]>([]);
/** Games thrown away on this page: the expedition may still hold the last of them. */
const gone = new Set<string>();
/** Why a file was not taken, or a game that is about to be thrown away. */
const trouble = signal('');
const leaving = signal('');
const kept = new Games();
const look = async (): Promise<void> => {
  games.value = await kept.list();
};

const keyOf = (g: Game): string => `${g.seed}/${g.no}/${g.begun}`;

/** Offered worlds that are shown at first, and worlds opened before beside them. */
const SHOWN = 4;
const BEFORE = 3;

function observe(seed: string): void {
  rememberSeed(seed);
  go({ page: 'observe', seed });
}

function goOn(g: Game): void {
  rememberSeed(g.seed);
  go({ page: 'dig', seed: g.seed, place: 'country', game: g.no });
}

/** The engine finds a free place for a new game, whether it comes from a file or from nothing. */
function begin(seed: string, from?: Saved): void {
  rememberSeed(seed);
  openGame(seed, undefined, from ? { from } : { begin: true });
  go({ page: 'dig', seed, place: 'country' });
}

const full = (seed: string): string => `Three expeditions are under way in the world ${seed}. One of them has to end first.`;

async function takeFile(file: File | undefined): Promise<void> {
  trouble.value = '';
  if (!file) return;
  let saved: Partial<Saved> | undefined;
  try {
    saved = JSON.parse(await file.text()) as Partial<Saved>;
  } catch {
    // Said below, like everything else that is no expedition.
  }
  if (typeof saved?.seed !== 'string' || !Array.isArray(saved.actions) || typeof saved.version !== 'number') trouble.value = 'There is no expedition in that file.';
  else if (underWay().filter((g) => g.seed === saved.seed).length >= PLACES) trouble.value = full(saved.seed);
  else begin(saved.seed, saved as Saved);
}

/** Games that can be gone on with. Where the browser keeps nothing there is still the one that lies on the table. */
function underWay(): Game[] {
  const now = game.value;
  const list = games.value;
  return now && !gone.has(keyOf(now)) && !list.some((g) => g.seed === now.seed && g.no === now.no) ? [now, ...list] : list;
}

export function Title() {
  useEffect(() => {
    document.title = 'Tell';
    void look();
    void import('./title-plate.json').then((m) => (plate.value = m.default as unknown as TitlePlate));
  }, []);
  const p = plate.value;
  const word = own.value.trim();
  const mine = byOwn.value && word !== '';
  const seed = mine ? word : marked.value;
  const [last, ...others] = underWay();
  const noRoom = underWay().filter((g) => g.seed === seed).length >= PLACES;
  return (
    <main class="title">
      <Plate spec={p?.spec} fine={1700} light={[326, 24]} label="An inscribed object under a lamp. The arrow keys move the lamp.">
        {p && (
          <>
            <p>
              {p.what}. {p.where}.
            </p>
            <p>“{p.english.join(' ')}”</p>
          </>
        )}
      </Plate>
      <div class="page">
        <h1>Tell</h1>
        <div class="senses">
          <p>
            <i>n.</i> a mound made of everything a town left behind.
          </p>
          <p>
            <i>v.</i> to recount. <i>To be able to tell:</i> to know the difference.
          </p>
        </div>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            observe(seed);
          }}
        >
          <div class="ways">
            {last && (
              <Way name="Go on with the expedition" act={() => goOn(last)} whole>
                <Under of={last} />
                {others.slice(0, 3).map((g) => (
                  <Under key={keyOf(g)} of={g} act={() => goOn(g)} />
                ))}
              </Way>
            )}
            <Way name="Begin an expedition" act={() => begin(seed)} off={noRoom}>
              <p>{noRoom ? full(seed) : 'The game: ten years, three teams and a notebook. What happened is for you to find out.'}</p>
            </Way>
            <Way name="Open the Observatory">
              <p>The whole history laid open, to wander about in. It gives away the answers to a game in the same world.</p>
            </Way>
          </div>
          <Worlds seed={mine ? undefined : seed} />
        </form>
        <div class="last">
          <PaperSwitch />
          <label class="quiet file">
            Take an expedition from a file
            <input type="file" accept=".json,application/json" onChange={(e) => void takeFile(e.currentTarget.files?.[0])} />
          </label>
          {trouble.value && <span role="alert">{trouble.value}</span>}
        </div>
      </div>
    </main>
  );
}

/** Something one can do, and below it what that is. Without an `act` it is what the key for a new line does in the field below. */
const Way = ({ name, act, off, whole, children }: { name: string; act?: () => void; off?: boolean; whole?: boolean; children: ComponentChildren }) => (
  <div class={`way${whole ? ' whole' : ''}`}>
    <button type={act ? 'button' : 'submit'} disabled={off} onClick={act}>
      {name}
    </button>
    {children}
  </div>
);

/** A game that was begun: where it stands. Further ones have to be named to be gone on with. */
function Under({ of: g, act }: { of: Game; act?: () => void }) {
  const key = keyOf(g);
  const where = `${g.stands}, in the world ${g.seed}`;
  // What the browser does not keep ends with the page, and need not be thrown away.
  const held = !games.value.includes(g);
  return (
    <p class="begun">
      {act ? (
        <button type="button" onClick={act}>
          {where}
        </button>
      ) : (
        <span>{where}</span>
      )}
      {!held && (
        <button
          type="button"
          class="drop"
          aria-label={`Throw away: ${where}`}
          onBlur={() => (leaving.value = '')}
          onClick={() => {
            if (leaving.value !== key) leaving.value = key;
            else {
              gone.add(key);
              void kept.drop(g.seed, g.no).then(look);
            }
          }}
        >
          {leaving.value === key ? 'Yes, for good' : 'Throw away'}
        </button>
      )}
    </p>
  );
}

/** How long one waits for a world, which depends on whether it came with the page, and whether the browser keeps what it has made. */
function wait(): string {
  const ready = OFFERED.filter((w) => isReady(w.seed)).map((w) => w.seed);
  const long = `takes a minute or two to grow${nowhere ? '' : ' the first time'}.`;
  if (ready.length === 0) return `It ${long}`;
  if (ready.length === OFFERED.length) return `Those offered here have grown already. One from a word of your own ${long}`;
  const names = ready.length === 1 ? ready[0]! : `${ready.slice(0, -1).join(', ')} and ${ready.at(-1)!}`;
  return `${ready.length === 1 ? `The world ${names} has` : `The worlds ${names} have`} grown already. Any other ${long}`;
}

/** One of them is marked, as with a pencil: that is the one the two ways above lead into. */
function Worlds({ seed }: { seed: string | undefined }) {
  const offered = OFFERED.filter((w, i) => all.value || OFFERED.length <= SHOWN + 1 || i < SHOWN || w.seed === seed);
  const before = seeds.value.filter((s) => !OFFERED.some((w) => w.seed === s)).slice(0, BEFORE);
  const row = (name: string, says: string) => (
    <label key={name} class="world">
      <input
        type="radio"
        name="world"
        class="unseen"
        checked={name === seed}
        onChange={() => {
          marked.value = name;
          byOwn.value = false;
        }}
      />
      <b>{name}</b>
      <span>{says}</span>
    </label>
  );
  return (
    <fieldset class="worlds">
      <legend>A world grows from a word, and the same word always gives the same world. {wait()}</legend>
      {offered.map((w) => row(w.seed, w.says))}
      {offered.length < OFFERED.length && (
        <button type="button" class="more" onClick={() => (all.value = true)}>
          {OFFERED.length - offered.length} more
        </button>
      )}
      {before.map((s) => row(s, 'Opened before.'))}
      <p class={`world own${seed === undefined ? ' chosen' : ''}`}>
        <input
          type="text"
          aria-label="A word of your own, from which a world grows"
          placeholder="a word of your own"
          value={own.value}
          maxLength={60}
          autocomplete="off"
          autocapitalize="off"
          spellcheck={false}
          onFocus={() => (byOwn.value = true)}
          onInput={(e) => {
            own.value = e.currentTarget.value;
            byOwn.value = true;
          }}
        />
      </p>
    </fieldset>
  );
}

export function PaperSwitch() {
  const dark = night();
  return (
    <button type="button" class="quiet" style={{ fontSize: '15px', width: 'fit-content' }} onClick={() => (paper.value = dark ? 'day' : 'night')}>
      {dark ? 'Day paper' : 'Night paper'}
    </button>
  );
}
