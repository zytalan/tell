/** The one who still speaks it: portrait, single evenings, whole games. */
import { Rng } from '../../src/kernel/index.ts';
import { makeSpeaker, type Aloud, type Asked, type Evening, type Jotting, type Leavings, type Line, type Person, type Relic, type Scene, type TaughtSign, type When } from '../../src/speaker/index.ts';
import { hand } from '../../src/script/hand.ts';
import type { Glyph } from '../../src/script/types.ts';
import { SAYS } from '../../src/speaker/lines/rhymes.ts';
import { relicsOf, type Legacy } from '../../src/speaker/rhymes.ts';
import { wayOf } from '../../src/speaker/way.ts';
import { bare, scholar } from '../../src/tongue/phon/index.ts';
import { World } from '../../src/world.ts';
import { num, str, type Command } from '../args.ts';
import { loadScripts } from '../scripts.ts';

const WIDTH = 118;

function wrap(text: string, first: string, rest: string): string {
  const out: string[] = [];
  let line = first;
  for (const w of text.split(' ')) {
    if (line.length + w.length + 1 > WIDTH && line.trim() !== '') {
      out.push(line);
      line = rest;
    }
    line += (line === first || line === rest ? '' : ' ') + w;
  }
  out.push(line);
  return out.join('\n');
}

export function show(l: Line): string {
  const text = l.text.replace(/\{(\d+)\}/g, (_, i: string) => l.said![Number(i)]!.map((f) => scholar(f)).join(' '));
  return l.who === 'room' ? wrap(text, '      ', '      ') : l.who === 'you' ? wrap(text, '    > ', '      ') : wrap(text, '  ', '    ');
}

const notebook = (book: readonly Jotting[]): string => wrap(book.map((j) => `${j.written}${j.margin ? ` [${j.margin}]` : ''} (${scholar(j.form)} ${j.concept}${j.fresh ? ', new' : ''})`).join('  '), '  | ', '  | ');

const page = (s: Scene, truth: boolean): string => scene(s, truth) + (s.told.book ? `\n\n${notebook(s.told.book)}` : '');

export const scene = (s: Scene, truth: boolean): string => s.lines.map((l, i) => [show(l), ...(truth ? (s.truth ?? []).filter((t) => t.line === i).map((t) => `        [${t.text}]`) : [])].join('\n')).join('\n');

export default {
  name: 'speaker',
  summary: 'the last speaker: --seed a [--person 1]; --game 1: every evening [--brief]; --evening words:house | sit | story:0 | sentence:4:not | names:mounds | reading:5900 | write:0 | show:0 | book [--year 2]; --persons 10; --rhymes [--truth]: what has come down to them',
  run(args) {
    const seed = str(args, 'seed', 'a');
    const world = World.of(loadScripts(seed));
    const key = str(args, 'person', '1');
    if ('rhymes' in args) {
      const list = relicsOf(world);
      console.log(list.length === 0 ? 'Nothing has come down.' : list.map((r) => relic(world, r, 'truth' in args)).join('\n\n'));
      return;
    }
    if ('persons' in args) {
      for (let i = 1; i <= num(args, 'persons', 10); i++) console.log(wrap(makeSpeaker(world, String(i)).who.about, '', '') + '\n');
      return;
    }
    const p: Person = makeSpeaker(world, 'game' in args ? str(args, 'game', '1') : key);
    console.log(`${p.who.called}  ${scholar(p.who.name)}, of ${scholar(p.who.home)}\n${wrap(p.who.about, '', '')}\n`);
    const truth = 'truth' in args;
    if ('evening' in args) {
      const asked = str(args, 'evening', 'sit');
      const s = p.evening([], parse(world, p, asked), { year: num(args, 'year', 1), evening: 0 });
      console.log(page(s, truth));
      if (truth && s.told.saw) console.log(`\n${wrap(drawings(world, Number(asked.split(':')[1] ?? 0)).map((d, i) => `${d.is} > ${s.told.saw![i]!.concept ?? 'nothing'}`).join(', '), '  | ', '  | ')}`);
      return;
    }
    if ('game' in args) {
      const past: Evening[] = [];
      for (let year = 1; year <= 7; year++)
        for (let evening = 0; evening < 6; evening++) {
          const when: When = { year, evening };
          if (!p.alive(when)) {
            console.log(`\n--- winter ${year}, evening ${evening + 1}\n`);
            console.log(page(p.passing(past), truth));
            console.log(`\n${contents(p.leavings(past))}`);
            return;
          }
          const asked = parse(world, p, PLAN[(year - 1) * 6 + evening]!);
          console.log(`\n--- winter ${year}, evening ${evening + 1}: ${PLAN[(year - 1) * 6 + evening]}\n`);
          console.log(page(p.evening(past, asked, when), truth));
          past.push({ when, asked });
        }
    }
  },
} satisfies Command;

/** What has come down to the last people without their knowing what it is. With the truth: as it was, and by what way it came. */
function relic(world: World, r: Legacy, truth: boolean): string {
  const line = (l: readonly string[]): string => `    ${l.map((f) => scholar(f)).join(' ')}`;
  const out = [`${{ row: 'The rhyme', count: 'The numbers', door: 'The phrase' }[r.which]}. ${SAYS[r.use]}`, '', ...r.lines.map((l) => line(l.map((b) => b.now)))];
  if (!truth) return out.join('\n');
  out.push('', wrap(`[${wayOf(world, r).join(' ')}]`, '  ', '  '), '', '  As it was:');
  r.breaks.forEach((b, i) => out.push(line(r.whole.slice(b, r.breaks[i + 1] ?? r.whole.length).map((f) => f.was))));
  return out.join('\n');
}

export function contents(box: Leavings): string {
  const out = ['In the box:', ...box.things.map((t) => wrap(t, '- ', '  '))];
  out.push('', wrap(`${box.words.length} words in their hand: ${box.words.map((w) => `${w.written ?? ''} (${scholar(w.form)} ${w.concept})`).join(', ')}`, '', '  '));
  if (box.letter) {
    out.push('', 'And a sheet:');
    box.letter.lines.forEach((l, i) => {
      out.push('', wrap(l.map((s) => `${s.sign ?? '(own)'}${s.gap ? ' |' : ''}`).join(' '), '  ', '  '));
      out.push(`  ${box.letter!.words[i]!.map((w) => scholar(w.form)).join(' ')}`, `  ${box.letter!.en[i]}`);
    });
  }
  return out.join('\n');
}

/** What a sensible visitor asks for. */
export const PLAN = `words:house names:mounds words:kitchen sit story:0 book
  words:river story:1 write:0 words:flock sit reading:5700
  story:2 words:beasts again:row sentence:4 words:gods words:death
  story:3 reading:5900 names:gods show:0 story:0 sentence:32
  story:4 words:counting write:1 again:count sit show:1
  story:5 words:field show:0 sit names:people names:months
  story:6 reading:6000 again:door words:craft sentence:36:not words:heart`.trim().split(/\s+/);

export function parse(world: World, p: Person, s: string): Asked {
  const [t, a, ...more] = s.split(':');
  switch (t) {
    case 'words':
      return { t, topic: a ?? 'house' };
    case 'names':
      return { t, of: (a ?? 'mounds') as 'mounds' };
    case 'story':
      return { t, part: Number(a ?? 0) };
    case 'sentence':
      return { t, sentence: Number(a ?? 0), changes: more as [] };
    case 'reading':
      return { t, lines: aloud(world, p, Number(a ?? 5900)) };
    case 'write':
      return { t, signs: signs(world, Number(a ?? 0)) };
    case 'again':
      return { t, which: (a ?? 'row') as Relic };
    case 'book':
      return { t };
    case 'show':
      return { t, signs: drawings(world, Number(a ?? 0)).map(({ name, glyph }) => ({ name, glyph })) };
    default:
      return { t: 'sit' };
  }
}

/** Something the forefathers of the last people wrote in a year, as somebody reads it who has found most of the values. */
function aloud(world: World, p: Person, year: number): Aloud[][] {
  const { tongues, history: h } = world;
  const rng = Rng.of('cli', 'aloud', year);
  if (p.story.sayings.length === 0) return [];
  return p.story.stock.slice(0, 40).filter((_, i) => rng.fork('take', i).chance(0.14)).slice(0, 4).map((us, i) => {
    const words = tongues.realise(us, tongues.lectOf(h.last, year), year);
    return words.map((w, k): Aloud => {
      const r = rng.fork(i, k);
      const form = bare(w.form);
      const cut = r.chance(0.18) ? 1 + r.int(Math.max(1, form.length - 1)) : 0;
      return cut > 0 ? { form: form.slice(0, cut), gaps: true } : { form, gaps: false };
    });
  });
}

/** Twelve pictures of wares as clerks of all centuries drew them, each by another hand. `is` is what was meant. */
export function drawings(world: World, sheet: number): { name: string; glyph: Glyph; is: string }[] {
  const { scripts } = world;
  const all = scripts.scripts.flatMap((s) =>
    s.signs.flatMap((x) => {
      const r = x.readings.find((q) => q.reading.t === 'goods') ?? x.readings.find((q) => q.reading.t === 'word');
      return r ? [{ s, x, r }] : [];
    }),
  );
  return Rng.of('cli', 'drawings', world.seed, sheet).sample(all, 12).map(({ s, x, r }) => {
    const rng = Rng.of('cli', 'drawings', world.seed, sheet, x.id);
    const last = Math.min(r.to, s.died > 0 ? s.died : 6000, 6000) - 1;
    const year = Math.round(rng.range(r.from, last));
    return { name: `${String.fromCharCode(65 + (s.id % 26))} ${x.id}`, glyph: hand(scripts.glyph(x.id, year), { training: rng.range(0.4, 1), care: rng.range(0.3, 1), hand: `clerk ${sheet}` }, rng), is: r.reading.t === 'goods' || r.reading.t === 'word' ? r.reading.concept : '' };
  });
}

/** Fifteen signs of the script they wrote it in, with the sounds they had: the most common ones first. */
function signs(world: World, lesson: number): TaughtSign[] {
  const { scripts, history: h } = world;
  const year = 5900;
  const script = scripts.scripts.filter((s) => s.born <= year && s.died > year).sort((a, b) => Number(b.comm === h.last) - Number(a.comm === h.last) || a.id - b.id)[0] ?? scripts.scripts[0]!;
  const values = [...scripts.sounds(script.id, script.lect, year, 'learnt')].filter((v) => v.form !== '' && v.form.length <= 2).sort((a, b) => b.weight - a.weight || a.sign - b.sign);
  const once = values.filter((v, i) => values.findIndex((w) => w.sign === v.sign) === i);
  return once.slice(lesson * 15, lesson * 15 + 15).map((v, i) => ({ name: `${String.fromCharCode(65 + (v.sign % 20))} ${lesson * 15 + i + 1}`, glyph: scripts.glyph(v.sign, year), sound: v.form }));
}
