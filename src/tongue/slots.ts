/**
 * A table from words, by their number, to small numbers from 0 up. A speech is asked millions of times where a word stands;
 * plain numbers side by side answer that several times as fast as a `Map`, and are copied in one go when a people goes its
 * own way. Nobody can walk through it, so its order cannot reach the result.
 */
const START = 4096;

export class Slots {
  /** Number of the word plus one, 0 where nothing stands. A word stands at its own place or in the next free one after it. */
  private keys: Int32Array;
  private values: Int32Array;
  private size: number;

  constructor(from?: Slots) {
    this.keys = from ? from.keys.slice() : new Int32Array(START);
    this.values = from ? from.values.slice() : new Int32Array(START);
    this.size = from ? from.size : 0;
  }

  /** The number that goes with a word, -1 if there is none. */
  get(word: number): number {
    if (word < 0) return -1;
    const { keys } = this;
    const mask = keys.length - 1;
    const key = word + 1;
    for (let i = Math.imul(key, 0x9e3779b1) >>> 12; ; i++) {
      const k = keys[i & mask]!;
      if (k === key) return this.values[i & mask]!;
      if (k === 0) return -1;
    }
  }

  set(word: number, value: number): void {
    if (this.size * 2 >= this.keys.length) this.grow();
    const { keys } = this;
    const mask = keys.length - 1;
    const key = word + 1;
    let i = (Math.imul(key, 0x9e3779b1) >>> 12) & mask;
    while (keys[i] !== 0 && keys[i] !== key) i = (i + 1) & mask;
    if (keys[i] === 0) {
      keys[i] = key;
      this.size++;
    }
    this.values[i] = value;
  }

  delete(word: number): void {
    const { keys, values } = this;
    const mask = keys.length - 1;
    const key = word + 1;
    let i = (Math.imul(key, 0x9e3779b1) >>> 12) & mask;
    while (keys[i] !== key) {
      if (keys[i] === 0) return;
      i = (i + 1) & mask;
    }
    this.size--;
    // Those that had to give way to it move up, so that nobody is looked for beyond a gap.
    for (let j = (i + 1) & mask; keys[j] !== 0; j = (j + 1) & mask) {
      const home = (Math.imul(keys[j]!, 0x9e3779b1) >>> 12) & mask;
      if (((j - home) & mask) < ((j - i) & mask)) continue;
      keys[i] = keys[j]!;
      values[i] = values[j]!;
      i = j;
    }
    keys[i] = 0;
  }

  clear(): void {
    this.keys.fill(0);
    this.size = 0;
  }

  private grow(): void {
    const { keys, values } = this;
    this.keys = new Int32Array(keys.length * 2);
    this.values = new Int32Array(keys.length * 2);
    this.size = 0;
    for (let i = 0; i < keys.length; i++) if (keys[i] !== 0) this.set(keys[i]! - 1, values[i]!);
  }
}
