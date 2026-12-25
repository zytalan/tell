/** What the reader has set, kept in the browser. */
import { effect, signal } from '@preact/signals';

export type Paper = 'day' | 'night' | 'as the system';

const KEY = 'tell.settings';

interface Settings {
  paper: Paper;
  /** Seeds opened before, newest first. */
  seeds: string[];
}

function read(): Settings {
  const fresh: Settings = { paper: 'as the system', seeds: [] };
  try {
    return { ...fresh, ...(JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<Settings>) };
  } catch {
    return fresh;
  }
}

const first = read();
export const paper = signal<Paper>(first.paper);
export const seeds = signal<string[]>(first.seeds);

const dark = window.matchMedia('(prefers-color-scheme: dark)');
const systemNight = signal(dark.matches);
dark.addEventListener('change', (e) => (systemNight.value = e.matches));

/** In the house of the last speaker it is evening, whatever paper somebody has chosen for the day. */
export const evening = signal(false);

export const night = (): boolean => evening.value || (paper.value === 'as the system' ? systemNight.value : paper.value === 'night');

/** True for people who do not want things to move by themselves. */
export const calm = window.matchMedia('(prefers-reduced-motion: reduce)');

const MOST = 6;
export function rememberSeed(seed: string): void {
  seeds.value = [seed, ...seeds.peek().filter((s) => s !== seed)].slice(0, MOST);
}

export function keepSettings(): void {
  effect(() => {
    document.documentElement.dataset['paper'] = night() ? 'night' : 'day';
  });
  effect(() => {
    const now: Settings = { paper: paper.value, seeds: seeds.value };
    try {
      localStorage.setItem(KEY, JSON.stringify(now));
    } catch {
      // Private windows may refuse. Then the settings last as long as the page.
    }
  });
}
