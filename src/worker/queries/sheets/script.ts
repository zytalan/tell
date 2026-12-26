/** A way of writing: who thought it up or took it over, what its signs stand for, how it was written, by whom, and until when. */
import { kindIn } from '../../../script/draft.ts';
import type { Script, ScriptKind } from '../../../script/types.ts';
import { scholar } from '../../../tongue/phon/index.ts';
import type { World } from '../../../world.ts';
import { count, inWords, upper } from '../prose.ts';
import { glue, listed, rich, type Line, type Part, type Place, type Rich, type SheetModel } from '../rich.ts';
import type { Teller } from '../teller.ts';
import { forebears, heirsOf, inForce, isAlive, scriptsOf, speaks, TOOL, writersOf } from '../writing.ts';
import { placeOf } from './places.ts';

export const PURPOSE = { accounts: 'to keep accounts', display: 'to be seen on stone', ritual: 'for the service of the gods', letters: 'to send word' };

/** What the signs of each kind of script stand for. */
const STANDS: Record<ScriptKind, string> = {
  proto: 'pictures of things and strokes for numbers, enough for a list but not for a sentence',
  logosyllabic: 'signs for words and signs for syllables',
  syllabary: 'each stands for a syllable',
  abjad: 'one for each consonant and none for the vowels',
  abugida: 'one for each consonant, to which small marks are added for the vowels',
  alphabet: 'one for each sound, the vowels among them',
};

const inUse = (s: Script, w: World): boolean => w.history.traditions[s.tradition]!.ended < 0;
const signsIn = (s: Script, year: number): number => s.signs.filter((x) => isAlive(x, year) && speaks(x, year)).length;

export function scriptSheet(t: Teller, id: number): SheetModel {
  const w = t.world;
  const s = w.scripts.scripts[id]!;
  const users = writersOf(w, id);
  const own = t.script(id);
  const parts: Part[] = [
    { t: 'later', head: 'The signs', ask: { query: 'signs', args: { script: id, year: Math.max(s.born, Math.min(t.year, s.died - 1)) } } },
    { t: 'prose', head: 'How it was written', text: manner(t, s) },
  ];
  const kin = family(t, s);
  if (kin) parts.push(kin);
  parts.push({
    t: 'list', head: users.length > 1 ? 'The languages written with it' : 'The language written with it', show: 9,
    rows: users.map((u) => ({ left: `${u.from}\u2013${inUse(s, w) && u.to >= s.died - 40 ? '' : u.to}`, text: rich`${t.language(u.lect)}${share(u.years, users)}` })),
  });
  parts.push({ t: 'prose', head: inUse(s, w) ? 'Today' : 'How it ended', text: [ending(t, s)] });
  if (s.kind.some((k) => k.kind !== 'proto')) parts.push({ t: 'later', head: 'Whether its row is still said', ask: { query: 'relics', args: { script: id } } });
  const place = around(t, s);
  return { kind: 'script', id, title: upper(own.text), opening: opening(t, s), parts, ...(place ? { place } : {}), life: [s.born, s.died] };
}

/** How much of all that was written in it was written in one language. */
function share(years: number, users: readonly { years: number }[]): string {
  const part = years / Math.max(1, users.reduce((n, u) => n + u.years, 0));
  return users.length < 3 || part < 0.15 ? '' : part > 0.5 ? ', more than in all others together' : `, ${Math.round(part * 100)} of every hundred texts`;
}

function opening(t: Teller, s: Script): Rich[] {
  const w = t.world;
  const x = w.history.traditions[s.tradition]!;
  const where = t.town(x.at);
  const who = x.inventor !== undefined && x.inventor >= 0 ? t.person(x.inventor) : undefined;
  const what = PURPOSE[x.purpose];
  const out: Rich[] = [];
  if (x.parent < 0) out.push(rich`${who ? rich`${who} of ${where}, one of the ${t.people(x.comm)},` : rich`The people of ${where}`} began to write in ${x.year}, ${what}. Nobody had shown them.`);
  else if (x.how === 'stimulated') out.push(rich`${who ? rich`${who} of ${where}` : rich`Somebody at ${where}`} had seen ${t.script(x.parent)} without being able to read it, and in ${x.year} made up signs for the language of the ${t.people(x.comm)}, ${what}.`);
  else out.push(rich`${who ? rich`${who} of ${where}` : rich`The people of ${where}`} took ${t.script(x.parent)} ${x.how === 'reformed' ? 'and made it anew' : rich`for the language of the ${t.people(x.comm)}`} in ${x.year}, ${what}.`);

  const kinds = s.kind;
  const first = kinds[0]!;
  const n = signsIn(s, first.from);
  let made = `It ${kinds.length > 1 ? 'began with' : 'had'} ${inWords(n)} signs: ${STANDS[first.kind]}.`;
  for (const k of kinds.slice(1)) made += k.kind === 'logosyllabic' ? ` From ${k.from} on signs could also stand for the sound of what they showed, and whatever could be said could be written; there were ${inWords(signsIn(s, k.from))} of them then.` : ` From ${k.from} on it had ${inWords(signsIn(s, k.from))}: ${STANDS[k.kind]}.`;
  out.push([made]);

  const users = writersOf(w, s.id);
  const most = users.reduce((a, b) => (b.years > a.years ? b : a), users[0]!);
  const span = s.died - s.born;
  out.push(
    users.length === 1
      ? rich`Only ${t.language(most.lect)} was ever written with it, ${inUse(s, w) ? `for ${span} years now` : `for ${span} years`}.`
      : rich`${upper(count(users.length, 'language'))} ${inUse(s, w) ? 'have been' : 'were'} written with it in ${span} years, most of all ${t.language(most.lect)}${inUse(s, w) ? '; it is still in use' : ''}.`,
  );
  return out;
}

const RUNS: Record<Script['direction'][number]['dir'], string> = {
  ltr: 'from left to right', rtl: 'from right to left', boustrophedon: 'one line to the right and the next one back to the left, as an ox ploughs',
  'ttb-rtl': 'downwards, in columns that follow each other from right to left', 'ttb-ltr': 'downwards, in columns that follow each other from left to right',
};
const PARTED = { none: 'nothing shows where a word ends', dot: 'a dot stands between the words', stroke: 'a small stroke stands between the words', space: 'a space is left between the words' };

/** The habits of those who wrote it. */
function manner(t: Teller, s: Script): Rich[] {
  const out: Rich[] = [];
  const [run, ...runs] = s.direction;
  const [tool, ...tools] = s.tool;
  let text = `It was ${TOOL[tool!.tool].done}${tools.map((x) => `, from ${x.from} on ${TOOL[x.tool].done}`).join('')}. The signs run ${RUNS[run!.dir]}${runs.map((x) => `, from ${x.from} on ${RUNS[x.dir]}`).join('')}`;
  const [part, ...parts] = s.divider;
  text += `; ${PARTED[part!.mark]}${parts.map((x) => `, but from ${x.from} on ${PARTED[x.mark]}`).join('')}.`;
  if (s.second && !tools.some((x) => x.tool === s.second!.tool && x.from <= s.second!.from)) text += ` Beside this hand there was another from ${s.second.from} on, ${TOOL[s.second.tool].done}, and its signs went their own way.`;
  out.push([text]);

  const { habits } = s;
  const kind = kindIn(s, s.died - 1);
  const said: string[] = [];
  if (habits.vowels === 'none') said.push('Vowels are left out: whoever reads has to know the word');
  else if (habits.vowels === 'some') said.push('Only long vowels and those at the end of a word are written');
  if (kind === 'syllabary' || kind === 'logosyllabic') {
    if (habits.coda === 'left-out') said.push('A consonant that closes a syllable is left out');
    if (habits.coda === 'borrowed-vowel') said.push('A consonant that closes a syllable is written with the sign for one more syllable, whose vowel is not read');
  }
  if (habits.classes) said.push(`${habits.classes === 'before' ? 'Before' : 'After'} many words stands a sign that is not read aloud and tells what kind of thing is meant`);
  if (habits.length === 'twice') said.push(habits.doubled === 'twice' ? 'Long sounds are written twice' : 'Long vowels are written twice');
  if (said.length > 0) out.push([`${said.join('. ')}.`]);

  const again = s.keepers.slice(1);
  if (again.length > 0) out.push(rich`The spelling was set right in ${listed(again.map((k) => String(k.from)))}. In between people wrote as their forebears had spoken.`);
  else if (s.died - s.born > 250 && s.keepers[0]) out.push(rich`Words were spelled as ${t.language(s.keepers[0].lect)} sounded in ${s.keepers[0].soundsOf}, and nobody ever set the spelling right.`);
  const named = s.order.map((x) => t.world.scripts.sign(x)).filter((x) => x.name);
  if (named.length > 4) out.push(rich`Children learned the signs by their names: ${named.slice(0, 9).flatMap((x, i): Rich => [...(i > 0 ? [', '] : []), { ...t.sign(x.id), text: scholar(x.name!) }])} and so on.`);
  return out;
}

/** The scripts it came from and those that came from it, or from the same beginning. */
function family(t: Teller, s: Script): Part | undefined {
  const w = t.world;
  const line = forebears(w, s);
  const rows: Line[] = [];
  const walk = (x: Script, up: number): void => {
    const at = rows.length;
    rows.push({ ref: { ...t.script(x.id), text: t.town(w.history.traditions[x.tradition]!.at).text }, from: x.born, to: x.died, up, role: x === s ? 'own' : line.includes(x) ? 'line' : 'kin', end: inUse(x, w) ? 'spoken' : 'silent' });
    for (const y of heirsOf(w, x).sort((a, b) => a.born - b.born)) walk(y, at);
  };
  walk(line[0]!, -1);
  const heirs = heirsOf(w, s);
  const others = w.scripts.scripts.filter((x) => x.parent < 0 && x !== line[0]);
  const text: Rich[] = [];
  if (heirs.length > 0) text.push(rich`From it came ${listed(heirs.map((x) => t.script(x.id)))}.`);
  if (rows.length === 1) return { t: 'prose', head: 'Where it came from and what came of it', text: [rich`It had no forerunner and no heir.${others.length > 0 ? rich` Writing also began at ${listed(others.map((x) => t.town(w.history.traditions[x.tradition]!.at)))}.` : ''}`] };
  if (others.length > 0 && s === line[0]) text.push(rich`Writing also began, without any help, at ${listed(others.map((x) => t.town(w.history.traditions[x.tradition]!.at)))}.`);
  return { t: 'lines', head: 'Where it came from and what came of it', from: rows[0]!.from, to: Math.max(...rows.map((r) => r.to)), rows, text };
}

/** The last who wrote it, and what they wrote afterwards. */
function ending(t: Teller, s: Script): Rich {
  const w = t.world;
  const users = writersOf(w, s.id);
  if (inUse(s, w)) {
    const now = users.filter((u) => u.to >= s.died - 40);
    return rich`It is still written in ${count(now.length, 'language')}: ${listed(now.slice(0, 12).map((u) => t.language(u.lect)))}${now.length > 12 ? ' and others' : ''}.`;
  }
  const last = users.filter((u) => u.to >= s.died - 30);
  const after = new Map<number, number[]>();
  for (const u of last) {
    const next = scriptsOf(w, u.lect).find((x) => x.script !== s.id && x.from <= s.died + 60 && x.to > s.died + 30);
    if (next) after.set(next.script, [...(after.get(next.script) ?? []), u.lect]);
  }
  const turned = [...after].map(([x, lects]) => rich`${listed(lects.slice(0, 4).map((l) => t.language(l)))} in ${t.script(x)}`);
  const who = last.length > 0 ? rich`The last texts, in ${listed(last.slice(0, 5).map((u) => t.language(u.lect)))}, are from ${s.died}` : rich`The last texts are from ${s.died}`;
  return glue(who, turned.length > 0 ? rich`. After that people wrote ${listed(turned)}.` : '. After that these signs told nobody anything.');
}

/** Where it arose, and the ways by which it came there and went on. */
function around(t: Teller, s: Script): Place | undefined {
  const w = t.world;
  const at = (x: Script): number => w.history.settlements[w.history.traditions[x.tradition]!.at]!.cell;
  const g = w.planet.grid;
  const unit = (cell: number): [number, number, number] => [g.x[cell]!, g.y[cell]!, g.z[cell]!];
  const line = forebears(w, s);
  const ways = [...line.slice(1).map((x, i) => [line[i]!, x] as const), ...heirsOf(w, s).map((x) => [s, x] as const)].filter(([a, b]) => at(a) !== at(b)).map(([a, b]) => ({ from: unit(at(a)), to: unit(at(b)) }));
  const cells = [...new Set([s, ...line, ...heirsOf(w, s)].map(at))];
  const place = placeOf(w, cells, 2400);
  return place && { ...place, marks: [unit(at(s))], ...(ways.length > 0 ? { ways } : {}) };
}
