/**
 * A stage as one run of bytes, the same for the browser's database, for files and for messages: the plain part as JSON,
 * columns of numbers as they are. Reading it back takes a fraction of what the browser needs for a clone of all the objects.
 */

export const KINDS = { Float64Array, Float32Array, Int32Array, Uint32Array, Int16Array, Uint16Array, Int8Array, Uint8Array, Uint8ClampedArray } as const;
export type Kind = keyof typeof KINDS;
type Path = (string | number)[];

export interface Head {
  value: unknown;
  /** Columns: where they belong, what they are, where they begin behind the head. */
  columns: [path: Path, kind: Kind, at: number, length: number][];
  /** What JSON has no word for. Inner things come before those they are in. */
  odd: [path: Path, what: 'NaN' | 'Infinity' | '-Infinity' | 'undefined' | 'Map'][];
}

/** Columns begin at multiples of this, so that they can be used where they lie. */
export const ALIGN = 8;
export const roomy = (n: number): number => Math.ceil(n / ALIGN) * ALIGN;

export function pack(value: unknown): Uint8Array<ArrayBuffer> {
  const columns: Head['columns'] = [];
  const odd: Head['odd'] = [];
  const parts: ArrayBufferView[] = [];
  const path: Path = [];
  let at = 0;

  /** The same thing without what JSON cannot say. Whatever is fine already is not copied. */
  const plain = (x: unknown): unknown => {
    if (typeof x === 'number') {
      if (Number.isFinite(x)) return x;
      odd.push([[...path], String(x) as 'NaN']);
      return 0;
    }
    if (typeof x === 'function') throw new Error(`A function at ${path.join('.')} cannot be stored`);
    if (typeof x !== 'object' || x === null) return x;
    if (ArrayBuffer.isView(x)) {
      const kind = x.constructor.name as Kind;
      if (!(kind in KINDS)) throw new Error(`No way to store a ${kind} at ${path.join('.')}`);
      columns.push([[...path], kind, at, (x as Uint8Array).length]);
      parts.push(x);
      at += roomy(x.byteLength);
      return 0;
    }
    if (x instanceof Map) {
      const entries = plain([...x]);
      odd.push([[...path], 'Map']);
      return entries;
    }
    if (Array.isArray(x)) {
      let copy: unknown[] | undefined;
      for (let i = 0; i < x.length; i++) {
        const was: unknown = x[i];
        path.push(i);
        if (was === undefined) odd.push([[...path], 'undefined']);
        const is = plain(was);
        path.pop();
        if (is !== was) (copy ??= x.slice())[i] = is;
      }
      return copy ?? x;
    }
    let copy: Record<string, unknown> | undefined;
    for (const key of Object.keys(x)) {
      const was = (x as Record<string, unknown>)[key];
      path.push(key);
      const is = plain(was);
      path.pop();
      if (is !== was) (copy ??= { ...x })[key] = is;
    }
    return copy ?? x;
  };

  const head = new TextEncoder().encode(JSON.stringify({ value: plain(value), columns, odd } satisfies Head));
  const start = roomy(ALIGN + head.length);
  const out = new Uint8Array(start + at);
  new DataView(out.buffer).setUint32(0, head.length, true);
  out.set(head, ALIGN);
  parts.forEach((p, i) => out.set(new Uint8Array(p.buffer, p.byteOffset, p.byteLength), start + columns[i]![2]));
  return out;
}

/** The inverse of `pack`. The columns are views into the given bytes, not copies. */
export function unpack(bytes: ArrayBuffer): unknown {
  const size = new DataView(bytes).getUint32(0, true);
  const start = roomy(ALIGN + size);
  // One level around the value, so that the value itself can be replaced like anything inside it.
  const head = JSON.parse(new TextDecoder().decode(new Uint8Array(bytes, ALIGN, size))) as Head;
  const root = { value: head.value } as Record<string | number, unknown>;
  const put = (path: Path, make: (was: unknown) => unknown): void => {
    let holder = root;
    let key: string | number = 'value';
    for (const next of path) {
      holder = holder[key] as Record<string | number, unknown>;
      key = next;
    }
    holder[key] = make(holder[key]);
  };
  for (const [path, kind, at, length] of head.columns) put(path, () => new KINDS[kind](bytes, start + at, length));
  for (const [path, what] of head.odd) put(path, (was) => (what === 'Map' ? new Map(was as [unknown, unknown][]) : what === 'undefined' ? undefined : Number(what)));
  return root.value;
}
