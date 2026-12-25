import { signal } from '@preact/signals';
import { useEffect } from 'preact/hooks';
import type { TitlePlate } from '../../tools/commands/plate.ts';
import type { Saved } from '../game/types.ts';
import { Games, PLACES, type Game } from '../worker/play/games.ts';
import { Plate } from './parts/plate.tsx';
import { format, go } from './router.ts';
import { night, paper, rememberSeed, seeds } from './settings.ts';

/** The object on the first page: a real document of a real world, prepared by `npm run cli -- plate`. */
const plate = signal<TitlePlate | undefined>(undefined);
const typed = signal(seeds.peek()[0] ?? 'a');

/** Games begun in this browser, the one played last first. */
const games = signal<Game[]>([]);
/** Why a file was not taken, or a game that is about to be thrown away. */
const trouble = signal('');
const leaving = signal('');
const kept = new Games();
const look = async (): Promise<void> => {
  games.value = await kept.list();
};

const seedOf = (text: string): string => text.trim().slice(0, 60) || 'a';

function observe(seed: string): void {
  rememberSeed(seed);
  go({ page: 'observe', seed });
}

/** Go on with a game, or begin one: a number that has no game yet is a new one. */
async function dig(seed: string, no?: number): Promise<void> {
  rememberSeed(seed);
  const game = no ?? (await kept.room(seed));
  go({ page: 'dig', seed, place: 'country', game });
}

/** A game from a file takes a free place among those of its world. */
async function takeFile(file: File | undefined): Promise<void> {
  trouble.value = '';
  if (!file) return;
  try {
    const saved = JSON.parse(await file.text()) as Partial<Saved>;
    if (typeof saved.seed !== 'string' || !Array.isArray(saved.actions) || typeof saved.version !== 'number') throw new Error('no game');
    const no = await kept.room(saved.seed);
    const now = Date.now();
    await kept.put({ seed: saved.seed, no, begun: now, used: now, stands: 'From a file', build: '' }, saved as Saved);
    await dig(saved.seed, no);
  } catch {
    trouble.value = 'There is no expedition in that file.';
  }
}

export function Title() {
  useEffect(() => {
    document.title = 'Tell';
    void look();
    void import('./title-plate.json').then((m) => (plate.value = m.default as unknown as TitlePlate));
  }, []);
  const p = plate.value;
  const seed = seedOf(typed.value);
  const others = seeds.value.filter((s) => s !== seed);
  const begun = games.value.slice(0, 4);
  const here = games.value.filter((g) => g.seed === seed);
  const full = here.length >= PLACES;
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
        <div>
          <h1>Tell</h1>
        </div>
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
            <div class="way">
              <button type="button" disabled={full} onClick={() => void dig(seed)}>
                Begin an expedition
              </button>
              <span>{full ? `Three expeditions are under way in the world of ${seed}. One of them has to end first.` : 'Ten years, three teams and a notebook. What happened is for you to find out.'}</span>
              {begun.length > 0 && (
                <ul class="begun">
                  {begun.map((g) => {
                    const key = `${g.seed}/${g.no}`;
                    return (
                      <li key={key}>
                        <button type="button" onClick={() => void dig(g.seed, g.no)}>
                          Go on
                        </button>
                        <span>
                          {g.stands}, in the world of {g.seed}
                        </span>
                        <button
                          type="button"
                          class="drop"
                          onBlur={() => (leaving.value = '')}
                          onClick={() => {
                            if (leaving.value !== key) leaving.value = key;
                            else void kept.drop(g.seed, g.no).then(look);
                          }}
                        >
                          {leaving.value === key ? 'Yes, for good' : 'Throw away'}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
            <div class="way">
              <button type="submit">Open the Observatory</button>
              <span>Everything that happened, for those who do not mind knowing.</span>
            </div>
          </div>
          <div class="seed">
            <label for="seed">The world grown from the word</label>
            <input id="seed" value={typed.value} maxLength={60} autocomplete="off" autocapitalize="off" spellcheck={false} onInput={(e) => (typed.value = e.currentTarget.value)} />
          </div>
          {others.length > 0 && (
            <p class="quiet" style={{ marginTop: '10px', fontSize: '15px' }}>
              Opened before:{' '}
              {others.map((s, i) => (
                <span key={s}>
                  {i > 0 && ', '}
                  <a href={format({ page: 'observe', seed: s })} onClick={() => rememberSeed(s)}>
                    {s}
                  </a>
                </span>
              ))}
            </p>
          )}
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

export function PaperSwitch() {
  const dark = night();
  return (
    <button type="button" class="quiet" style={{ fontSize: '15px', width: 'fit-content' }} onClick={() => (paper.value = dark ? 'day' : 'night')}>
      {dark ? 'Day paper' : 'Night paper'}
    </button>
  );
}
