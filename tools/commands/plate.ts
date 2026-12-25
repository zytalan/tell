/**
 * A real document of a real world as everything the object renderer needs, in one file: the first page of the game shows it
 * under the lamp before any world is made.
 */
import { statSync, writeFileSync } from 'node:fs';
import { Rng } from '../../src/kernel/index.ts';
import { setLines } from '../../src/script/layout.ts';
import { makeCorpus } from '../../src/text/corpus.ts';
import { makeWriters, type Support } from '../../src/text/index.ts';
import { USUAL } from '../../src/view/tablet/body.ts';
import type { Mark, ObjectSpec } from '../../src/view/tablet/types.ts';
import { Teller } from '../../src/worker/queries/teller.ts';
import { World } from '../../src/world.ts';
import { num, str, type Command } from '../args.ts';
import { loadScripts } from '../scripts.ts';

export interface TitlePlate {
  spec: ObjectSpec;
  /** Two short lines for the edge of the photograph: what it is, and where and when it was written. */
  what: string;
  where: string;
  english: string[];
}

const CALLED: Partial<Record<Support, string>> = { tablet: 'Clay tablet', potsherd: 'Potsherd', stela: 'Stela', lead: 'Lead sheet', wood: 'Wooden board', bone: 'Bone', papyrus: 'Papyrus', cylinder: 'Clay cylinder' };

/** Share of the width and height of the object that stays free of writing at each side: the shoulders of a tablet lie in shadow under a low lamp. */
const MARGIN = 0.11;
/** How much larger than usual the hand may be: a short text on a tablet that fills the palm. */
const LARGE = 1.35;

export default {
  name: 'plate',
  summary: 'a document as an object for the title page: --seed a --id 7995415 [--wear 0.1] [--out src/ui/title-plate.json]',
  run(args) {
    const seed = str(args, 'seed', 'a');
    const loaded = loadScripts(seed);
    const { planet, history, tongues, scripts } = loaded;
    const corpus = makeCorpus(makeWriters(planet, history), tongues, scripts);
    const doc = corpus.doc(num(args, 'id', 7995415));
    const { plan } = doc;
    const v = doc.versions[0]!;
    const rng = Rng.of('plate', seed, plan.id);
    const set = setLines(v.lines, scripts.scripts[v.script]!, scripts, plan.year, { tool: v.tool, scribe: plan.scribe, rng: rng.fork('hand') });

    // The object is as large as such things usually are; the writing fills it, but the signs stay within what a hand makes.
    const usual = USUAL[plan.support];
    const room = { w: usual.width * (1 - 2 * MARGIN), h: usual.height * (1 - 2 * MARGIN) };
    const sign = Math.min(usual.sign * LARGE, Math.max(usual.sign * 0.62, Math.min(room.w / set.width, room.h / set.height)));
    const width = (set.width * sign) / (1 - 2 * MARGIN);
    const height = (set.height * sign) / (1 - 2 * MARGIN);
    const marks: Mark[] = set.signs.map((s, i) => {
      const r = rng.fork('sign', i);
      return { glyph: s.glyph, x: width * MARGIN + s.x * sign, y: height * MARGIN + s.y * sign, size: s.size * sign, angle: r.gauss(0, 0.9), tool: v.tool, depth: usual.depth * (sign / usual.sign) * r.range(0.86, 1.12) };
    });
    const spec: ObjectSpec = { support: plan.support, seed: `${seed}/${plan.id}`, width, height, outline: [0, 0, 1, 0, 1, 1, 0, 1], marks, wear: num(args, 'wear', 0.1), scars: [] };

    const t = new Teller(World.of(loaded), plan.year);
    const plate: TitlePlate = { spec, what: `${CALLED[plan.support] ?? 'Object'}. ${doc.title}`, where: `${t.town(plan.at).text}, in the year ${plan.year}`, english: doc.english };
    const out = str(args, 'out', 'src/ui/title-plate.json');
    // Hundredths of a millimetre are finer than any hand.
    writeFileSync(out, JSON.stringify(plate, (_, x: unknown) => (typeof x === 'number' && !Number.isInteger(x) ? Math.round(x * 1000) / 1000 : x)));
    console.log(`${plate.what}\n${plate.where}\n${doc.english.map((x) => `  ${x}`).join('\n')}\n${marks.length} signs on ${width.toFixed(0)} x ${height.toFixed(0)} mm, ${out}, ${(statSync(out).size / 1024).toFixed(0)} kB`);
  },
} satisfies Command;
