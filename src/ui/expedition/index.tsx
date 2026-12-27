/**
 * The expedition: one line above, and below it the sheet that is being worked on. This file only decides which; every place has
 * a folder of its own.
 */
import type { ComponentType } from 'preact';
import { useEffect, useState } from 'preact/hooks';
// First what is true everywhere, then what is true on every page here, then the pages, each with a sheet of its own: of two
// rules that weigh the same the later one holds, and the build lays the sheets one behind the other in this order.
import '../style.css';
import '../tongues.css';
import '../signs.css';
import '../documents.css';
import './expedition.css';
import type { View } from '../../game/types.ts';
import { accentOf } from '../accent.ts';
import { address, go, point, type Digging, type DigPlace } from '../router.ts';
import { night, rememberSeed } from '../settings.ts';
import { Country } from './country/index.tsx';
import { Desk } from './desk/index.tsx';
import { End } from './end/index.tsx';
import { Between, Frame, homeOf, page, placesNow, visit, whenIs } from './frame.tsx';
import { House } from './house/index.tsx';
import { Label } from './label.tsx';
import { Letters } from './letters/index.tsx';
import { Morning } from './morning.tsx';
import { MoundPage } from './mound/index.tsx';
import { Opening } from './opening.tsx';
import { Lamp } from './photograph.tsx';
import { Questions } from './questions.tsx';
import { beginning, game, lost, openGame, openPrepared, view } from './play.ts';
import { count, upper } from './words.tsx';

export interface PlaceProps {
  v: View;
  at: Digging;
}

const PLACES: Record<DigPlace, ComponentType<PlaceProps>> = { country: Country, mound: MoundPage, desk: Desk, house: House, letters: Letters, questions: Questions, end: End };

/** Whether nothing has been done yet: then the day begins with the letter and not with the map. */
const untouched = (v: View): boolean => v.year === 1 && v.season === 'summer' && v.week === 0 && v.teams.every((t) => t.state === 'waiting');

export function Expedition({ at }: { at: Digging }) {
  const { seed } = at;
  const v = view.value;
  const b = beginning.value;
  const [read, setRead] = useState(false);

  useEffect(() => {
    if (at.from) void openPrepared(seed, at.from);
    else openGame(seed, at.game);
    rememberSeed(seed);
  }, [seed, at.game, at.from]);
  // Once a prepared game lies on the table the address names its place: a reload goes on with it.
  useEffect(() => {
    if (at.from && b?.laid && game.value) {
      const { from: _, ...rest } = at;
      point({ ...rest, from: undefined, game: game.value.no });
    }
  }, [at.from, b?.laid]);

  const pigment = b?.count?.pigment;
  const dark = night();
  useEffect(() => {
    const a = accentOf(pigment);
    document.documentElement.style.setProperty('--accent', dark ? a.night : a.day);
  }, [pigment, dark]);

  const place = at.place;
  const now = v && place !== 'mound' && !placesNow(v).includes(place) ? homeOf(v.season) : place;
  // What lies under the page between two seasons has not been seen yet. It is asked when the effect runs: the page may have been
  // laid on top since this was drawn.
  const covered = page.value !== undefined;
  useEffect(() => {
    if (page.peek() === undefined) visit(now);
  }, [now, v?.letters.length, covered]);
  // An address of a place that is not there (any more) leads to where the season is.
  useEffect(() => {
    if (v && now !== place) go({ page: 'dig', seed, place: now, ...(at.game === undefined ? {} : { game: at.game }) });
  }, [v, now, place]);
  useEffect(() => {
    document.title = v ? `${whenIs(v)} · Tell` : 'Tell';
  }, [v, game.value]);
  // What had the focus may be gone with the page it stood on: then the new page has it, and the next key goes on from its beginning.
  useEffect(() => {
    if (document.activeElement && document.activeElement !== document.body) return;
    const main = document.querySelector<HTMLElement>('.dig .between') ?? document.querySelector<HTMLElement>('.dig > main');
    if (!main) return;
    if (!main.hasAttribute('tabindex')) main.tabIndex = -1;
    main.focus({ preventScroll: true });
  }, [now, at.mound, v?.season, covered, read]);

  if (!v || !b?.laid) return <Opening seed={seed} />;
  if (untouched(v) && !read && place === 'country') return <Morning v={v} on={() => setRead(true)} />;
  const Place = PLACES[now];
  return (
    <div class="dig">
      <Frame v={v} />
      {lost.value > 0 && <p class="lost quiet">This game was begun in an earlier edition of the world. {upper(count(lost.value, 'step'))} could not be repeated.</p>}
      <Place v={v} at={at} />
      <Lamp v={v} />
      <Label />
      {page.value && <Between />}
    </div>
  );
}
