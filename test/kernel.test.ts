import { describe, expect, it } from 'vitest';
import { Rng, dexp, dlog, dsin, dcos, datan2, dacos, dpow, dtanh, MinHeap, UnionFind, Noise3, Lru, lastAtOrBefore, quantile } from '../src/kernel/index.ts';

describe('Rng', () => {
  it('is reproducible and has a pinned stream', () => {
    const a = Rng.of('tell');
    const b = Rng.of('tell');
    const xs = Array.from({ length: 5 }, () => a.u32());
    expect(Array.from({ length: 5 }, () => b.u32())).toEqual(xs);
    // Pinned: if this changes, every published seed changes with it.
    expect(xs).toMatchInlineSnapshot(`
      [
        423964512,
        4124451748,
        221754904,
        4078396898,
        2627462998,
      ]
    `);
  });

  it('forks by identity, not by consumption', () => {
    const a = Rng.of('x');
    const f1 = a.fork('river', 3).u32();
    for (let i = 0; i < 100; i++) a.u32();
    expect(a.fork('river', 3).u32()).toBe(f1);
    expect(a.fork('river', 4).u32()).not.toBe(f1);
    expect(a.fork('3').u32()).not.toBe(a.fork(3).u32());
    expect(a.fork('ab', 'c').u32()).not.toBe(a.fork('a', 'bc').u32());
  });

  it('is roughly uniform, normal and Poisson where it claims to be', () => {
    const r = Rng.of('stats');
    const n = 40000;
    let m = 0;
    let g = 0;
    let g2 = 0;
    let p = 0;
    const buckets = new Array<number>(10).fill(0);
    for (let i = 0; i < n; i++) {
      const x = r.float();
      m += x;
      buckets[Math.floor(x * 10)]!++;
      const y = r.gauss();
      g += y;
      g2 += y * y;
      p += r.poisson(4);
    }
    expect(m / n).toBeCloseTo(0.5, 1);
    expect(Math.abs(g / n)).toBeLessThan(0.03);
    expect(g2 / n).toBeGreaterThan(0.96);
    expect(g2 / n).toBeLessThan(1.04);
    expect(p / n).toBeGreaterThan(3.9);
    expect(p / n).toBeLessThan(4.1);
    for (const b of buckets) expect(Math.abs(b / n - 0.1)).toBeLessThan(0.01);
  });
});

describe('dmath', () => {
  it('agrees with the platform to near machine precision', () => {
    const r = Rng.of('dmath');
    for (let i = 0; i < 4000; i++) {
      const x = r.range(-50, 50);
      const pos = dexp(r.range(-30, 30));
      expect(Math.abs(dsin(x) - Math.sin(x))).toBeLessThan(1e-14);
      expect(Math.abs(dcos(x) - Math.cos(x))).toBeLessThan(1e-14);
      expect(Math.abs(dexp(x) / Math.exp(x) - 1)).toBeLessThan(1e-14);
      expect(Math.abs(dlog(pos) - Math.log(pos))).toBeLessThan(1e-13);
      expect(Math.abs(dtanh(x / 10) - Math.tanh(x / 10))).toBeLessThan(1e-14);
      const y = r.range(-5, 5);
      expect(Math.abs(datan2(y, x) - Math.atan2(y, x))).toBeLessThan(1e-14);
      const c = r.range(-1, 1);
      expect(Math.abs(dacos(c) - Math.acos(c))).toBeLessThan(1e-13);
      expect(Math.abs(dpow(pos, 0.37) / Math.pow(pos, 0.37) - 1)).toBeLessThan(1e-13);
    }
    expect(dpow(2, 10)).toBe(1024);
    expect(dpow(2, -2)).toBe(0.25);
    expect(dexp(0)).toBe(1);
    expect(dlog(1)).toBe(0);
  });
});

describe('structures', () => {
  it('heap pops in order and breaks ties by insertion', () => {
    const h = new MinHeap();
    h.push(1, 5);
    h.push(2, 1);
    h.push(3, 5);
    h.push(4, 3);
    expect([h.pop(), h.pop(), h.pop(), h.pop(), h.pop()]).toEqual([2, 4, 1, 3, -1]);
  });

  it('union-find joins', () => {
    const u = new UnionFind(5);
    expect(u.union(0, 1)).toBe(true);
    expect(u.union(1, 0)).toBe(false);
    u.union(3, 4);
    expect(u.find(0)).toBe(u.find(1));
    expect(u.find(0)).not.toBe(u.find(3));
    expect(u.sizeOf(4)).toBe(2);
  });

  it('noise is bounded, varied and repeatable', () => {
    const n = new Noise3(Rng.of('n'));
    const m = new Noise3(Rng.of('n'));
    let lo = 1;
    let hi = -1;
    for (let i = 0; i < 5000; i++) {
      const v = n.at(i * 0.137, i * 0.071, i * 0.019);
      expect(m.at(i * 0.137, i * 0.071, i * 0.019)).toBe(v);
      lo = Math.min(lo, v);
      hi = Math.max(hi, v);
    }
    expect(lo).toBeLessThan(-0.5);
    expect(hi).toBeGreaterThan(0.5);
    expect(lo).toBeGreaterThan(-1.1);
    expect(hi).toBeLessThan(1.1);
  });

  it('helpers behave', () => {
    const l = new Lru<string, number>(2);
    l.set('a', 1);
    l.set('b', 2);
    l.get('a');
    l.set('c', 3);
    expect(l.get('b')).toBeUndefined();
    expect(l.get('a')).toBe(1);
    const xs = [{ y: 1 }, { y: 4 }, { y: 9 }];
    expect(lastAtOrBefore(xs, 0, (x) => x.y)).toBe(-1);
    expect(lastAtOrBefore(xs, 4, (x) => x.y)).toBe(1);
    expect(lastAtOrBefore(xs, 100, (x) => x.y)).toBe(2);
    expect(quantile([1, 2, 3, 4, 5], 0.5)).toBe(3);
  });
});
