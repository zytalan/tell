/**
 * An evening with drawings: *What is this?* What they see comes from the drawing alone (`looksLike`) and from what they have a
 * word for. Nobody in the room knows whether it is right, and they are sure all the same.
 */
import { looksLike, meaningsOf } from '../desk/eye.ts';
import type { ConceptId } from '../history/types.ts';
import type { Glyph, Tool } from '../script/types.ts';
import { FAIR, GOOD, KINDS, MASS, NOTHING_SEEN, OF, SEEN_OTHERWISE, SHOW_BETWEEN, SHOW_END, SHOW_FIRST, SHOW_MORE, SHOWN_BEFORE, TWICE, WORN, type Kind, type Seen, type SeenRemark } from './lines/showing.ts';
import { pos, type Own } from './own.ts';
import { close, open } from './scenes.ts';
import { Cap, many, mark, nameOf, strip, type Say, type Telling } from './talk.ts';
import { MOST_SHOWN, type Asked } from './types.ts';

/** Drawings that show a relation or a figure. To somebody who was never taught them they are strokes. */
const NOT_THINGS = new Set(
  'up down inside outside above below between around through split join turn balance half equal opposite many stroke dot ring-impression cone-impression spiral maze crossed-sticks enter exit winged-sun tally token sky night'.split(' '),
);

/** What is to be seen where the drawing stands for something that cannot be seen: somebody with the arms up, not a victory. */
const AS_SEEN: Readonly<Record<string, readonly ConceptId[]>> = {
  hand: ['hand'], 'open-hand': ['hand'], fist: ['hand'], finger: ['finger', 'hand'], skull: ['head'], 'blood-drop': ['blood', 'water'], footprint: ['footprint', 'foot'], back: ['back', 'tree'], hide: ['hide', 'leather'],
  king: ['king', 'lord', 'man'], priest: ['priest', 'man'], warrior: ['soldier', 'man'], captive: ['captive', 'slave', 'man'], prisoner: ['window', 'man'], 'old-person': ['old-man', 'old-woman'],
  'pregnant-woman': ['woman'], birth: ['be-born', 'child'], 'mother-and-child': ['mother', 'woman'], couple: ['wife', 'woman'], dancer: ['dance', 'man'], corpse: ['corpse', 'man'], mourner: ['weep', 'woman'],
  sleeper: ['sleep', 'bed'], 'kneeling-person': ['man'], rider: ['rider', 'horse'], runner: ['run', 'man'], swimmer: ['swim', 'man'], shepherd: ['shepherd', 'man'], archer: ['archer', 'hunter', 'man'], scribe: ['scribe', 'man'],
  carry: ['carry', 'man'], fall: ['fall', 'man'], fight: ['fight', 'quarrel'], eat: ['eat', 'head'], drink: ['drink'], speak: ['speak', 'mouth'], see: ['eye'], give: ['bread', 'hand'], strike: ['strike', 'man'], sow: ['hand'],
  'clasped-hands': ['hand'], 'raised-arms': ['arm'], ass: ['donkey', 'mule'], duck: ['goose'], cock: ['hen'], bird: ['bird', 'crow', 'dove'], 'flying-bird': ['bird', 'swallow-bird'], lizard: ['crocodile'], locust: ['locust'],
  tree: ['tree'], log: ['wood', 'timber', 'trunk'], leaf: ['leaf'], reed: ['reed'], 'grain-ear': ['ear-of-grain', 'grain', 'barley', 'wheat', 'millet', 'rice'], sheaf: ['sheaf', 'straw'], fruit: ['fruit', 'apple'], pod: ['bean'], sprout: ['seed'],
  'rising-sun': ['sun'], eclipse: ['moon', 'sun'], 'full-moon': ['moon'], stars: ['star'], whirlwind: ['storm', 'wind'], mound: ['mound'], hearth: ['fire', 'hearth'], kiln: ['oven', 'kiln'], altar: ['table', 'altar'],
  'town-in-a-ring': ['wheel', 'town'], stela: ['stone', 'stela'], granary: ['granary', 'storehouse'], stool: ['seat'], chest: ['box'], bowl: ['bowl'], cauldron: ['cauldron'], 'spouted-jar': ['jug', 'jar'], jar: ['jar', 'pot'], jug: ['jug', 'jar'],
  sack: ['sack'], quern: ['quern'], bread: ['bread'], meat: ['meat', 'flesh'], 'beer-jar': ['beer', 'jar'], 'wine-jar': ['wine', 'jar'], honeycomb: ['honey'], adze: ['axe'], brush: ['broom'], pitchfork: ['branch'], anvil: ['table'], shears: ['knife'],
  drill: ['wheel'], 'potters-wheel': ['pot', 'table'], mace: ['stick'], standard: ['staff'], ship: ['ship', 'boat'], ingot: ['brick', 'ingot'], ring: ['ring'], purse: ['bag'], robe: ['garment', 'cloak'], cloth: ['cloth'],
  'bundle-of-wool': ['wool'], drum: ['drum'], harp: ['harp'], chain: ['rope'], staff: ['staff', 'stick'], sceptre: ['flower', 'staff'], 'snake-staff': ['snake'], mask: ['mask', 'face'], idol: ['man', 'image'], 'incense-burner': ['smoke', 'bowl'],
  'eye-with-tears': ['eye'], road: ['road', 'path'], 'crossroads': ['crossroads'], garden: ['garden'], scales: ['scales'], weight: ['weight', 'bag'], seal: ['seal'], net: ['net'], needle: ['needle'], knot: ['knot', 'belt'], 'battering-ram': ['cart'], tomb: ['tomb', 'grave'],
};

const KIND: ReadonlyMap<string, Kind> = new Map(
  (
    [
      ['beast', 'ox cow calf sheep ram goat pig dog horse ass camel lion wolf bear deer hare fox cat mouse elephant monkey'],
      ['bird', 'bird flying-bird eagle duck owl crane cock nest'],
      ['small', 'snake scorpion turtle frog lizard crab octopus shell snail worm bee fly ant spider butterfly locust'],
      ['fish', 'fish'],
      ['plant', 'tree palm cedar forest log branch leaf root thorn flower lotus reed grass seed sprout grain-ear sheaf vine grape fruit olive pomegranate pod gourd onion mushroom'],
      ['body', 'head face eye ear mouth nose tooth tongue hand open-hand fist finger arm foot leg heart breast belly back hair beard bone skull blood-drop footprint horn wing feather paw eye-with-tears raised-arms clasped-hands see'],
      ['person', 'man woman child old-person king priest warrior captive prisoner pregnant-woman birth mother-and-child couple dancer corpse crowd god ghost mourner sleeper kneeling-person rider runner swimmer shepherd archer scribe carry fall fight eat drink speak strike idol'],
      ['pot', 'jar bowl cup cauldron jug spouted-jar basket sack bucket ladle mortar quern beer-jar wine-jar lamp chest'],
      ['food', 'bread meat egg cheese honeycomb'],
      ['cloth', 'robe cloth belt hat crown necklace sandal bundle-of-wool hide loincloth purse'],
      ['tool', 'axe hammer knife plough sickle net hook needle spindle loom saw adze brush chisel reed-pen hoe spade pitchfork tongs bellows anvil whip trap shears nail drill plumb-line potters-wheel comb mirror yoke bridle scales weight seal rope knot'],
      ['weapon', 'bow arrow quiver spear sword dagger mace sling shield helmet armour chariot battering-ram siege-ladder'],
      ['house', 'house hut tent palace door gate window wall tower town-in-a-ring temple altar tomb stela pillar stairs well granary fence fold bed stool throne table'],
      ['sky', 'sun rising-sun eclipse moon-crescent full-moon star stars comet cloud rain snow lightning rainbow wind whirlwind'],
      ['land', 'mountain hill valley cave volcano mound island desert-dune field garden canal road crossroads bridge boundary-stone water river spring waterfall lake sea-waves marsh stone brick fire smoke torch hearth kiln'],
      ['boat', 'boat ship raft sail oar anchor'],
      ['metal', 'ingot ring bead'],
    ] as [Kind, string][]
  ).flatMap(([k, list]) => list.split(' ').map((t) => [t, k] as [string, Kind])),
);

/** What this person calls the thing in a drawing, if there is a word for it. */
function called(own: Own, thing: string): ConceptId | undefined {
  if (NOT_THINGS.has(thing)) return undefined;
  return (AS_SEEN[thing] ?? meaningsOf(thing).filter((c) => pos(c) === 'n')).find((c) => own.has(c));
}

/** A brush or a pen, and an edge: what somebody has who copies things from clay and stone. */
const COPIED: readonly Tool[] = ['pen', 'chisel'];
/** Beyond this it is plainly the thing, beyond that it is the thing; under the last one nobody can make anything of it. */
const PLAIN = 0.6;
const LIKELY = 0.3;
const LEAST = 0.09;

/** What they see in a drawing, or nothing. */
export function sees(own: Own, glyph: Glyph): { seen: Seen; or?: ConceptId } | undefined {
  const { things } = looksLike(glyph, { tools: COPIED, expect: (thing) => (called(own, thing) === undefined ? 0 : 1), most: 6 });
  const [first] = things;
  if (!first || first.sure < LEAST) return undefined;
  const concept = called(own, first.thing)!;
  const next = things.slice(1).find((x) => x.sure > 0.2 * first.sure && called(own, x.thing) !== concept);
  return {
    seen: { thing: first.thing, concept, kind: KIND.get(first.thing) ?? 'other', clear: first.sure >= PLAIN ? 2 : first.sure >= LIKELY ? 1 : 0, strokes: glyph.strokes.length },
    ...(next ? { or: called(own, next.thing)! } : {}),
  };
}

/** What somebody is doing in the drawing, where the word is a doing and not a thing. */
const DOING: Readonly<Record<ConceptId, string>> = {
  'be-born': 'a birth', dance: 'somebody dancing', weep: 'somebody weeping', sleep: 'somebody asleep', run: 'somebody running', swim: 'somebody swimming', carry: 'somebody carrying', fall: 'somebody falling', fight: 'two people who fight',
  quarrel: 'a quarrel', eat: 'somebody eating', drink: 'somebody drinking', speak: 'somebody speaking', strike: 'somebody who strikes',
};
/** "a goat", "bread", "somebody asleep". */
const an = (c: ConceptId): string => {
  const name = nameOf(c);
  return DOING[c] ?? (MASS.has(c) || /s$/.test(name) ? name : `${/^[aeiou]/.test(name) ? 'an' : 'a'} ${name}`);
};

export function show(t: Telling, asked: Extract<Asked, { t: 'show' }>): void {
  const { x, mem } = t;
  const rng = x.rng.fork('show');
  const sheets = asked.signs.slice(0, MOST_SHOWN);
  const first = mem.shown.size === 0;
  open(t);
  t.draw(first ? 'show-first' : 'show-more', first ? SHOW_FIRST : SHOW_MORE);
  const saw: NonNullable<typeof t.told.saw> = [];
  t.told.saw = saw;
  const kinds = new Map<Kind, number>();
  const all: Seen[] = [];
  const tonight = new Set<ConceptId>();
  // A drawing may get two or three lines, but not all of them, or nobody gets to bed.
  let more = 6;

  sheets.forEach((sheet, i) => {
    const from = t.lines.length;
    const sight = sees(x.own, sheet.glyph);
    const before = mem.shown.get(sheet.name);
    if (!sight) {
      const blank: Seen = { thing: '', concept: '', kind: 'other', clear: 0, strokes: sheet.glyph.strokes.length };
      if (t.choose('show-nothing', NOTHING_SEEN, (r) => r(x, blank), (say) => t.put(say)) === undefined) t.put(['> And this?', `That one neither. Put it with the ${i + 1 < 3 ? 'other' : 'others'}.`]);
      saw.push({ sign: sheet.name });
      mem.shown.set(sheet.name, null);
    } else {
      const { seen, or } = sight;
      const { concept, clear } = seen;
      const form = x.own.form(concept);
      const it = mark(concept, form);
      const what = seen.thing === 'couple' && concept === 'wife' ? 'a man and his wife' : an(concept);
      const names = new RegExp(`\\b${what.replace(/^(a|an) /, '')}`, 'i');
      const fill = (l: string): string | undefined => {
        if (l.includes('{or}') && or === undefined) return undefined;
        const full = l.replaceAll('{it}', it).replaceAll('{a}', what).replaceAll('{many}', MASS.has(concept) || DOING[concept] ? nameOf(concept) : many(concept)).replaceAll('{or}', or === undefined ? '' : an(or));
        const [, sign = '', rest = ''] = /^([~>] )?(.*)$/su.exec(full)!;
        return sign + (/^(a|an|the) |^[a-z]/.test(rest) ? Cap(rest) : rest);
      };
      const head = rng.fork('head', sheet.name).pick([`${it}. ${Cap(what)}.`, `${it}. ${Cap(what)}.`, `${Cap(what)}. ${it}.`, `That is ${what}. ${it}.`]);
      const add = (say: Say): boolean => {
        const list = typeof say === 'string' ? [say] : [...say];
        if (list.length > 1 && more <= 0) return false;
        const whole: string[] = [];
        const holds = list.some((l) => l.replace(/^=/, '').includes('{it}'));
        for (const [k, l] of list.entries()) {
          const bare = l.startsWith('=');
          const text = fill(bare ? l.slice(1) : l);
          if (text === undefined) return false;
          // The word is said once, in front of the first thing that is said about it.
          whole.push(k === 0 && !bare && !holds && !/^[~>] /.test(text) ? `${head} ${text}` : text);
        }
        if (!whole.some((l) => l.includes(it))) whole.unshift(head);
        // Whoever is not from here has to be told what it means as well.
        if (!whole.some((l) => names.test(strip(l)))) whole.splice(0, whole.length, ...whole.map((l) => l.replace(it, (_, at: number) => `${it}, ${what}${/^[.,?:]/.test(l.slice(at + it.length)) ? '' : ','}`)));
        if (!t.put(whole)) return false;
        more -= whole.length - 1;
        return true;
      };
      const about = (r: SeenRemark): ReturnType<SeenRemark> => r(x, seen);
      const was = before === undefined || before === null || before === concept ? undefined : an(before);
      const done =
        (was !== undefined && t.choose('show-otherwise', SEEN_OTHERWISE, (r) => r(x, seen, was), add) !== undefined) ||
        (before === concept && t.choose('show-before', SHOWN_BEFORE, about, add) !== undefined) ||
        (tonight.has(concept) && t.choose('show-twice', TWICE, about, add) !== undefined) ||
        // Something to say about the thing itself comes first; now and then the drawing gets a word instead.
        (rng.fork('about', sheet.name).chance(0.8) && OF[seen.thing] !== undefined && t.choose(`show/${seen.thing}`, OF[seen.thing]!, about, add) !== undefined) ||
        (rng.fork('kind', sheet.name).chance(0.5) && KINDS[seen.kind] !== undefined && t.choose(`show-kind/${seen.kind}`, KINDS[seen.kind]!, about, add) !== undefined) ||
        t.choose(`show-${clear}`, [WORN, FAIR, GOOD][clear]!, about, add) !== undefined;
      if (!done) t.put(head);
      // What stands on the card: whose word it is, and that it was only what they saw.
      t.jotted(concept, form, `what ${x.she} took ${sheet.name} for`);
      saw.push({ sign: sheet.name, concept, form });
      mem.shown.set(sheet.name, concept);
      tonight.add(concept);
      all.push(seen);
      kinds.set(seen.kind, (kinds.get(seen.kind) ?? 0) + 1);
    }
    for (const l of t.lines.slice(from)) l.sign = sheet.name;
    if (i === Math.min(6, sheets.length - 2) && sheets.length > 4) t.choose('show-between', SHOW_BETWEEN, (r) => r(x, kinds, i + 1), (say) => t.put(say));
  });

  if (sheets.length > 0) t.choose('show-end', SHOW_END, (r) => r(x, sheets.length, all), (say) => t.put(say));
  close(t);
}
