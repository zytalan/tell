/** Six objects under the lamp, with signs from the script module. For looking at the renderer; nothing here is in the game. */
import '@fontsource/gentium-book-plus/400.css';
import '@fontsource-variable/eb-garamond';
import type { Tool } from '../src/script/types.ts';
import type { Support } from '../src/text/types.ts';
import { handCopy, legibility } from '../src/view/tablet/copy.ts';
import { ObjectView, PRESETS, type Preset } from '../src/view/tablet/renderer.ts';
import { sampleSpec, signsOf, type SampleOptions } from '../src/view/tablet/sample.ts';
import type { Plate } from '../src/view/tablet/software.ts';
import type { Mark, ObjectSpec } from '../src/view/tablet/types.ts';
import { Workshop } from '../src/view/tablet/workshop.ts';

interface Piece {
  name: string;
  title: string;
  support: Support;
  tool: Tool;
  /** Years the script has been written before this object was. */
  age: number;
  options: SampleOptions;
  light: [number, number];
}

const PIECES: Piece[] = [
  { name: 'tablet', title: 'Clay tablet, a corner lost', support: 'tablet', tool: 'reed-clay', age: 900, options: { wear: 0.45, broken: true }, light: [302, 16] },
  {
    name: 'stela',
    title: 'Basalt stela, a name struck out',
    support: 'stela',
    tool: 'chisel',
    age: 700,
    options: { wear: 0.4, fabric: 'basalt', scars: [{ x: 0.5, y: 0.43, r: 0.2, severity: 1, cause: 'chisel' }] },
    light: [318, 20],
  },
  { name: 'sherd', title: 'Potsherd, written with a brush', support: 'potsherd', tool: 'brush', age: 600, options: { wear: 0.4 }, light: [320, 38] },
  { name: 'lead', title: 'Lead sheet, once folded', support: 'lead', tool: 'point-clay', age: 500, options: { wear: 0.35 }, light: [290, 18] },
  { name: 'tally', title: 'Wooden board, cut with a knife', support: 'wood', tool: 'knife-wood', age: 800, options: { wear: 0.5 }, light: [340, 22] },
  { name: 'seal', title: 'Carnelian seal, old signs', support: 'seal', tool: 'chisel', age: 60, options: { wear: 0.2, fabric: 'carnelian' }, light: [315, 34] },
];

const get = <T extends Element = HTMLElement>(selector: string): T => document.querySelector<T>(selector)!;
const canvas = get<HTMLCanvasElement>('canvas');
const state = get('#state');
const wear = get<HTMLInputElement>('#wear');
const ask = new URLSearchParams(location.search);

const view = new ObjectView(canvas, { software: ask.has('software') });
const workshop = new Workshop();
view.scaleBar = true;

let spec: ObjectSpec | undefined;
let chosen = -1;
let turn = 0;

function button(into: Element, text: string, act: () => void): HTMLButtonElement {
  const b = document.createElement('button');
  b.type = 'button';
  b.textContent = text;
  b.addEventListener('click', act);
  into.append(b);
  return b;
}

const press = (buttons: Map<string, Element>, name: string): void => buttons.forEach((b, k) => b.setAttribute('aria-pressed', String(k === name)));

// --- The list ---------------------------------------------------------------------------------------------------------

const entries = PIECES.map((piece, k) => {
  const li = document.createElement('li');
  const b = button(li, '', () => void choose(k));
  for (const text of [String(k + 1), piece.title]) b.append(Object.assign(document.createElement('span'), { textContent: text }));
  get('#objects').append(li);
  return b;
});

let current = Math.max(0, PIECES.findIndex((p) => p.name === (ask.get('object') ?? 'tablet')));

async function choose(k: number, worn?: number): Promise<void> {
  const piece = PIECES[k]!;
  const fresh = k !== current || !spec;
  current = k;
  const mine = ++turn;
  entries.forEach((b, n) => b.setAttribute('aria-current', String(n === k)));
  const wearing = worn ?? piece.options.wear ?? 0;
  wear.value = String(wearing);
  state.textContent = 'One moment';
  // Let the page show what was chosen before the signs are worked out.
  await new Promise((done) => setTimeout(done, 0));
  const made = sampleSpec('demo', { ...piece.options, wear: wearing, support: piece.support, tool: piece.tool, signs: signsOf('demo', piece.tool, piece.age) });
  const plate = await workshop.make(made, Number(ask.get('max') ?? 1400));
  if (mine !== turn) return;
  spec = made;
  view.show(plate, !fresh);
  if (fresh) {
    const [azimuth, elevation] = ask.get('light')?.split(',').map(Number) ?? piece.light;
    view.light(azimuth!, elevation!);
  }
  const [pitch, yaw] = ask.get('turn')?.split(',').map(Number) ?? [0, 0];
  if (fresh && (pitch || yaw)) view.turnTo(pitch!, yaw!, false);
  draw(made, plate);
  mark(fresh ? -1 : chosen);
  report();
}

// --- The hand copy ----------------------------------------------------------------------------------------------------

function draw(made: ObjectSpec, plate: Plate): void {
  get('#copy').innerHTML = handCopy(made, { relief: plate.relief, scale: true });
  const signs = legibility(made, plate.relief);
  const clear = signs.filter((s) => s.clear > 0.75).length;
  const damaged = signs.filter((s) => s.clear <= 0.75 && s.clear + s.doubtful > 0.12).length;
  get('#caption').textContent = `Hand copy. ${clear} signs clear, ${damaged} damaged, ${signs.length - clear - damaged} not to be seen.`;
}

const signUnder = (e: Event): number => Number((e.target as Element).closest('[data-mark]')?.getAttribute('data-mark') ?? -1);

get('#copy').addEventListener('click', (e) => {
  const k = signUnder(e);
  mark(k);
  if (k >= 0) approach(spec!.marks[k]!);
});

/** Bring a sign close, with some of its neighbours. */
function approach(m: Mark): void {
  const w = m.glyph.width * m.size;
  view.zoomTo({ x: m.x - m.size * 0.9, y: m.y - m.size * 0.6, w: w + m.size * 1.8, h: m.size * 2.2 });
}

/** Point out one sign in the drawing and on the object. */
function mark(k: number): void {
  chosen = k;
  document.querySelectorAll('.chosen').forEach((g) => g.classList.remove('chosen'));
  const m = spec?.marks[k];
  if (!m) return view.markOverlay();
  get(`#copy [data-mark="${k}"]`)?.classList.add('chosen');
  const w = m.glyph.width * m.size;
  const pad = m.size * 0.12;
  const box = `x="${m.x - pad}" y="${m.y - pad}" width="${w + 2 * pad}" height="${m.size + 2 * pad}"`;
  view.markOverlay(`<rect ${box} transform="rotate(${m.angle} ${m.x + w / 2} ${m.y + m.size / 2})" fill="none" stroke="#d9a860" stroke-opacity="0.7" vector-effect="non-scaling-stroke"/>`);
}

view.onpick = (x, y, twice) => {
  const k = spec?.marks.findIndex((m) => x > m.x && y > m.y && x < m.x + m.glyph.width * m.size && y < m.y + m.size) ?? -1;
  if (!twice) return mark(k === chosen ? -1 : k);
  if (k >= 0) approach(spec!.marks[k]!);
  else view.zoomTo();
};

// --- Light and picture ------------------------------------------------------------------------------------------------

const lights = new Map<string, Element>();
for (const [name, text] of [['frontal', 'From the front'], ['left', 'From the left'], ['top', 'From the top']] as const)
  lights.set(name, button(get('#light'), text, () => {
    const { azimuth, elevation } = PRESETS[name];
    view.idle = false;
    view.light(azimuth, elevation, true);
    report();
  }));
const wandering = button(get('#light'), 'Wandering', () => {
  view.idle = !view.idle;
  report();
});

const pictures = new Map<string, Element>();
for (const [name, text] of [['photo', 'Photograph'], ['gloss', 'Gloss'], ['height', 'Heights'], ['infrared', 'Infrared']] as const)
  pictures.set(name, button(get('#picture'), text, () => {
    view.mode = name;
    report();
  }));
const mode = ask.get('mode');
if (mode && mode in PRESETS) view.mode = PRESETS[mode as Preset].mode;

let pending = 0;
wear.addEventListener('input', () => {
  clearTimeout(pending);
  pending = window.setTimeout(() => void choose(current, Number(wear.value)), 150);
});

function report(): void {
  const { azimuth, elevation } = view.lamp;
  state.textContent = `Lamp at ${Math.round(azimuth)}°, ${Math.round(elevation)}° above the face`;
  press(pictures, view.mode);
  wandering.setAttribute('aria-pressed', String(view.idle));
  for (const [name, b] of lights) {
    const p = PRESETS[name as Preset];
    b.setAttribute('aria-pressed', String(!view.idle && Math.abs(p.elevation - elevation) < 1.5 && (p.elevation > 85 || Math.abs(p.azimuth - azimuth) < 2)));
  }
}

view.onchange = () => {
  if (spec) report();
};

// For trying things out in the console.
Object.assign(window, { view });

void choose(current);
