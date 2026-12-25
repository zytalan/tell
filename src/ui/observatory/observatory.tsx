/**
 * The Observatory: the globe, the years under it, and one sheet of paper at a time about whatever was asked for. The same
 * globe is there while the world is being made.
 */
import { useEffect, useRef, useState } from 'preact/hooks';
import { GlobeView, type Spot } from '../../view/globe/view.ts';
import type { SheetModel } from '../../worker/queries/rich.ts';
import { ask, knows, opening, openWorld, ready } from '../client.ts';
import { address, amend, format, go, LAYERS, type Layer } from '../router.ts';
import { accentOf } from '../accent.ts';
import { spaced, yearText } from '../numbers.ts';
import { night, rememberSeed } from '../settings.ts';
import { PaperSwitch } from '../title.tsx';
import { Key } from './key.tsx';
import { Prologue } from './prologue.tsx';
import { SheetView } from './sheet.tsx';
import { useTints } from './swatches.ts';
import { clock, film, followAddress, heading, layer, sheet, spokenAt, year } from './state.ts';
import { Time } from './time.tsx';

const LAYER_NAMES: Record<Layer, string> = {
  languages: 'Languages', families: 'Families of languages', states: 'States', writing: 'Writing', faiths: 'Gods', population: 'People', trade: 'Trade', nothing: 'The bare land',
};

export function Observatory({ seed }: { seed: string }) {
  const host = useRef<HTMLDivElement>(null);
  const globe = useRef<GlobeView | undefined>(undefined);
  const [shown, setShown] = useState(false);
  const [close, setClose] = useState(false);
  const [blind, setBlind] = useState('');
  const [under, setUnder] = useState<Spot | undefined>();

  // The world and its globe.
  useEffect(() => {
    film.value = undefined;
    openWorld(seed);
    rememberSeed(seed);
    const view = new GlobeView(host.current!);
    globe.current = view;
    if (import.meta.env.DEV) Object.assign(window, { globe: view });
    let here = true;
    view.onshown = () => here && setShown(true);
    view.onclose = (x) => here && setClose(x);
    view.covers = () => [...document.querySelectorAll('.corner, .key, .hands')].map((e) => e.getBoundingClientRect());
    view.onpick = (spot) => pick(spot);
    view.onhover = (spot) => here && setUnder(spot);
    void ask('ground', {}).then((g) => {
      if (!here) return;
      try {
        view.setGround(g);
      } catch (e) {
        setBlind(e instanceof Error ? e.message : String(e));
      }
    });
    void ask('film', {}).then((f) => {
      if (!here) return;
      view.setFilm(f);
      useTints(view.colours!);
      const begin = f.firstWriting && view.placeOf(f.towns[f.firstWriting.town]!.cell);
      if (begin) view.look(begin, undefined, false);
      film.value = f;
    });
    const stop = [followAddress(), clock()];
    return () => {
      here = false;
      stop.forEach((s) => s());
      view.dispose();
      globe.current = undefined;
    };
  }, [seed]);

  const a = address.value;
  const f = film.value;
  const y = year.value;
  const show = layer.value;
  const open = sheet.value;
  const done = ready();
  const century = Math.floor(y / 100) * 100;
  const dark = night();

  useEffect(() => globe.current?.setYear(y), [y, f]);
  useEffect(() => globe.current?.setLayer(show), [show]);
  useEffect(() => {
    const accent = accentOf(f?.pigment);
    document.documentElement.style.setProperty('--accent', dark ? accent.night : accent.day);
    globe.current?.setNight(dark, accent.rgb);
  }, [dark, f]);
  useEffect(() => {
    if (!open) {
      globe.current?.setSpots([]);
      globe.current?.setJourneys([]);
    }
    globe.current?.setChosen(open && (open.kind === 'people' || open.kind === 'town' || open.kind === 'state' || open.kind === 'landmark') ? { kind: open.kind, id: open.id } : undefined);
  }, [open?.kind, open?.id, f]);

  // Names come from the worker, by the century.
  useEffect(() => {
    if (!f || !knows('tongues')) return undefined;
    let here = true;
    void ask('names', { year: century }).then((n) => here && globe.current?.setNames(n));
    return () => {
      here = false;
    };
  }, [century, f, done]);
  useEffect(() => {
    if (!f || show !== 'trade') return undefined;
    let here = true;
    void ask('routes', { year: Math.floor(y / 25) * 25 }).then((r) => here && globe.current?.setRoutes(r));
    return () => {
      here = false;
    };
  }, [Math.floor(y / 25), show, f]);

  // The sheet and the ruler cover a part of the map: the globe moves to the middle of what is left.
  useEffect(() => {
    const measure = (): void => {
      const small = window.innerWidth <= 760;
      const wide = window.innerWidth <= 1100 ? 440 : 520;
      globe.current?.setInset(
        small
          ? { left: 0, right: 0, top: open && done ? 62 : 112, bottom: open && done ? window.innerHeight * 0.46 - 10 : 34 }
          // With a sheet beside it the globe would run under the list of layers and the links.
          : open && done
            ? { left: 150, right: wide + 12, top: 58, bottom: 12 }
            : { left: 60, right: 60, top: 14, bottom: 10 },
        true,
      );
    };
    measure();
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, [open !== undefined, done]);

  useEffect(() => {
    document.title = `${heading.value || (f && done ? `${seed}, ${yearText(y)}` : seed)} · Tell`;
  }, [seed, y, done, heading.value]);

  function pick(spot: Spot | undefined): void {
    const now = address.peek();
    if (now.page !== 'observe' || !ready()) return;
    const to = (kind: 'town' | 'people' | 'state' | 'landmark', id: number): void => go({ ...now, year: year.peek(), sheet: { kind, id } });
    if (!spot) return;
    const { hit } = spot;
    if (hit && (hit.kind === 'town' || hit.kind === 'people' || hit.kind === 'state' || hit.kind === 'landmark')) to(hit.kind, hit.id);
    else if (layer.peek() === 'states' && spot.state >= 0) to('state', spot.state);
    else if (spot.people >= 0) to('people', spot.people);
  }

  /** The globe turns to what a sheet is about, unless it is in sight already. */
  function turn({ place, outline }: SheetModel): void {
    globe.current?.setSpots(place?.marks ?? []);
    globe.current?.setJourneys(place?.ways ?? []);
    if (outline !== undefined) globe.current?.setChosen({ kind: 'people', id: outline });
    if (place && !globe.current?.sees(place.at)) globe.current?.look(place.at);
  }

  const broken = opening.value?.broken;
  return (
    <main class={`observatory${open && done ? ' with-sheet' : ''}${close ? ' close' : ''}`}>
      <div ref={host} class={`globe${shown ? ' shown' : ''}`} tabIndex={0} role="application" aria-label="The globe. Arrow keys turn it, plus and minus bring it closer." />
      {blind && <p style={{ position: 'absolute', left: '34px', top: '45%' }}>{blind} The sheets can be read all the same.</p>}
      {broken ? (
        <div class="prologue">
          <p>This world could not be made.</p>
          <p class="quiet">{broken.split('\n')[0]}</p>
          <p>
            <a href="#/">Back to the beginning</a>
          </p>
        </div>
      ) : !done || !f ? (
        <Prologue />
      ) : (
        <>
          <header class="corner">
            <h1>Year {yearText(y)}</h1>
            <p class="count">Languages spoken: {spokenAt(f, y)}</p>
            <div class="layers" role="radiogroup" aria-label="What the map shows">
              {LAYERS.map((l) => (
                <button key={l} type="button" role="radio" aria-checked={l === show} onClick={() => amend({ show: l })}>
                  {LAYER_NAMES[l]}
                </button>
              ))}
            </div>
          </header>
          <Key film={f} year={y} layer={show} />
          <nav class="hands">
            {a.page === 'observe' && open?.kind !== 'world' && <a href={format({ ...a, sheet: { kind: 'world', id: 0 } })}>About this world</a>}
            <button type="button" onClick={() => globe.current?.whole()}>
              Whole globe
            </button>
            <PaperSwitch />
            <a href="#/">Leave</a>
          </nav>
          <Under spot={under} hint={!open} />
          <Time film={f} />
          {open && a.page === 'observe' && <SheetView key="sheet" kind={open.kind} id={open.id} onplace={turn} />}
        </>
      )}
      <p class="unseen" role="status">
        {f && done ? `Languages spoken in ${y}: ${spaced(spokenAt(f, y))}` : ''}
      </p>
    </main>
  );
}

/** What is under the pointer, in the lettering of the map. */
function Under({ spot, hint }: { spot: Spot | undefined; hint: boolean }) {
  const [text, setText] = useState('');
  const people = spot?.people ?? -1;
  const state = spot?.state ?? -1;
  const century = Math.floor(year.value / 100) * 100;
  useEffect(() => {
    if (people < 0 && state < 0) {
      setText('');
      return undefined;
    }
    let here = true;
    void ask('names', { year: century }).then((n) => {
      if (!here) return;
      const p = n.peoples.find(([id]) => id === people)?.[1];
      const s = n.states.find(([id]) => id === state)?.[1];
      setText([p, s && `state of ${s}`].filter(Boolean).join(', '));
    });
    return () => {
      here = false;
    };
  }, [people, state, century]);
  // Whoever has not touched the globe yet is told once what it answers to.
  const [touched, setTouched] = useState(false);
  useEffect(() => {
    if (spot || !hint) setTouched(true);
  }, [spot, hint]);
  const words = text || (touched ? '' : 'Turn the globe, or click a people, a town or a river to read about it');
  return (
    <p class={`under lettering${words ? '' : ' none'}`} aria-hidden="true">
      {words}
    </p>
  );
}
