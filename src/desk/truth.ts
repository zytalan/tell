/**
 * What is really the case, and evidence made straight from the corpus for experiments and tests.
 *
 * `Truth` is a class with a private field, so that nothing else can be passed where it is wanted and it can be passed
 * nowhere else. Nobody who works out readings may import this file; `test/desk.test.ts` sees to that.
 */
import { Rng } from '../kernel/index.ts';
import type { SettlementId } from '../history/types.ts';
import { bounds } from '../script/draw.ts';
import { setLines } from '../script/layout.ts';
import type { Glyph, Reading, Script, ScriptId, Scripts, SignId, Stroke } from '../script/types.ts';
import type { Corpus, DocId } from '../text/types.ts';
import type { ConceptId } from '../history/types.ts';
import type { LectId, LexemeId, Tongues, WordToken } from '../tongue/types.ts';
import type { Block, Evidence, KnownWord, Mound, Piece, Source, Specimen } from './types.ts';

export interface Secret {
  /** Per specimen: the sign, what the scribe meant by it, and the word it helps to write (-1 for marks). */
  sign: SignId[];
  reading: Reading[];
  word: number[];
  /** Per piece and block: where the text comes from. */
  blocks: { doc: DocId; lect: LectId; script: ScriptId; year: number; words: WordToken[]; ltr: boolean }[][];
  /** Per known word: which word it is. */
  known: LexemeId[];
  /** Per source: whose speech it is. */
  sources: { lect: LectId; year: number }[];
  mounds: SettlementId[];
}

export class Truth {
  readonly #secret: Secret;
  constructor(secret: Secret) {
    this.#secret = secret;
  }
  /** For scoring, for tests and for the end of the game. */
  open(): Secret {
    return this.#secret;
  }
}

export interface World {
  tongues: Tongues;
  scripts: Scripts;
  corpus: Corpus;
}

export interface Dig {
  /** Names the chances of this dig. */
  key: string;
  docs: readonly DocId[];
  /** Mounds of the map, in the order of their numbers. Documents from elsewhere must be among them. */
  mounds: readonly SettlementId[];
  /** Share of signs that are gone. */
  loss: number;
  /** The one who still speaks. Tells the names of the mounds. */
  speaker: { lect: LectId; year: number };
  /** Who told which words. */
  told: readonly { kind: Source['kind']; title: string; lect: LectId; year: number; concepts: readonly ConceptId[] }[];
}

const EMPTY: Glyph = { width: 0.6, strokes: [] };

/** What is left of a sign: single strokes go first where the surface is bad. */
function worn(glyph: Glyph, legibility: number, rng: Rng): Glyph {
  if (legibility >= 0.95) return glyph;
  const strokes: Stroke[] = glyph.strokes.filter(() => rng.float() < 0.3 + 0.75 * legibility);
  return { width: glyph.width, strokes };
}

/** Pieces as they come to the desk. Nothing of what is known about them but what can be seen goes into the evidence. */
export function excavate(world: World, dig: Dig): { evidence: Evidence; truth: Truth } {
  const { tongues, scripts, corpus } = world;
  const rng = Rng.of('dig', dig.key);
  const secret: Secret = { sign: [], reading: [], word: [], blocks: [], known: [], sources: [], mounds: [...dig.mounds] };
  const pieces: Piece[] = [];
  const specimens: Specimen[] = [];
  // Shuffled, so that the number of a piece says nothing about it.
  for (const id of rng.fork('order').shuffle([...dig.docs])) {
    const doc = corpus.doc(id);
    const mound = dig.mounds.indexOf(doc.plan.at);
    if (mound < 0) throw new Error(`Document ${id} is not from a mound of this dig`);
    const piece = pieces.length;
    const blocks: Block[] = [];
    secret.blocks.push([]);
    doc.versions.forEach((v, block) => {
      const script = scripts.scripts[v.script] as Script;
      const mine = rng.fork('piece', id, block);
      const set = setLines(v.lines, script, scripts, doc.plan.year, { tool: v.tool, scribe: doc.plan.scribe, rng: mine.fork('hand') });
      const list = set.signs.map((s) => {
        const b = bounds(s.glyph);
        return { s, box: { x0: s.x + b.x0 * s.size, y0: s.y + b.y0 * s.size, x1: s.x + b.x1 * s.size, y1: s.y + b.y1 * s.size }, whole: 1 };
      });
      // Damage comes in patches: a corner gone, a flake, a rubbed place.
      const wear = mine.fork('wear');
      let gone = 0;
      const target = Math.min(list.length * 0.8, list.length * dig.loss * wear.range(0.3, 1.7));
      for (let tries = 0; gone < target && tries < 60; tries++) {
        const at = wear.pick(list).box;
        const r = wear.range(0.8, 2.6);
        for (const x of list) {
          const dx = (x.box.x0 + x.box.x1 - at.x0 - at.x1) / 2, dy = (x.box.y0 + x.box.y1 - at.y0 - at.y1) / 2;
          const d = Math.sqrt(dx * dx + dy * dy) / r;
          const left = d < 0.7 ? 0 : d < 1 ? (d - 0.7) / 0.3 : 1;
          if (left < x.whole) {
            if (x.whole >= 0.4 && left < 0.4) gone++;
            x.whole = left;
          }
        }
      }
      // In the order in which they lie, whatever way they are read.
      const rows = new Map<number, typeof list>();
      for (const x of list) {
        const row = rows.get(x.s.line);
        if (row) row.push(x);
        else rows.set(x.s.line, [x]);
      }
      const along = (x: (typeof list)[number]): number => (set.upright ? x.box.y0 + x.box.y1 : x.box.x0 + x.box.x1) / 2;
      const across = (r: typeof list): number => (set.upright ? r[0]!.s.x : r[0]!.s.y);
      const lines = [...rows.values()].sort((a, b) => across(a) - across(b)).map((row, line) => {
        row.sort((a, b) => along(a) - along(b) || a.s.nth - b.s.nth);
        return row.map((x, place) => {
          const { token } = x.s;
          const sid = specimens.length;
          specimens.push({ id: sid, piece, block, line, place, glyph: x.whole === 0 ? EMPTY : worn(x.s.glyph, x.whole, mine.fork('worn', x.s.line, x.s.nth)), legibility: x.whole, box: x.box });
          secret.sign.push(token.sign);
          secret.reading.push(token.reading);
          secret.word.push(token.word);
          return sid;
        });
      });
      blocks.push({ upright: set.upright, lines });
      const dir = script.direction.filter((d) => d.from <= doc.plan.year).at(-1) ?? script.direction[0]!;
      secret.blocks[piece]!.push({ doc: id, lect: v.lect, script: v.script, year: doc.plan.year, words: v.words, ltr: dir.dir === 'ltr' || dir.dir === 'ttb-ltr' });
    });
    pieces.push({ id: piece, mound, layer: 0, support: doc.plan.support, blocks });
  }
  const mounds: Mound[] = dig.mounds.map((id, i) => ({ id: i, name: tongues.name({ t: 'settlement', id }, dig.speaker.lect, dig.speaker.year).form }));
  const sources: Source[] = [];
  const words: KnownWord[] = [];
  for (const { kind, title, lect, year, concepts } of dig.told) {
    const source = sources.length;
    sources.push({ id: source, kind, title });
    secret.sources.push({ lect, year });
    const speech = tongues.speech(lect, year);
    const seen = new Set<string>();
    for (const means of concepts) {
      const lex = speech.word(means);
      if (lex < 0 || seen.has(means)) continue;
      seen.add(means);
      words.push({ id: words.length, source, form: speech.form(lex), means });
      secret.known.push(lex);
    }
  }
  return { evidence: { pieces, specimens, mounds, sources, words }, truth: new Truth(secret) };
}
