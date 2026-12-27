/**
 * The game as a player meets it: that the same actions give the same game, that it refuses with a reason, that a view holds
 * nothing that nobody has seen, and that what is asked of a rule is so.
 */
import { beforeAll, describe, expect, it } from 'vitest';
import { rowsOf } from '../src/desk/index.ts';
import { words as inWords } from '../src/text/english.ts';
import * as kit from './fixtures/game.ts';
import type { Action, Expedition, Found, Outcome, Table, View } from './fixtures/game.ts';

let t: Table;
let g: Expedition;
/** Everything that was ever shown in this game. */
const shown: unknown[] = [];

beforeAll(() => {
  t = kit.loadTable('a');
  const week = (news: unknown, v: View): void => void shown.push(news, v);
  g = kit.play(t, { years: 3, teams: 1, quick: true, end: true, week });
  shown.push(g.view, g.desk);
}, 240_000);

const ok = (o: Outcome): Extract<Outcome, { ok: true }> => {
  if (!o.ok) throw new Error(o.why);
  return o;
};

/** Walks through plain data; maps and typed arrays too. */
function walk(x: unknown, visit: (value: unknown, key: string, path: string) => void, path = '', key = ''): void {
  visit(x, key, path);
  if (x === null || typeof x !== 'object') return;
  if (ArrayBuffer.isView(x)) return;
  if (x instanceof Map) for (const [k, v] of x) walk(v, visit, `${path}.${String(k)}`, String(k));
  else for (const [k, v] of Object.entries(x)) walk(v, visit, Array.isArray(x) ? `${path}[]` : `${path}.${k}`, k);
}

describe('replay', () => {
  let again: Expedition;
  /** What was done after the last word at the desk: the answers, and a text read aloud. */
  let rest: Action[];

  it('gives the same game for the same actions', () => {
    const save = JSON.parse(JSON.stringify(g.save())) as ReturnType<Expedition['save']>;
    expect(JSON.stringify(save).length).toBeLessThan(40_000);
    // All but the last word: once the digging is over nothing is written into the notebook any more.
    const last = save.actions.findIndex((a) => a.t === 'finish');
    again = new kit.Expedition(t, save.actions.slice(0, last));
    rest = save.actions.slice(last);
    expect(again.lost).toBe(0);
    expect(again.desk).toEqual(g.desk);
  }, 60_000);

  it('takes back what was done at the desk and nothing else', () => {
    const type = again.desk.signs.types.find((s) => s.members.length > 2)!.id;
    const [desk, view] = [again.desk, again.view];
    ok(again.do({ t: 'value', type, value: { t: 'sound', form: 'ta' } }));
    expect(again.desk.values.find((v) => v.type === type)?.value).toEqual({ t: 'sound', form: 'ta' });
    ok(again.undo());
    expect(again.desk).toEqual(desk);
    expect(again.view).toEqual(view);
  }, 60_000);

  it('lets a value hold for a sign and for the one that lies beside it', () => {
    const desk = again.desk;
    const { types } = desk.signs;
    const valueOf = (type: number): unknown => again.desk.values.find((v) => v.type === type)?.value;
    const [a, a2] = types.filter((x) => x.members.length > 2 && x.script === types.find((y) => y.members.length > 2)!.script).map((x) => x.id) as [number, number];
    const b = types.find((x) => x.members.length > 0 && x.script !== types[a]!.script)!.id;
    const [ta, ku] = [{ t: 'sound', form: 'ta' }, { t: 'sound', form: 'ku' }] as const;
    const refused = again.do({ t: 'pair', pairs: [[a, a2]] });
    expect(refused.ok).toBe(false);
    ok(again.do({ t: 'value', type: a, value: ta }));
    ok(again.do({ t: 'pair', pairs: [[a, b]] }));
    expect(again.desk.pairs).toContainEqual([a, b]);
    expect([valueOf(a), valueOf(b)]).toEqual([ta, ta]);
    // What is written beside one stands beside the other, whichever of them it was.
    ok(again.do({ t: 'value', type: b, value: ku }));
    expect([valueOf(a), valueOf(b)]).toEqual([ku, ku]);
    ok(again.do({ t: 'unpair', type: b }));
    expect([valueOf(a), valueOf(b)]).toEqual([ku, ku]);
    ok(again.do({ t: 'value', type: b, value: ta }));
    expect([valueOf(a), valueOf(b)]).toEqual([ku, ta]);
    for (let i = 0; i < 5; i++) ok(again.undo());
    expect(again.desk).toEqual(desk);
  }, 60_000);

  it('ends as it ended', () => {
    for (const a of rest) ok(again.do(a));
    expect(again.view).toEqual(g.view);
    expect(again.undo().ok).toBe(false);
  }, 60_000);
});

describe('what the student finds', () => {
  it('stands in pencil, gives way to what they find later, and is no witness for itself', () => {
    const play = new kit.Expedition(t);
    for (const a of g.save().actions) if (play.view.season !== 'autumn') ok(play.do(a));
    const { script, texts } = play.desk.scripts.reduce((a, b) => (b.texts.length > a.texts.length ? b : a));
    const words = [...new Set(texts.flatMap((x) => x.words.filter((w) => w.types.length > 1 && w.types.every((y) => y >= 0)).map((w) => w.types.join('-'))))];
    const [a, b] = words as [string, string], [one, two] = [...new Set(words.flatMap((w) => w.split('-').map(Number)))] as [number, number];
    const night = (found: Pick<Found, 'values' | 'equations' | 'meanings'>): void => {
      ok(play.do({ t: 'student', task: 'try', script, found: { ...found, sure: 0.5 } }));
      ok(play.do({ t: 'jot', report: play.view.student.done.at(-1)!.id }));
    };
    const given = (): number => play.night({ script }).board!.given?.length ?? 0;
    night({ values: [[one, 'ta', 0.9], [two, 'ku', 0.4]], equations: [{ word: a, known: 0, sure: 0.8 }], meanings: [{ word: b, means: 'sheep', sure: 0.7 }] });
    expect(play.desk.values).toEqual([{ type: one, value: { t: 'sound', form: 'ta' }, hand: 'pencil' }]);
    expect(play.desk.equations).toEqual([{ word: a, known: 0, hand: 'pencil' }]);
    expect(play.desk.meanings).toEqual([{ word: b, means: 'sheep', hand: 'pencil' }]);
    // The next night does not begin with what they thought in this one, unless somebody has gone over it in ink.
    expect(given()).toBe(0);
    ok(play.do({ t: 'value', type: one, value: { t: 'sound', form: 'ta' }, hand: 'ink' }));
    expect(given()).toBe(1);
    night({ values: [[two, 'mi', 0.9]], equations: [{ word: b, known: 1, sure: 0.6 }] });
    expect(play.desk.values.map((v) => [v.type, v.hand])).toEqual([[one, 'ink'], [two, 'pencil']]);
    expect(play.desk.equations).toEqual([{ word: b, known: 1, hand: 'pencil' }]);
    expect(play.desk.meanings).toEqual([]);
  }, 60_000);
});

describe('what comes up by itself', () => {
  const beats = (r: { lines: readonly (readonly unknown[])[] }): number => r.lines.reduce((n, l) => n + l.length, 0);

  it('stays on the table as fully as it was heard, and the student has it too', () => {
    const { speaker } = g.view;
    const heard = speaker.evenings.flatMap((e) => (e.scene.told.rhymes ?? []).map((r) => ({ ...r, asked: e.asked.t })));
    expect(heard.length).toBeGreaterThan(0);
    for (const r of speaker.rhymes!) {
      const mine = heard.filter((x) => x.which === r.which);
      expect(beats(r)).toBe(Math.max(...mine.map(beats)));
      // It came up once before anybody could ask for it.
      expect(mine[0]!.asked).not.toBe('again');
    }
    expect(new Set(speaker.rhymes!.map((r) => r.which))).toEqual(new Set(heard.map((r) => r.which)));
    expect(g.desk.evidence.rhymes).toEqual(speaker.rhymes);
  });

  it('is told at the end from the first mouth to the last, also what was never heard', () => {
    const all = g.reveal().rhymes!;
    expect(all.length).toBeGreaterThanOrEqual(g.view.speaker.rhymes!.length);
    for (const r of all) {
      expect(r.heard).toEqual(g.view.speaker.rhymes!.find((x) => x.which === r.which)?.lines);
      expect(r.way.length).toBeGreaterThan(2);
      for (const line of r.way) expect(line).toMatch(/^[A-Z].*[.]"?$/);
      expect(beats({ lines: r.was })).toBeGreaterThanOrEqual(beats({ lines: r.now }));
    }
  });
});

describe('layers', () => {
  it('lie in one order on the whole mound, and in every pit as the pit shows them', () => {
    let seen = 0;
    for (const x of shown) {
      const v = x as View;
      if (!v.mounds) continue;
      for (const m of v.mounds)
        for (const pit of m.pits) {
          const places = pit.contexts.map((c) => m.layers.indexOf(v.contexts[c]!.layer));
          expect(places.every((at, i) => at >= 0 && (i === 0 || at > places[i - 1]!)), `mound ${m.no}, square ${pit.square}: ${places.join(' ')}`).toBe(true);
          seen += places.length;
        }
    }
    expect(seen).toBeGreaterThan(300);
  });
});

describe('refusals', () => {
  it('say in a sentence why, and change nothing', () => {
    const x = new kit.Expedition(t);
    const before = JSON.stringify(x.view);
    const tries: Action[] = [
      { t: 'evening', asked: { t: 'sit' } },
      { t: 'pair', pairs: [[0, 1]] },
      { t: 'publish', what: { t: 'answer', question: 0, option: 0, sure: 1 } },
      { t: 'finish' },
      { t: 'close' },
      { t: 'answer', question: 0, chances: [1] },
      { t: 'student', task: 'counts', script: 0 },
      { t: 'down', team: 0, to: { t: 'ground' } },
      { t: 'send', team: 9, mound: 0, how: 'walk' },
      { t: 'send', team: 0, mound: 0, how: 'square', square: 1e6 },
      { t: 'send', team: 0, mound: 99, how: 'walk' },
      { t: 'value', type: 3, value: { t: 'divider' } },
      { t: 'join', a: 0, b: 1 },
    ];
    for (const a of tries) {
      const r = x.do(a);
      expect(r.ok, JSON.stringify(a)).toBe(false);
      if (!r.ok) expect(r.why).toMatch(/^[A-Z].*\.$/);
    }
    expect(JSON.stringify(x.view)).toBe(before);
  });
});

describe('the letters', () => {
  it('hold no number and no name that is not so', () => {
    const v = g.view;
    const mine = v.letters.filter((l) => l.from === 'institute');
    expect(mine.length).toBe(3);
    expect(mine.at(-1)!.text.some((x) => x.text.includes(`${kit.inFigures(v.pieces.length)} inscribed pieces`))).toBe(true);
    for (const l of mine) {
      const n = v.pieces.filter((p) => p.year === l.year).length;
      expect(l.text[0]!.text).toContain(n === 0 ? 'no inscribed pieces' : n === 1 ? 'one inscribed piece' : `${kit.inFigures(n)} inscribed pieces`);
      // The last letter closes the account, and nobody wires any more.
      const wire = l.text.find((x) => x.text.startsWith('Your foreman'));
      if (!wire) {
        expect(l).toBe(mine.at(-1));
        continue;
      }
      const sent = /telegraphed: ([^.]*)\./.exec(wire.text)![1]!;
      expect(wire.text.toLowerCase()).toContain(`${inWords(sent.split(' ').length)} words`);
      // He names mounds on which the water came down in the winter that has just gone by.
      for (const name of wire.said ?? []) expect(t.mounds.some((m) => m.name === name && kit.cloudburst(t, m, l.year + 1))).toBe(true);
    }
    // What he sends when nobody pays for it any more: how many mounds they have left alone.
    const shut = v.mounds.filter((m) => m.pits.length === 0).length;
    const last = mine.at(-1)!.text.map((x) => x.text).join(' ');
    expect(last).toContain(shut === 0 ? 'NO MOUND LEFT' : shut === 1 ? 'ONE MOUND WE NEVER TOUCHED' : `${inWords(shut).toUpperCase()} MOUNDS WE NEVER TOUCHED`);
  });
});

describe('the student', () => {
  it('says of pupils only what can be counted', () => {
    const { actions } = g.save();
    const x = new kit.Expedition(t, actions.slice(0, actions.findLastIndex((a) => a.t === 'student')));
    let told = 0;
    for (const { script } of x.desk.scripts) {
      if (!x.do({ t: 'student', task: 'counts', script }).ok) continue;
      const on = new Set(rowsOf(x.desk.evidence, x.desk.scripts.find((s) => s.script === script)!.texts, script)[0]?.from.map((f) => f.piece)).size;
      const said = x.view.student.done.at(-1)!.why.find((w) => w.includes('hardly one of them twice'));
      expect(said === undefined).toBe(on < 2);
      if (said) expect(said).toContain(`on ${on} pieces`);
      told++;
    }
    expect(told).toBeGreaterThan(0);
  });
});

describe('the rains', () => {
  it('lay bare what lies a hand under the turf, and nothing before the first of them', () => {
    const bare = g.view.pieces.filter((p) => p.context === undefined);
    expect(bare.length).toBeGreaterThan(5);
    for (const p of bare) expect(p.depth).toBeLessThanOrEqual(p.year === 1 ? kit.rules.ON_THE_SURFACE : kit.rules.GULLY_DEEP[1]);
  });
});

describe('what nobody can know', () => {
  /** Words that are only used inside the simulation. A key of a view that is called so holds what it should not. */
  const FORBIDDEN = /^(doc|docs|stratum|strata|lect|comm|polity|event|events|person|token|tokens|truth|truly|answer|answers|deity|settlement|site|sites|born|died|find|finds|origin|origins|reading\w*|concept|seed32|habits|heard|commId|lectId|witness\w*|ways|k)$/;
  /** Where a word of that list means something the player has. */
  const MEANT = /\.asked\.|\.may\.|errands|letters\[\]\.reading|\.told\.(words|within|heard|book|saw)|\.leavings\./;

  it('is not in any view, nor in the news', () => {
    const bad = new Set<string>();
    for (const x of shown) walk(x, (_, key, path) => {
      if (FORBIDDEN.test(key) && !MEANT.test(`${path}.`)) bad.add(path);
    });
    expect([...bad]).toEqual([]);
  });
});

describe('the end', () => {
  it('says how far one could trust the player, and is right about it', () => {
    const q = (truth: number, chances: number[]): { truth: number; chances: number[]; options: unknown[] } => ({ truth, chances, options: chances });
    const good = kit.calibration([q(0, [0.9, 0.1]), q(1, [0.1, 0.9]), q(0, [0.5, 0.5])]);
    const bold = kit.calibration([q(1, [0.98, 0.02]), q(0, [0.02, 0.98]), q(0, [0.5, 0.5])]);
    expect(good.loss).toBeLessThan(good.blind);
    expect(bold.loss).toBeGreaterThan(bold.blind);
    expect(good.text).toContain('twice that you were nearly sure, and were right each time');
    expect(bold.text).toContain('none of those times');
  });
});
