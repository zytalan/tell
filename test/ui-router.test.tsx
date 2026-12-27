// @vitest-environment happy-dom
import { render } from 'preact';
import { beforeEach, describe, expect, it } from 'vitest';
import { hrefOf, subject, Words } from '../src/ui/parts/thing.tsx';
import { address, amend, format, go, listen, parse, partOf, toSheet, withoutSheet, type Address } from '../src/ui/router.ts';
import { pack, unpack } from '../src/worker/pack.ts';
import { rich } from '../src/worker/queries/rich.ts';

describe('addresses', () => {
  const some: [string, Address][] = [
    ['#/', { page: 'title' }],
    ['#/observe/a', { page: 'observe', seed: 'a' }],
    ['#/observe/a/town/170?year=4816', { page: 'observe', seed: 'a', sheet: { kind: 'town', id: 170 }, year: 4816 }],
    ['#/observe/a?year=-300&show=states', { page: 'observe', seed: 'a', year: -300, show: 'states' }],
    ['#/observe/a/world', { page: 'observe', seed: 'a', sheet: { kind: 'world', id: 0 } }],
    ['#/observe/a/river', { page: 'observe', seed: 'a', on: 'river' }],
    ['#/observe/a/river/language/44?year=5000&say=wolf', { page: 'observe', seed: 'a', on: 'river', sheet: { kind: 'language', id: 44 }, year: 5000, say: 'wolf' }],
    ['#/observe/a/language/44?year=5000&part=the-row-of-signs-still-said', { page: 'observe', seed: 'a', sheet: { kind: 'language', id: 44 }, year: 5000, part: 'the-row-of-signs-still-said' }],
    ['#/observe/a%20seed%2Fwith%3Fmarks', { page: 'observe', seed: 'a seed/with?marks' }],
  ];
  it('are written and read the same way', () => {
    for (const [hash, a] of some) {
      expect(parse(hash)).toEqual(a);
      expect(format(a)).toBe(hash);
    }
  });
  it('that somebody mistyped lead somewhere sensible', () => {
    expect(parse('')).toEqual({ page: 'title' });
    expect(parse('#/observe')).toEqual({ page: 'title' });
    expect(parse('#/somewhere/else')).toEqual({ page: 'title' });
    expect(parse('#/observe/a/dragon/3?year=soon&show=dragons')).toEqual({ page: 'observe', seed: 'a' });
    expect(parse('#/observe/a/town/-4')).toEqual({ page: 'observe', seed: 'a' });
    expect(parse('#/observe/%E0%A4%A')).toEqual({ page: 'observe', seed: '%E0%A4%A' });
  });
  it('stay at the river for what floats in it, and go back to the globe for what lies on land', () => {
    const at: Address = { page: 'observe', seed: 'a', on: 'river', year: 3000, say: 'wolf' };
    expect(toSheet(at, 'language', 7)).toEqual({ ...at, sheet: { kind: 'language', id: 7 } });
    expect(toSheet(at, 'town', 7, 3100)).toEqual({ page: 'observe', seed: 'a', year: 3100, sheet: { kind: 'town', id: 7 } });
  });
  it('forget the part one had come for as soon as one goes on', () => {
    const at: Address = { page: 'observe', seed: 'a', year: 3000, sheet: { kind: 'language', id: 7 }, part: partOf('The row of signs, still said') };
    expect(format(toSheet(at, 'town', 7))).toBe('#/observe/a/town/7?year=3000');
    expect(format(withoutSheet(at))).toBe('#/observe/a?year=3000');
    expect(parse('#/observe/a/town/7?part="]')).toEqual({ page: 'observe', seed: 'a', sheet: { kind: 'town', id: 7 } });
  });
  it('leave no trace in the history while the year runs', () => {
    const stop = listen();
    go({ page: 'observe', seed: 'a', sheet: { kind: 'town', id: 1 } });
    address.value = parse(location.hash);
    const before = history.length;
    for (let y = 0; y < 50; y++) amend({ year: y });
    expect(history.length).toBe(before);
    expect(location.hash).toBe('#/observe/a/town/1?year=49');
    expect(address.value).toEqual({ page: 'observe', seed: 'a', sheet: { kind: 'town', id: 1 }, year: 49 });
    stop();
  });
});

describe('names in sentences', () => {
  beforeEach(() => {
    address.value = { page: 'observe', seed: 'a', year: 4000, show: 'states' };
    subject.value = 'state 7';
  });
  it('are links that leave the map as it is', () => {
    expect(hrefOf('town', 3)).toBe('#/observe/a/town/3?year=4000&show=states');
  });
  it('are plain text when their sheet is the one being read', () => {
    const box = document.createElement('div');
    render(<Words text={rich`${{ to: 'town', id: 3, text: 'Yintuu', means: 'market' }} of ${{ to: 'state', id: 7, text: 'Tufir' }} feared ${{ to: 'god', id: 1, text: 'Umim' }}.`} />, box);
    expect(box.textContent).toBe('Yintuu of Tufir feared Umim.');
    const links = [...box.querySelectorAll('a')];
    expect(links.map((a) => a.textContent)).toEqual(['Yintuu', 'Umim']);
    expect(links[0]!.title).toBe('“market”');
  });
});

describe('stages as bytes', () => {
  it('come back as they were', () => {
    const x = {
      a: Float32Array.of(1.5, NaN, -Infinity),
      b: { c: new Int16Array([-3, 4, 5]), d: [1, null, 'zwei', { e: new Uint8Array(0) }] },
      m: new Map<string, unknown>([['k', Uint32Array.of(4_000_000_000)]]),
      n: [NaN, Infinity, -0.1],
    };
    const bytes = pack(x);
    expect(unpack(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer)).toEqual(x);
  });
});
