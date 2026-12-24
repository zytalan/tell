/**
 * Binary min-heap of integer items with float priorities. Ties are broken by insertion order so that
 * path-finding and flood fills are deterministic.
 */
export class MinHeap {
  private items: number[] = [];
  private prio: number[] = [];
  private seq: number[] = [];
  private counter = 0;

  get size(): number {
    return this.items.length;
  }

  clear(): void {
    this.items.length = 0;
    this.prio.length = 0;
    this.seq.length = 0;
    this.counter = 0;
  }

  private less(i: number, j: number): boolean {
    const a = this.prio[i]!;
    const b = this.prio[j]!;
    return a < b || (a === b && this.seq[i]! < this.seq[j]!);
  }

  private swap(i: number, j: number): void {
    const { items, prio, seq } = this;
    const a = items[i]!;
    items[i] = items[j]!;
    items[j] = a;
    const p = prio[i]!;
    prio[i] = prio[j]!;
    prio[j] = p;
    const s = seq[i]!;
    seq[i] = seq[j]!;
    seq[j] = s;
  }

  push(item: number, priority: number): void {
    let i = this.items.length;
    this.items.push(item);
    this.prio.push(priority);
    this.seq.push(this.counter++);
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (!this.less(i, p)) break;
      this.swap(i, p);
      i = p;
    }
  }

  peekPriority(): number {
    return this.prio.length > 0 ? this.prio[0]! : Infinity;
  }

  /** Remove and return the item of lowest priority, or -1 when empty. */
  pop(): number {
    const n = this.items.length;
    if (n === 0) return -1;
    const top = this.items[0]!;
    this.swap(0, n - 1);
    this.items.pop();
    this.prio.pop();
    this.seq.pop();
    let i = 0;
    const m = n - 1;
    for (;;) {
      const l = 2 * i + 1;
      const r = l + 1;
      let s = i;
      if (l < m && this.less(l, s)) s = l;
      if (r < m && this.less(r, s)) s = r;
      if (s === i) break;
      this.swap(i, s);
      i = s;
    }
    return top;
  }
}

/** Disjoint sets with path halving and union by size. */
export class UnionFind {
  private parent: Int32Array;
  private count: Int32Array;

  constructor(n: number) {
    this.parent = new Int32Array(n);
    this.count = new Int32Array(n).fill(1);
    for (let i = 0; i < n; i++) this.parent[i] = i;
  }

  find(x: number): number {
    const p = this.parent;
    while (p[x]! !== x) {
      p[x] = p[p[x]!]!;
      x = p[x]!;
    }
    return x;
  }

  /** Returns false when the two were already joined. */
  union(a: number, b: number): boolean {
    let ra = this.find(a);
    let rb = this.find(b);
    if (ra === rb) return false;
    if (this.count[ra]! < this.count[rb]!) {
      const t = ra;
      ra = rb;
      rb = t;
    }
    this.parent[rb] = ra;
    this.count[ra] = this.count[ra]! + this.count[rb]!;
    return true;
  }

  sizeOf(x: number): number {
    return this.count[this.find(x)]!;
  }
}
