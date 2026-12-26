/**
 * The Observatory: the globe or the river of languages, the years under it, and one sheet of paper at a time about whatever was asked for. The same
 * globe is there while the world is being made.
 */
import { useEffect, useRef, useState } from 'preact/hooks';
import { GlobeView, type Spot } from '../../view/globe/view.ts';
import type { SheetModel } from '../../worker/queries/rich.ts';
import { ask, knows, opening, openWorld, ready } from '../client.ts';
import { address, amend, format, go, LAYERS, toSheet, type Layer } from '../router.ts';
import { accentOf } from '../accent.ts';
import { spaced, yearText } from '../numbers.ts';
import { night, rememberSeed } from '../settings.ts';
import { PaperSwitch } from '../title.tsx';
import { Key } from './key.tsx';
import { looking, LookUp } from './lookup.tsx';
import { Prologue } from './prologue.tsx';
import { Meaning, River } from './river.tsx';
import { SheetView } from './sheet.tsx';
import { useTints } from './swatches.ts';
import { back, clock, film, followAddress, heading, layer, sheet, spokenAt, year } from './state.ts';
import { Time } from './time.tsx';

const LAYER_NAMES: Record<Layer, string> = {
  languages: 'Languages', families: 'Families of languages', states: 'States', writing: 'Writing', faiths: 'Gods', population: 'People', trade: 'Trade', nothing: 'The bare land',
};

export function Observatory({ seed }: { seed: string }) {
  const host = useRef<HTMLDivElement>(null);
  const [globe, setGlobe] = useState<GlobeView | undefined>();
  const [shown, setShown] = useState(false);
  const [close, setClose] = useState(false);
  const [blind, setBlind] = useState('');
  const [under, setUnder] = useState<Spot | undefined>();
  /** What the open sheet is about, for a globe that is drawn later than the sheet. */
  const about = useRef<SheetModel | undefined>(undefined);

  // The world and its years.
  useEffect(() => {
    film.value = undefined;
    openWorld(seed);
    rememberSeed(seed);
    let here = true;
    void ask('film', {}).then((f) => {
      if (here) film.value = f;
    });
    const stop = [followAddress(), clock()];
    return () => {
      here = false;
      stop.forEach((s) => s());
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
  const river = a.page === 'observe' && a.on === 'river';

  // The globe takes a moment to draw: whoever goes straight to the river does not wait for it. Once it is there it stays.
  const wanted = useRef(false);
  wanted.current ||= !river || (!done && (opening.value?.fresh ?? false));
  useEffect(() => {
    if (!wanted.current) return undefined;
    const view = new GlobeView(host.current!);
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
      setGlobe(view);
    });
    return () => {
      here = false;
      setGlobe(undefined);
      setShown(false);
      view.dispose();
    };
  }, [seed, wanted.current]);

  useEffect(() => {
    if (!globe || !f) return;
    globe.setFilm(f);
    useTints(globe.colours!);
    const begin = f.firstWriting && globe.placeOf(f.towns[f.firstWriting.town]!.cell);
    if (begin) globe.look(begin, undefined, false);
  }, [globe, f]);
  useEffect(() => globe?.setYear(y), [globe, y, f]);
  useEffect(() => globe?.setLayer(show), [globe, show]);
  useEffect(() => {
    const accent = accentOf(f?.pigment);
    document.documentElement.style.setProperty('--accent', dark ? accent.night : accent.day);
    globe?.setNight(dark, accent.rgb);
  }, [globe, dark, f]);
  useEffect(() => {
    if (!open) {
      globe?.setSpots([]);
      globe?.setJourneys([]);
    }
    globe?.setChosen(open && (open.kind === 'people' || open.kind === 'town' || open.kind === 'state' || open.kind === 'landmark') ? { kind: open.kind, id: open.id } : undefined);
  }, [globe, open?.kind, open?.id, f]);
  useEffect(() => {
    const m = about.current;
    if (globe && f && !river && m && open?.kind === m.kind && open.id === m.id) turn(m);
  }, [globe, f, river]);

  // Names come from the worker, by the century.
  useEffect(() => {
    if (!globe || !f || river || !knows('tongues')) return undefined;
    let here = true;
    void ask('names', { year: century }).then((n) => here && globe.setNames(n));
    return () => {
      here = false;
    };
  }, [globe, century, f, done, river]);
  useEffect(() => {
    if (!globe || !f || show !== 'trade') return undefined;
    let here = true;
    void ask('routes', { year: Math.floor(y / 25) * 25 }).then((r) => here && globe.setRoutes(r));
    return () => {
      here = false;
    };
  }, [globe, Math.floor(y / 25), show, f]);

  // The sheet and the ruler cover a part of the map: the globe moves to the middle of what is left.
  useEffect(() => {
    const measure = (): void => {
      const small = window.innerWidth <= 760;
      const wide = window.innerWidth <= 1100 ? 440 : 520;
      globe?.setInset(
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
  }, [globe, open !== undefined, done]);

  useEffect(() => {
    document.title = `${heading.value || (river ? `The languages of ${seed}` : f && done ? `${seed}, ${yearText(y)}` : seed)} · Tell`;
  }, [seed, y, done, heading.value, river]);

  // One key opens the register from everywhere, unless somebody is writing in a field.
  const at = done && f !== undefined;
  useEffect(() => {
    if (!at) return undefined;
    const key = (e: KeyboardEvent): void => {
      if (e.key !== '/' || e.ctrlKey || e.metaKey || e.altKey || (e.target as Element).closest?.('input, textarea, select')) return;
      e.preventDefault();
      looking.value = true;
    };
    window.addEventListener('keydown', key);
    return () => {
      window.removeEventListener('keydown', key);
      looking.value = false;
    };
  }, [at]);

  function pick(spot: Spot | undefined): void {
    const now = address.peek();
    if (now.page !== 'observe' || !ready()) return;
    const to = (kind: 'town' | 'people' | 'state' | 'landmark', id: number): void => go(toSheet(now, kind, id, year.peek()));
    if (!spot) return;
    const { hit } = spot;
    if (hit && (hit.kind === 'town' || hit.kind === 'people' || hit.kind === 'state' || hit.kind === 'landmark')) to(hit.kind, hit.id);
    else if (layer.peek() === 'states' && spot.state >= 0) to('state', spot.state);
    else if (spot.people >= 0) to('people', spot.people);
  }

  /** The globe turns to what a sheet is about, unless it is in sight already. */
  function turn(m: SheetModel): void {
    about.current = m;
    const { place, outline } = m;
    globe?.setSpots(place?.marks ?? []);
    globe?.setJourneys(place?.ways ?? []);
    if (outline !== undefined) globe?.setChosen({ kind: 'people', id: outline });
    if (place && globe && !globe.sees(place.at)) globe.look(place.at);
  }

  const broken = opening.value?.broken;
  const here = at;
  return (
    <main class={`observatory${open && here ? ' with-sheet' : ''}${close && !river ? ' close' : ''}${river && here ? ' on-river' : ''}`}>
      <div ref={host} class={`globe${shown ? ' shown' : ''}`} inert={river && here} tabIndex={0} role="application" aria-label="The globe. Arrow keys turn it, plus and minus bring it closer." />
      {blind && !river && <p style={{ position: 'absolute', left: '34px', top: '45%' }}>{blind} The sheets can be read all the same.</p>}
      {broken ? (
        <div class="prologue">
          <p>This world could not be made.</p>
          <p class="quiet">{broken.split('\n')[0]}</p>
          <p>
            <a href="#/">Back to the beginning</a>
          </p>
        </div>
      ) : !here ? (
        <Prologue />
      ) : (
        <>
          {river && <River film={f} sheeted={open !== undefined} />}
          <header class="corner">
            <h1>Year {yearText(y)}</h1>
            <p class="count">Languages spoken: {spokenAt(f, y)}</p>
            {river ? (
              <Meaning />
            ) : (
              <div class="layers" role="radiogroup" aria-label="What the map shows">
                {LAYERS.map((l) => (
                  <button key={l} type="button" role="radio" aria-checked={l === show} onClick={() => amend({ show: l })}>
                    {LAYER_NAMES[l]}
                  </button>
                ))}
              </div>
            )}
          </header>
          {!river && <Key film={f} year={y} layer={show} />}
          <nav class="hands">
            <button type="button" aria-keyshortcuts="/" title="Key: /" onClick={() => (looking.value = true)}>
              Look up
            </button>
            {a.page === 'observe' && <a href={format(river ? { page: 'observe', seed, year: y } : { page: 'observe', seed, on: 'river', year: y })}>{river ? 'The globe' : 'The river of languages'}</a>}
            {a.page === 'observe' && open?.kind !== 'world' && <a href={format(toSheet(a, 'world', 0))}>About this world</a>}
            {river ? (
              back.value && (
                <button type="button" onClick={back.value}>
                  Whole river
                </button>
              )
            ) : (
              <button type="button" onClick={() => globe?.whole()}>
                Whole globe
              </button>
            )}
            <PaperSwitch />
            <a href="#/">Leave</a>
          </nav>
          {!river && <Under spot={under} hint={!open} />}
          <Time film={f} />
          {looking.value && a.page === 'observe' && <LookUp />}
          {open && a.page === 'observe' && <SheetView key="sheet" kind={open.kind} id={open.id} onplace={turn} />}
        </>
      )}
      <p class="unseen" role="status">
        {here ? `Languages spoken in ${y}: ${spaced(spokenAt(f, y))}` : ''}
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
