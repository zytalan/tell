/** Worlds that travel with the page: a crate gives back what was put into it, and only what this code made is taken along. */
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { deflateRawSync } from 'node:zlib';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { Rng } from '../src/kernel/index.ts';
import { bring, onItsWay } from '../src/ui/ready.ts';
import { crate, uncrate } from '../src/worker/crate.ts';
import { pack } from '../src/worker/pack.ts';
import { READY, Ready, type Brought, type Wants } from '../src/worker/ready.ts';
import { World } from '../src/world.ts';
import { cratesOf, readyWorlds, TRAVELLING } from '../tools/build.ts';

const thereAndBack = async (bytes: Uint8Array): Promise<boolean> => Buffer.compare(await uncrate(await crate(bytes)), bytes) === 0;

/** A thing of all sorts, as deep as told. */
function anything(rng: Rng, deep: number): unknown {
  const n = rng.between(0, 5);
  switch (rng.between(0, deep > 0 ? 13 : 9)) {
    case 0:
      return rng.between(-5, 70_000);
    case 1:
      return rng.between(-900, 900) / 100;
    case 2:
      return rng.float() * 1e12 - 5e11;
    case 3:
      return Math.fround(rng.float());
    case 4:
      return rng.pick(['', 'a', 'tell', '\0', 'ŋa\u1e0dḍa', '\ud83d\ude00', '"\\', '\ud800', '7']);
    case 5:
      return rng.pick([true, false, null, undefined, NaN, Infinity, -Infinity, -0, 2 ** 31, -(2 ** 31), 1e21, 5e-324]);
    case 6:
      return Int32Array.from({ length: n * 5 }, () => rng.between(-(2 ** 31), 2 ** 31 - 1));
    case 7:
      return rng.pick([Uint8Array.of(1, 2, 255), new Uint16Array(3), Int16Array.of(-1, 5), Float32Array.of(0.5, NaN), Float64Array.of(1 / 3, -0), Uint32Array.of(2 ** 32 - 1), new Int8Array(0)]);
    case 8:
      return `w${rng.between(0, 9)}`;
    case 9:
      return new Map(Array.from({ length: n }, (_, i) => [rng.between(0, 1) ? i : `k${i}`, anything(rng, deep - 1)]));
    case 10:
      return Array.from({ length: n * 3 }, (_, i) => ({ id: i, t: rng.pick(['x', 'y']), ...(rng.between(0, 1) ? { more: anything(rng, deep - 1) } : {}) }));
    case 11:
    case 12:
      return Array.from({ length: n }, () => anything(rng, deep - 1));
    default:
      return Object.fromEntries(Array.from({ length: n }, (_, i) => [rng.pick(['b', 'a', '10', '2', 'grid', `z${i}`]), anything(rng, deep - 1)]));
  }
}

describe('a crate', () => {
  const world = new World('ready');
  let made: Uint8Array;
  beforeAll(() => {
    world.make();
    made = pack(world.dry('planet'));
  }, 60_000);

  it('gives back a planet to the byte, and is much smaller than what deflating makes of it', async () => {
    const crated = await crate(made);
    expect(Buffer.compare(await uncrate(crated), made)).toBe(0);
    expect(crated.length).toBeLessThan(0.45 * deflateRawSync(made).length);
  }, 60_000);

  it('gives back whatever else can be packed, and what is no stage at all', async () => {
    const rng = Rng.of('crate');
    for (let i = 0; i < 120; i++) {
      const value = anything(rng.fork('value', i), 4);
      expect(await thereAndBack(pack(value)), `value ${i}`).toBe(true);
    }
    for (const n of [0, 1, 7, 8, 9, 64, 5000]) expect(await thereAndBack(Uint8Array.from({ length: n }, () => rng.between(0, 255))), `${n} bytes`).toBe(true);
    // A head that is written otherwise than we would, and one that is no object.
    for (const head of ['{"value": 1, "columns":[],"odd":[]}', 'null', '{"value":1.0,"columns":[],"odd":[]}', '{"value":0,"columns":[[[],"Int32Array",0,9]],"odd":[]}']) {
      const text = new TextEncoder().encode(head);
      const bytes = new Uint8Array(8 + Math.ceil(text.length / 8) * 8);
      new DataView(bytes.buffer).setUint32(0, text.length, true);
      bytes.set(text, 8);
      expect(await thereAndBack(bytes), head).toBe(true);
    }
  }, 60_000);

  it('hands a worker the stage that it would have made itself', async () => {
    const text = Buffer.from(await crate(made)).toString('base64');
    const pieces = [text.slice(0, 400_000), text.slice(400_000)];
    READY['ready'] = { planet: [['0.js', pieces[0]!.length], ['1.js', pieces[1]!.length]] };
    const asked: Wants[] = [];
    const line = new Ready((m) => asked.push(m));
    line.order('ready', ['planet', 'history']);
    expect(asked).toEqual([{ t: 'wants', seed: 'ready', stages: ['planet'] }]);
    expect(await line.take('ready', 'history')).toBeUndefined();
    line.hear({ t: 'brought', seed: 'ready', stage: 'planet', pieces });
    const taken = new Uint8Array((await line.take('ready', 'planet'))!);
    expect(Buffer.compare(taken, made)).toBe(0);
  }, 60_000);

  it('is done without if it could not be loaded or does not open', async () => {
    READY['ready'] = { planet: [['0.js', 4]], history: [['1.js', 4]] };
    const line = new Ready(() => {});
    const warned = vi.spyOn(console, 'warn').mockImplementation(() => {});
    line.order('ready', ['planet', 'history']);
    line.hear({ t: 'brought', seed: 'ready', stage: 'planet' });
    line.hear({ t: 'brought', seed: 'ready', stage: 'history', pieces: ['AAAA'] });
    expect(await line.take('ready', 'planet')).toBeUndefined();
    expect(await line.take('ready', 'history')).toBeUndefined();
    expect(warned).toHaveBeenCalledOnce();
    warned.mockRestore();
  });
});

describe('the page', () => {
  interface Script {
    src: string;
    onload(): void;
    onerror(): void;
  }
  /** Scripts that were asked for and have not come yet. */
  let asked: Script[] = [];
  const names = (): string[] => asked.map((s) => s.src.split('/').at(-1)!);
  const come = async (name: string, text?: string): Promise<void> => {
    const [s] = asked.splice(names().indexOf(name), 1);
    if (text === undefined) s!.onerror();
    else {
      (window.tellCrates ??= {})[name] = text;
      s!.onload();
    }
    await vi.advanceTimersByTimeAsync(0);
  };
  beforeEach(() => {
    asked = [];
    vi.useFakeTimers();
    vi.stubGlobal('window', {});
    vi.stubGlobal('document', { baseURI: 'http://x/y/', createElement: () => ({ remove: () => {} }), head: { append: (s: Script) => asked.push(s) } });
    const warned = vi.spyOn(console, 'warn').mockImplementation(() => {});
    READY['m'] = { planet: [['m0', 900_000], ['m1', 300_000]], history: [['m2', 800_000]], tongues: [['m3', 400_000]] };
    READY['n'] = { planet: [['n0', 500_000]] };
    return () => {
      warned.mockRestore();
      vi.unstubAllGlobals();
      vi.useRealTimers();
    };
  });

  it('brings a stage when all its pieces are here, asks once more for what failed, and leaves out what does not come', async () => {
    const brought: Brought[] = [];
    bring('world', { t: 'wants', seed: 'm', stages: ['planet', 'history', 'tongues'] }, (m) => brought.push(m));
    expect(names()).toEqual(['m0', 'm1', 'm2']);
    await come('m1', 'b');
    expect(onItsWay('m')).toMatch(/0\.3 of 2\.4 MB$/);
    await come('m0', 'a');
    expect(brought).toEqual([{ t: 'brought', seed: 'm', stage: 'planet', pieces: ['a', 'b'] }]);
    await come('m2');
    expect(names()).toEqual(['m3', 'm2']);
    await come('m2');
    expect(brought[1]).toEqual({ t: 'brought', seed: 'm', stage: 'history' });
    await come('m3', 'd');
    expect(brought[2]).toEqual({ t: 'brought', seed: 'm', stage: 'tongues', pieces: ['d'] });
    expect(onItsWay('m')).toBeUndefined();
    expect(window.tellCrates).toEqual({});
  });

  it('does not wait for ever', async () => {
    const brought: Brought[] = [];
    bring('world', { t: 'wants', seed: 'm', stages: ['planet', 'history', 'tongues'] }, (m) => brought.push(m));
    await vi.advanceTimersByTimeAsync(20_000);
    await come('m2', 'c');
    await vi.advanceTimersByTimeAsync(29_000);
    expect(brought.map((m) => m.stage)).toEqual(['history']);
    await vi.advanceTimersByTimeAsync(1_000);
    expect(brought.slice(1).sort((a, b) => (a.stage < b.stage ? -1 : 1))).toEqual(['planet', 'tongues'].map((stage) => ({ t: 'brought', seed: 'm', stage })));
    expect(onItsWay('m')).toBeUndefined();
  });

  it('serves two workers at once, whether they lack the same world or not', async () => {
    const world: Brought[] = [];
    const expedition: Brought[] = [];
    bring('expedition', { t: 'wants', seed: 'n', stages: ['planet'] }, (m) => expedition.push(m));
    bring('world', { t: 'wants', seed: 'm', stages: ['history'] }, (m) => world.push(m));
    expect(onItsWay('n')).toBeDefined();
    await come('n0', 'n');
    expect(expedition).toEqual([{ t: 'brought', seed: 'n', stage: 'planet', pieces: ['n'] }]);
    bring('expedition', { t: 'wants', seed: 'm', stages: ['history'] }, (m) => expedition.push(m));
    expect(names()).toEqual(['m2']);
    await come('m2', 'c');
    expect([world, expedition].map((m) => m.at(-1))).toEqual(Array(2).fill({ t: 'brought', seed: 'm', stage: 'history', pieces: ['c'] }));
  });
});

describe('worlds for a build', () => {
  const dir = mkdtempSync(join(tmpdir(), 'tell-ready-'));
  afterAll(() => rmSync(dir, { recursive: true }));

  it('are refused in a sentence if they are not there or were made by other code', () => {
    expect(() => readyWorlds(['f'], dir)).toThrow(/^There is no planet of the world f in .*npm run cli -- ready --seeds f$/);
    const files = cratesOf('f');
    expect(files.map((f) => f.stage)).toEqual(TRAVELLING);
    for (const f of files) writeFileSync(join(dir, f.name), f.stage);
    expect(readyWorlds(['f'], dir).map((f) => f.bytes.toString())).toEqual(TRAVELLING);
    rmSync(join(dir, files[1]!.name));
    writeFileSync(join(dir, 'f-history-0123456789ab.crate'), '');
    expect(() => readyWorlds(['f'], dir)).toThrow(/^The world f in .* was made by other code than this \(its history\)\. Make it with: npm run cli -- ready --seeds f$/);
  });

  it('have names of their own whatever the word is', () => {
    const names = ['f', 'F', 'f-planet', 'two words', '../x', 'ŋ', 'a~20'].map((seed) => cratesOf(seed)[0]!.name);
    expect(new Set(names).size).toBe(names.length);
    for (const n of names) expect(n).toMatch(/^[\w~.-]+$/);
    expect(names.join()).not.toMatch(/[/\\]/);
  });
});
