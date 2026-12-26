/**
 * The piece in the hand: where its signs stand, what was hacked out, and what can still be made out. The whole object is laid
 * out once from its text, and every piece of it uses the same layout, so that a line broken in two goes on in the other half.
 */
import { clamp, clamp01, dpow, Lru, Rng } from '../kernel/index.ts';
import { setLines, type Placed, type Setting } from '../script/layout.ts';
import type { Scripts, SignToken, Tool } from '../script/types.ts';
import type { Corpus, Doc, DocId, Support } from '../text/types.ts';
import { bodyOf, USUAL } from '../view/tablet/body.ts';
import { MATTER } from '../view/tablet/fabric.ts';
import { seedOf } from '../view/tablet/field.ts';
import type { Fabric as Stuff, Mark, ObjectSpec, Rule, Scar } from '../view/tablet/types.ts';
import { lossAt, unitOf, wearAt } from '../view/tablet/weather.ts';
import { FIELD, within } from './pieces.ts';
import type { Find, SeenSign } from './types.ts';

/** The largest a thing of a kind is made, in millimetres, and how much smaller than usual the signs may get to stay on it. */
const LARGEST: Record<Support, readonly [number, number]> = {
  tablet: [190, 290], cylinder: [240, 140], potsherd: [170, 150], vessel: [330, 390], stela: [950, 2100], wall: [1900, 900], rock: [2400, 1700], statue: [520, 700], seal: [30, 26], bronze: [330, 280], lead: [190, 150], bone: [260, 170], wood: [340, 160], papyrus: [640, 330], skin: [420, 520], leaf: [420, 62], coin: [27, 27], ring: [31, 23],
};
const SMALLEST = 0.42;
/** Lines are ruled where people rule them. */
const RULED: Partial<Record<Support, number>> = { tablet: 0.16, cylinder: 0.12, stela: 0.7, statue: 0.5 };

interface Whole {
  width: number;
  height: number;
  marks: Mark[];
  rules: Rule[];
  /** What each mark is: the sign as laid out, and the version it belongs to. */
  signs: { version: number; line: number; nth: number; at: Placed }[];
}

/** A sign with its place in the text, which it keeps when a line is shared out over two rows. */
interface Spot {
  token: SignToken;
  line: number;
  nth: number;
}

/** One version of the text as it stands on the object. */
interface Block {
  version: number;
  tool: Tool;
  rows: Spot[][];
  set: Setting;
}

type Room = readonly [width: number, height: number];

/** Space between two versions, in heights of a line. */
const GAP = 0.9;

export class ObjectMaker {
  private readonly wholes = new Lru<DocId, Whole>(60);

  constructor(
    private readonly corpus: Corpus,
    private readonly scripts: Scripts,
  ) {}

  spec(find: Find): ObjectSpec {
    const whole = this.whole(find.doc);
    const spec: ObjectSpec = {
      support: find.support,
      // The same for all pieces of one object, so that the grain of the clay runs on from one to the other, and nothing else.
      seed: Rng.of('piece of', find.doc).u32().toString(36),
      width: whole.width,
      height: whole.height,
      outline: find.outline,
      marks: whole.marks,
      wear: find.wear,
      scars: [...find.scars, ...this.struckOut(find, whole)],
    };
    if (whole.rules.length > 0) spec.rules = whole.rules;
    return spec;
  }

  signs(find: Find): SeenSign[] {
    const spec = this.spec(find);
    const whole = this.whole(find.doc);
    const { fabric } = bodyOf(spec);
    // The same patches of wear as on the rendered object.
    const seed = seedOf(Rng.of('object', spec.seed), 'wear');
    const short = Math.min(spec.width, spec.height);
    const out: SeenSign[] = [];
    whole.signs.forEach(({ version, line, nth, at }, k) => {
      const mark = whole.marks[k]!;
      const w = mark.glyph.width * mark.size;
      // Nine points of the box: how many are on this piece, and what the years have left of the strokes there.
      let left = 0;
      let on = 0;
      for (let j = 0; j < 3; j++)
        for (let i = 0; i < 3; i++) {
          const x = mark.x + w * (0.18 + 0.32 * i);
          const y = mark.y + mark.size * (0.18 + 0.32 * j);
          if (!within(spec.outline, x / spec.width, y / spec.height)) continue;
          on++;
          left += remains(spec, fabric, mark, x, y, seed, short);
        }
      if (on === 0) return;
      out.push({ version, line, nth, token: at.token, glyph: at.glyph, x: mark.x, y: mark.y, size: mark.size, legible: clamp01(left / 9) });
    });
    return out;
  }

  private whole(id: DocId): Whole {
    return this.wholes.getOrCompute(id, () => this.layOut(this.corpus.doc(id)));
  }

  private block(doc: Doc, version: number, rows: Spot[][]): Block {
    const { plan } = doc;
    const { script, tool } = doc.versions[version]!;
    const rng = Rng.of('doc', plan.id, version);
    return { version, tool, rows, set: setLines(rows.map((r) => r.map((x) => x.token)), this.scripts.scripts[script]!, this.scripts, plan.year, { tool, scribe: plan.scribe, rng }) };
  }

  /** Versions of a text stand one below the other. The object is as large as the text needs, within what can be handled. */
  private layOut(doc: Doc): Whole {
    const { plan } = doc;
    const { support } = plan;
    const usual = USUAL[support];
    const [fx0, fy0, fx1, fy1] = FIELD[support];
    const [mw, mh] = LARGEST[support];
    // What there is room for, in heights of a sign of the usual size.
    const room: Room = [(mw * (fx1 - fx0)) / usual.sign, (mh * (fy1 - fy0)) / usual.sign];
    let blocks = doc.versions.map((v, version) => this.block(doc, version, v.lines.map((l, line) => l.map((token, nth) => ({ token, line, nth })))));
    if (fits(blocks, room) < 0.8) {
      const again = doc.versions.map((_, version) => this.block(doc, version, runOn(blocks, version, room)));
      if (fits(again, room) > fits(blocks, room) * 1.1) blocks = again;
    }
    const [wide, tall] = extent(blocks);
    const sign = Math.max(usual.sign * SMALLEST, Math.min(usual.sign, (mw * (fx1 - fx0)) / wide, (mh * (fy1 - fy0)) / tall));
    // Long texts on small things run to the edge and beyond the usual size: then the thing is larger, as it was.
    const width = Math.max(usual.width * 0.62, (wide * sign) / (fx1 - fx0));
    const height = Math.max(usual.height * (support === 'leaf' || support === 'wood' ? 0.85 : 0.5), (tall * sign) / (fy1 - fy0));
    const marks: Mark[] = [];
    const signs: Whole['signs'] = [];
    const rules: Rule[] = [];
    // A few words stand in the middle of a big stone; a letter begins at the top of its sheet.
    const spareX = width * (fx1 - fx0) - wide * sign;
    const spareY = height * (fy1 - fy0) - tall * sign;
    const middle = support === 'seal' || support === 'coin' || support === 'ring' || support === 'vessel' || support === 'statue' || support === 'potsherd' || support === 'rock';
    let y0 = height * fy0 + spareY * (middle ? 0.5 : 0.12);
    const groove = RULED[support];
    for (const b of blocks) {
      const x0 = width * fx0 + spareX * (middle ? 0.5 : 0.1) + (middle ? ((wide - b.set.width) * sign) / 2 : 0);
      for (const at of b.set.signs) {
        marks.push({ glyph: at.glyph, x: x0 + at.x * sign, y: y0 + at.y * sign, size: at.size * sign, angle: 0, tool: b.tool, depth: depthOf(support, sign) });
        const { line, nth } = b.rows[at.line]![at.nth]!;
        signs.push({ version: b.version, line, nth, at });
      }
      if (groove) {
        const foot = new Map<number, number>();
        const head = new Map<number, number>();
        for (const at of b.set.signs) {
          const [lo, hi] = b.set.upright ? [at.x, at.x + at.glyph.width * at.size] : [at.y, at.y + at.size];
          foot.set(at.line, Math.max(foot.get(at.line) ?? -1e9, hi));
          head.set(at.line, Math.min(head.get(at.line) ?? 1e9, lo));
        }
        const order = [...foot.keys()].sort((p, q) => head.get(p)! - head.get(q)!);
        for (let i = 0; i + 1 < order.length; i++) {
          const v = ((foot.get(order[i]!)! + head.get(order[i + 1]!)!) / 2) * sign;
          rules.push(b.set.upright ? { x0: x0 + v, y0: y0 - 0.2 * sign, x1: x0 + v, y1: y0 + (b.set.height + 0.2) * sign, depth: groove } : { x0: width * 0.03, y0: y0 + v, x1: width * 0.97, y1: y0 + v, depth: groove });
        }
      }
      y0 += (b.set.height + GAP) * sign;
    }
    return { width, height, marks, rules, signs };
  }

  /** The name of whoever was to be forgotten, hacked out sign by sign where it stood. */
  private struckOut(find: Find, whole: Whole): Scar[] {
    if (find.erased.length === 0) return [];
    const doc = this.corpus.doc(find.doc);
    const out: Scar[] = [];
    const short = Math.min(whole.width, whole.height);
    whole.signs.forEach(({ version, at }, k) => {
      if (at.token.word < 0) return;
      const name = doc.versions[version]!.words[at.token.word]?.name;
      if (name?.t !== 'person' || !find.erased.some((e) => e.person === name.id)) return;
      const m = whole.marks[k]!;
      const w = m.glyph.width * m.size;
      const r = Math.max(w, m.size) * 0.56;
      out.push({ x: (m.x + w / 2) / whole.width, y: (m.y + m.size / 2) / whole.height, r: r / short, severity: 0.9, cause: 'chisel' });
    });
    return out;
  }
}

const extent = (blocks: readonly Block[]): Room => [Math.max(1, ...blocks.map((b) => b.set.width)), Math.max(1, blocks.reduce((a, b) => a + b.set.height + GAP, -GAP))];

/** How large the signs can be, 1 for the usual size. */
function fits(blocks: readonly Block[], [w, h]: Room): number {
  const [wide, tall] = extent(blocks);
  return Math.min(1, w / wide, h / tall);
}

/**
 * Rows that suit the shape of the object, for a text that would not fit on it line by line: whoever is short of room writes
 * on without a break. Words stay whole unless they are as long as a row.
 */
function runOn(blocks: readonly Block[], version: number, [w, h]: Room): Spot[][] {
  const b = blocks[version]!;
  const { rows, set } = b;
  const run = (x: Block): number => x.set.signs.reduce((a, at) => a + (x.set.upright ? at.size : at.glyph.width * at.size), 0) * 1.12;
  const all = blocks.reduce((a, x) => a + run(x), 0);
  const mine = run(b);
  const pitch = (set.upright ? set.width : set.height) / Math.max(1, rows.length) + 0.1;
  const length = Math.max(3, Math.sqrt(set.upright ? (pitch * mine * h * (mine / all)) / w : (pitch * all * w) / h));
  const signs = rows.flat();
  const step = mine / Math.max(1, signs.length);
  const out: Spot[][] = [[]];
  let at = 0;
  for (let i = 0; i < signs.length; ) {
    let j = i + 1;
    while (j < signs.length && signs[j]!.token.word === signs[i]!.token.word && signs[j]!.line === signs[i]!.line && (j - i) * step < length * 0.6) j++;
    if (at > 0 && at + (j - i) * step > length * 1.04) {
      out.push([]);
      at = 0;
    }
    out.at(-1)!.push(...signs.slice(i, j));
    at += (j - i) * step;
    i = j;
  }
  return out;
}

/** Small signs are cut less deep, though not in proportion. */
const depthOf = (support: Support, sign: number): number => {
  const u = USUAL[support];
  return u.depth * clamp(0.45 + (0.55 * sign) / u.sign, 0.5, 1);
};

// Fitted against `legibility` of rendered finds: how wide a groove is for its depth, from how much of a stroke one begins to
// guess at it, from how much it is clear, and how soon thinned ink can be read again.
const GROOVE = 0.5;
const GUESSED = 0.3;
const CLEAR = 0.85;
const THIN = 0.45;

/** How much of a stroke is left at a place, 0..1: what wear has taken off, and what a scar has taken with it. */
function remains(spec: ObjectSpec, stuff: Stuff, mark: Mark, x: number, y: number, seed: number, short: number): number {
  const edge = Math.min(x, y, spec.width - x, spec.height - y);
  const wear = wearAt(spec, seed, x, y, Math.max(0, edge));
  const ink = mark.tool === 'pen' || mark.tool === 'brush';
  let left: number;
  if (ink) left = clamp01(1.35 - 1.55 * wear);
  else {
    // First the skin goes, then what is left of the grooves runs together: a blur as wide as the renderer's, over a groove
    // that is about as wide as it is deep.
    const unit = unitOf(spec);
    const deep = Math.max(0.05, Math.abs(mark.depth));
    const k = clamp01(wear / Math.max(0.01, spec.wear * 1.45));
    const spread = MATTER[stuff].melt * unit * dpow(Math.min(1.2, spec.wear * 1.25), 1.35) * Math.sqrt(k * k * Math.sqrt(k));
    left = (1 - lossAt(stuff, unit, wear) / deep) / Math.sqrt(1 + (spread * spread) / (GROOVE * GROOVE * deep * deep));
  }
  for (const s of spec.scars) {
    const dx = x - s.x * spec.width;
    const dy = y - s.y * spec.height;
    const d = Math.sqrt(dx * dx + dy * dy) / (s.r * short);
    if (d > 1) continue;
    const bite = s.cause === 'chisel' ? 1.15 : s.cause === 'flake' ? 1.1 : s.cause === 'salt' ? 0.55 : s.cause === 'plough' ? 0.3 : s.cause === 'root' ? 0.15 : 0.08;
    left -= bite * s.severity * clamp01((1 - d) * 4);
  }
  // Fine strokes and the thin ends of strong ones go long before the rest.
  return ink ? dpow(clamp01(left), THIN) : clamp01((left - GUESSED) / (CLEAR - GUESSED));
}
