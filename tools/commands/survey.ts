/**
 * A night's work: which worlds are worth offering. Every seed whose country is good enough is played for eight years by the
 * automatic player, and then somebody who has laid the rhyme rightly reads what lies on the desk. What comes of a seed is kept in
 * `out/survey`, so that a survey that was broken off goes on where it stopped, and several can run beside each other.
 */
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { GOOD_ENOUGH } from '../../src/ruin/concession.ts';
import { relicsOf } from '../../src/speaker/index.ts';
import { str, type Command } from '../args.ts';
import { playerDesk } from '../evidence.ts';
import { loadTable } from '../game.ts';
import { mean, readingOf } from '../reading.ts';

const FOLDER = join(import.meta.dirname, '..', '..', 'out', 'survey');
const YEARS = 8;

interface Found {
  seed: string;
  score: number;
  /** What speaks for the country and against it, in the words of the concession. */
  notes?: Record<string, string>;
  mounds?: number;
  /** For how many winters the speaker lives. */
  winters?: number;
  /** Signs of the rhyme when it was a row, and what is left of it. */
  rhyme?: [was: number, now: number];
  desk?: { pieces: number; told: number };
  /** The main script, read with the rhyme rightly laid, or without one where there is nothing to lay it beside. */
  reading?: {
    laid: string;
    /** Words that were told and what words mean, by certainty; and the share of the running words of which the meaning is said with 0.5 and more, rightly and wrongly. */
    words: [right: number, said: number][];
    meanings: [right: number, said: number][];
    right: number;
    wrong: number;
    texts: number;
    fit: number;
    dealt: number[];
  };
  /** Seconds. */
  took?: number;
  fails?: string;
}

function look(seed: string): Found {
  const T = Date.now(), t = loadTable(seed), { concession } = t.chosen;
  const out: Found = { seed, score: concession.score };
  if (concession.score < GOOD_ENOUGH) return out;
  const row = relicsOf(t.world).find((x) => x.which === 'row');
  out.notes = Object.fromEntries(concession.reasons.map((r) => [r.what, r.note]));
  out.mounds = t.mounds.length;
  out.winters = Array.from({ length: 12 }, (_, k) => k + 1).filter((year) => t.speaker.alive({ year, evening: 0 })).length;
  if (row) out.rhyme = [row.whole.length, row.lines.flat().reduce((n, b) => n + b.of.length, 0)];
  const desk = playerDesk(seed, YEARS);
  out.desk = { pieces: desk.evidence.pieces.length, told: desk.evidence.words.length };
  const o = { desk, chains: 3, dealt: 1 }, r = readingOf(seed, YEARS, 'right', o) ?? readingOf(seed, YEARS, 'none', o);
  if (r) out.reading = { laid: r.beats, words: r.words, meanings: r.meanings, right: r.understood[0], wrong: r.understood[1], texts: r.reading.texts.filter((x) => x.sure >= 0.5).length, fit: mean(r.reading.fits), dealt: r.reading.dealt };
  out.took = Math.round((Date.now() - T) / 1000);
  return out;
}

const pc = (x: number): string => `${(100 * x).toFixed(1)} %`;

function line(f: Found): string {
  const head = `${f.seed.padEnd(8)} ${f.score.toFixed(2)}`;
  if (f.fails !== undefined) return `${head}  fails: ${f.fails}`;
  if (!f.desk) return `${head}  not good enough`;
  const { reading: r, rhyme } = f;
  return [
    head, String(f.mounds).padStart(7), String(f.winters).padStart(8), (rhyme ? `${rhyme[1]} of ${rhyme[0]}` : 'none').padStart(10), String(f.desk.pieces).padStart(7), String(f.desk.told).padStart(6),
    (r?.laid || 'none').padStart(10), (r ? r.meanings.map(([a, b]) => `${a}/${b}`).join(' ') : '').padStart(26), (r ? pc(r.right) : '').padStart(8), (r ? pc(r.wrong) : '').padStart(8), (r ? `${r.fit.toFixed(0)} against ${r.dealt.map((x) => x.toFixed(0)).join(' ')}` : '').padStart(18), `${f.took} s`.padStart(8),
  ].join(' ');
}
const HEAD = 'seed     score  mounds  winters      rhyme  pieces   told       laid   right/said from .7 .5 .3 .1 understood wrongly              fit     took';

export default {
  name: 'survey',
  summary: 'plays and reads many worlds, some minutes for each, and keeps what comes of it in out/survey: --seeds a,b,c; --list prints what is there, the best read first',
  run(args) {
    mkdirSync(FOLDER, { recursive: true });
    console.log(HEAD);
    if (args['list'] !== undefined) {
      const all = readdirSync(FOLDER).filter((f) => f.endsWith('.json')).map((f) => JSON.parse(readFileSync(join(FOLDER, f), 'utf8')) as Found);
      for (const f of all.sort((a, b) => (b.reading?.right ?? -1) - (a.reading?.right ?? -1) || b.score - a.score)) console.log(line(f));
      return;
    }
    for (const seed of str(args, 'seeds', 'a').split(',').filter((s) => s !== '')) {
      const file = join(FOLDER, `${seed}.json`);
      let found: Found;
      if (existsSync(file)) found = JSON.parse(readFileSync(file, 'utf8')) as Found;
      else {
        // One world that cannot be made must not end a night's work.
        try { found = look(seed); } catch (e) { found = { seed, score: 0, fails: e instanceof Error ? e.message : String(e) }; }
        writeFileSync(file, `${JSON.stringify(found, null, 1)}\n`);
      }
      console.log(line(found));
    }
  },
} satisfies Command;
