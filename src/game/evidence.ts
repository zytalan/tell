/**
 * From pieces in boxes to drawings on the desk. What somebody can draw from a piece is made here once: where each sign lies on
 * the surface, and what of it can still be seen. Which sign it is stays behind (`Origin`), for the end of the game only.
 */
import { Lru } from '../kernel/index.ts';
import type { Block, Evidence, KnownWord, Mound, Piece, Source, Specimen, SpecimenId } from '../desk/types.ts';
import type { FindId, SeenSign } from '../ruin/types.ts';
import { bounds } from '../script/draw.ts';
import type { Glyph, SignToken } from '../script/types.ts';
import type { State } from './state.ts';
import type { Table } from './table.ts';
import { rhymesOf } from './winter.ts';

/** Below this nobody sees more than that something stood there. */
const TRACE = 0.06;
/** From here on nothing is missing from a sign. */
const CLEAR = 0.92;

const EMPTY: Glyph = { width: 0.6, strokes: [] };

/** One sign as it can be drawn from one piece. */
interface Mark {
  /** The same sign has the same place on two halves of a broken object. */
  key: string;
  version: number;
  glyph: Glyph;
  legible: number;
  /** Ink in millimetres on the whole object. */
  box: Specimen['box'];
  size: number;
  /** The truth about it. */
  token: SignToken;
}

/** A version of the text on a piece, in rows as they lie. */
interface Panel {
  version: number;
  upright: boolean;
  rows: Mark[][];
}

export interface Origin {
  find: FindId;
  version: number;
  token: SignToken;
}

/** What can be seen of a sign: thin and shallow strokes go first where the surface is bad. */
function worn(t: Table, find: FindId, s: SeenSign): Glyph {
  if (s.legible >= CLEAR) return s.glyph;
  if (s.legible < TRACE) return EMPTY;
  const r = t.rng.fork('worn', find, s.version, s.line, s.nth);
  return { width: s.glyph.width, strokes: s.glyph.strokes.filter((_, i) => r.fork(i).float() < 0.25 + 0.8 * s.legible) };
}

function markOf(t: Table, find: FindId, s: SeenSign): Mark {
  const b = bounds(s.glyph);
  return {
    key: `${s.version}/${s.line}/${s.nth}`,
    version: s.version,
    glyph: worn(t, find, s),
    legible: s.legible,
    box: { x0: s.x + b.x0 * s.size, y0: s.y + b.y0 * s.size, x1: s.x + b.x1 * s.size, y1: s.y + b.y1 * s.size },
    size: s.size,
    token: s.token,
  };
}

/** Whether the lines of a text are columns: signs that follow each other lie one below the other. */
function columns(list: readonly SeenSign[]): boolean {
  let down = 0;
  let across = 0;
  for (let i = 1; i < list.length; i++) {
    const [a, b] = [list[i - 1]!, list[i]!];
    if (a.line !== b.line || b.nth !== a.nth + 1) continue;
    if (Math.abs(b.y - a.y) > Math.abs(b.x - a.x)) down++;
    else across++;
  }
  return down > across;
}

/** Marks of one version in rows from top to bottom, or in columns from left to right, each from its near end to its far end. */
function rowsOf(marks: readonly { mark: Mark; at: SeenSign }[], upright: boolean): Mark[][] {
  const across = (m: SeenSign): number => (upright ? m.x : m.y);
  const rows: { mark: Mark; at: SeenSign }[][] = [];
  let last: SeenSign | undefined;
  for (const x of marks) {
    // Whoever runs out of room goes on in a new row, in the middle of a line of the text.
    if (!last || Math.abs(across(x.at) - across(last)) > 0.6 * Math.max(x.at.size, last.size)) {
      const same = rows.find((r) => Math.abs(across(r[0]!.at) - across(x.at)) <= 0.4 * x.at.size);
      if (same) same.push(x);
      else rows.push([x]);
    } else rows.at(-1)!.push(x);
    last = x.at;
  }
  const along = (m: Mark): number => (upright ? m.box.y0 + m.box.y1 : m.box.x0 + m.box.x1);
  return rows
    .sort((a, b) => across(a[0]!.at) - across(b[0]!.at))
    .map((r) => r.map((x) => x.mark).sort((a, b) => along(a) - along(b) || (a.key < b.key ? -1 : 1)));
}

function panels(t: Table, finds: readonly FindId[]): Panel[] {
  // A sign on the break is on both halves; laid edge to edge one sees both parts of it.
  const by = new Map<string, { mark: Mark; at: SeenSign }>();
  for (const id of finds)
    for (const s of t.ruins.signs(t.ruins.find(id)!)) {
      const mark = markOf(t, id, s);
      const old = by.get(mark.key);
      if (!old) by.set(mark.key, { mark, at: s });
      else {
        const legible = Math.min(1, old.mark.legible + mark.legible);
        const better = mark.legible > old.mark.legible ? mark : old.mark;
        const glyph = legible >= CLEAR ? s.glyph : { width: s.glyph.width, strokes: s.glyph.strokes.filter((x) => old.mark.glyph.strokes.includes(x) || mark.glyph.strokes.includes(x)) };
        by.set(mark.key, { at: old.at, mark: { ...better, legible, glyph } });
      }
    }
  const all = [...by.values()].sort((a, b) => a.at.version - b.at.version || a.at.line - b.at.line || a.at.nth - b.at.nth);
  return [...new Set(all.map((x) => x.at.version))].map((version) => {
    const mine = all.filter((x) => x.at.version === version);
    const upright = columns(mine.map((x) => x.at));
    return { version, upright, rows: rowsOf(mine, upright) };
  });
}

/** Everything on the desk that is made of clay and stone: pieces with their drawings, and where each drawing comes from. */
export interface Drawings {
  pieces: Piece[];
  specimens: Specimen[];
  origins: Origin[];
  /** Joined pieces, each under the lowest of its numbers. */
  groups: number[][];
}

export class Drawer {
  private readonly cache = new Lru<string, Panel[]>(600);
  private readonly drawn = new Set<FindId>();
  constructor(private readonly t: Table) {}

  private panels(finds: readonly FindId[]): Panel[] {
    return this.cache.getOrCompute(finds.join(), () => panels(this.t, finds));
  }

  /** Draws one of these pieces that is not drawn yet, if there is one. */
  ahead(finds: readonly FindId[]): boolean {
    const next = finds.find((id) => !this.drawn.has(id));
    if (next === undefined) return false;
    this.drawn.add(next);
    this.panels([next]);
    return true;
  }

  /**
   * The first `count` pieces. Numbers of drawings are given piece by piece as they came, so they never change; when two pieces are
   * joined, a sign on the break keeps one of its two numbers and the other is no longer on any line.
   */
  draw(s: State, count: number, joins: readonly (readonly [number, number])[]): Drawings {
    const numbers = new Map<string, SpecimenId>();
    const specimens: Specimen[] = [];
    const origins: Origin[] = [];
    for (let p = 0; p < count; p++) {
      const { find } = s.pieces[p]!;
      for (const { rows } of this.panels([find]))
        for (const row of rows)
          for (const m of row) {
            numbers.set(`${p}:${m.key}`, specimens.length);
            origins.push({ find, version: m.version, token: m.token });
            specimens.push({ id: specimens.length, piece: p, block: -1, line: -1, place: -1, glyph: EMPTY, legibility: 0, box: { x0: 0, y0: 0, x1: 0, y1: 0 } });
          }
    }
    const groups = grouped(count, joins);
    const pieces: Piece[] = Array.from({ length: count }, (_, id) => ({ id, mound: s.pieces[id]!.mound, layer: 0, support: this.t.ruins.find(s.pieces[id]!.find)!.support, blocks: [] }));
    for (const group of groups) {
      const head = pieces[group[0]!]!;
      this.panels(group.map((p) => s.pieces[p]!.find)).forEach(({ upright, rows }, block) => {
        const sizes = rows.flat().map((m) => m.size).sort((a, b) => a - b);
        const unit = sizes[sizes.length >> 1] ?? 1;
        const lines: Block['lines'] = rows.map((row, line) =>
          row.map((m, place) => {
            const id = group.map((p) => numbers.get(`${p}:${m.key}`)).find((x) => x !== undefined)!;
            specimens[id] = { id, piece: head.id, block, line, place, glyph: m.glyph, legibility: m.legible, box: { x0: m.box.x0 / unit, y0: m.box.y0 / unit, x1: m.box.x1 / unit, y1: m.box.y1 / unit } };
            return id;
          }),
        );
        head.blocks.push({ upright, lines });
      });
    }
    return { pieces, specimens, origins, groups };
  }

  /** Whether the edges of two pieces fit: how many points of their outlines are the same points. */
  fits(a: FindId, b: FindId): number {
    const { ruins } = this.t;
    const [p, q] = [ruins.find(a)!, ruins.find(b)!];
    if (p.doc !== q.doc || p.id === q.id) return 0;
    const own = new Set<string>();
    for (let i = 0; i < p.outline.length; i += 2) own.add(`${p.outline[i]},${p.outline[i + 1]}`);
    let n = 0;
    for (let i = 0; i < q.outline.length; i += 2) if (own.has(`${q.outline[i]},${q.outline[i + 1]}`)) n++;
    return n;
  }
}

function grouped(count: number, joins: readonly (readonly [number, number])[]): number[][] {
  const head = Array.from({ length: count }, (_, i) => i);
  const find = (x: number): number => (head[x] === x ? x : (head[x] = find(head[x]!)));
  for (const [a, b] of joins) {
    const [p, q] = [find(a), find(b)];
    head[Math.max(p, q)] = Math.min(p, q);
  }
  const out = new Map<number, number[]>();
  for (let i = 0; i < count; i++) (out.get(find(i)) ?? out.set(find(i), []).get(find(i))!).push(i);
  return [...out.values()];
}

/** Drawings, words and places together: what the desk works with. */
export function evidenceOf(t: Table, s: State, d: Drawings): Evidence {
  const layerOf = (p: number): number => {
    const { context, mound } = s.pieces[p]!;
    return context < 0 ? 0 : Math.max(0, s.order[mound]!.indexOf(s.contexts[context]!.layer));
  };
  const mounds: Mound[] = t.mounds.map((m) => ({ id: m.id, name: m.name, far: t.mounds.map((o) => Math.round(t.assay.km(o.site, t.world.history.settlements[m.site]!.cell))) }));
  const sources: Source[] = s.sources.map(({ kind, title }, id) => ({ id, kind, title }));
  const words: KnownWord[] = s.words.map(({ source, form, means }, id) => ({ id, source, form, means }));
  const rhymes = rhymesOf(s);
  return { pieces: d.pieces.map((p) => ({ ...p, layer: layerOf(p.id) })), specimens: d.specimens, mounds, sources, words, ...(rhymes.length > 0 ? { rhymes } : {}) };
}
