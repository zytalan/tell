import { signal } from '@preact/signals';
import { useEffect } from 'preact/hooks';
import type { TitlePlate } from '../../tools/commands/plate.ts';
import { Plate } from './parts/plate.tsx';
import { format, go } from './router.ts';
import { night, paper, rememberSeed, seeds } from './settings.ts';

/** The object on the first page: a real document of a real world, prepared by `npm run cli -- plate`. */
const plate = signal<TitlePlate | undefined>(undefined);
const typed = signal(seeds.peek()[0] ?? 'a');

const seedOf = (text: string): string => text.trim().slice(0, 60) || 'a';

function observe(seed: string): void {
  rememberSeed(seed);
  go({ page: 'observe', seed });
}

export function Title() {
  useEffect(() => {
    document.title = 'Tell';
    void import('./title-plate.json').then((m) => (plate.value = m.default as unknown as TitlePlate));
  }, []);
  const p = plate.value;
  const seed = seedOf(typed.value);
  const others = seeds.value.filter((s) => s !== seed);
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
              <button type="button" disabled>
                Begin an expedition
              </button>
              <span>Ten years, a trowel and a notebook. Not open yet.</span>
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
        <PaperSwitch />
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
