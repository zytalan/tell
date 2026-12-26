/**
 * What a player with some sense has on the desk after so many years, with the truth beside it: the automatic player of
 * `src/game/auto.ts` digs, visits and unpacks, and at the end of each winter everything is put aside. For the experiments of
 * the desk. The copies in `out/cache` do not follow changes of the code, so that one measures the desk and not the world:
 * `--fresh` plays again.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { deserialize, serialize } from 'node:v8';
import type { Evidence, SignList, TextWord } from '../src/desk/index.ts';
import { Truth, type Secret } from '../src/desk/truth.ts';
import { play } from '../src/game/auto.ts';
import { Expedition } from '../src/game/index.ts';
import type { Genre } from '../src/text/types.ts';
import type { WordToken } from '../src/tongue/types.ts';
import { loadTable } from './game.ts';

export interface Kept {
  evidence: Evidence;
  signs: SignList;
  truth: Truth;
  /** Per piece and block. */
  genres: Genre[][];
}

/** `DESKS` names another set of them, so that desks of two states of the world can be kept side by side. */
const FOLDER = join(import.meta.dirname, '..', 'out', 'cache', process.env.DESKS ?? 'desks');
const LAST = 8;

/** The desk at the end of the winter of a year (1 to 8). */
export function playerDesk(seed: string, year: number, fresh = false): Kept {
  const file = (y: number): string => join(FOLDER, `${seed}-${y}.bin`);
  if (fresh || !existsSync(file(year))) {
    mkdirSync(FOLDER, { recursive: true });
    playOn(seed, (y, kept) => writeFileSync(file(y), serialize(kept)));
  }
  const { evidence, signs, secret, genres } = deserialize(readFileSync(file(year))) as { evidence: Evidence; signs: SignList; secret: Secret; genres: Genre[][] };
  return { evidence, signs, truth: new Truth(secret), genres };
}

function playOn(seed: string, keep: (year: number, x: { evidence: Evidence; signs: SignList; secret: Secret; genres: Genre[][] }) => void): void {
  const t = loadTable(seed);
  const { corpus, world, ruins } = t;
  const now = world.history.options.presentYear;
  const { actions } = play(t, { years: LAST, quick: true }).save();
  const g = new Expedition(t);
  let last = 0;
  for (const a of actions) {
    g.do(a);
    const { year, season } = g.view;
    if (season !== 'spring' || year <= last || year > LAST) continue;
    last = year;
    // The game shows nobody where a drawing comes from; for measuring one has to look behind it.
    const s = g['state'];
    const d = g['cabinet'].at(s);
    const { origins } = d.drawings;
    const texts = d.evidence.pieces.map((p) => p.blocks.map((b) => {
      const { find, version } = origins[b.lines.flat()[0]!]!;
      const doc = corpus.doc(ruins.find(find)!.doc);
      const v = doc.versions[version]!;
      return { genre: doc.plan.genre, doc: ruins.find(find)!.doc, lect: v.lect, script: v.script, year: doc.plan.year, words: v.words, ltr: true };
    }));
    const sources = s.sources.map((x) => {
      if (x.kind === 'speaker') return { lect: t.assay.mine, year: now };
      const again = /same hand as notebook (\d+)/.exec(x.title);
      const n = t.chosen.notebooks[again ? Number(again[1]) - 1 : x.notebook]!;
      return { lect: n.lect, year: n.year };
    });
    const secret: Secret = {
      sign: origins.map((x) => x.token.sign), reading: origins.map((x) => x.token.reading), word: origins.map((x) => x.token.word),
      blocks: texts.map((p) => p.map(({ genre: _, ...b }) => b)),
      known: s.words.map((w) => { const { lect, year: y } = sources[w.source]!; return world.tongues.speech(lect, y).word(w.means); }),
      sources, mounds: t.mounds.map((m) => m.site),
    };
    keep(year, { evidence: d.evidence, signs: d.signs, secret, genres: texts.map((p) => p.map((b) => b.genre)) });
  }
}

/** The word of the document that a word of the desk is, or most of it. */
export function tokenOf(k: { evidence: Evidence; truth: Truth }, w: TextWord): { token: WordToken; lect: number; year: number; script: number; share: number } | undefined {
  const s = k.truth.open();
  const votes = new Map<number, number>();
  for (const id of w.signs) if (s.word[id]! >= 0) votes.set(s.word[id]!, (votes.get(s.word[id]!) ?? 0) + 1);
  const best = [...votes].sort((a, b) => b[1] - a[1] || a[0] - b[0])[0];
  const at = k.evidence.specimens[w.signs[0]!]!;
  const block = s.blocks[at.piece]?.[at.block];
  if (!best || !block) return undefined;
  return { token: block.words[best[0]]!, lect: block.lect, year: block.year, script: block.script, share: best[1] / w.signs.length };
}
