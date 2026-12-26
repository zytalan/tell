/**
 * How it is done: against the cough, for a good beer, for bronze that does not break. Half of it works, as far as we can tell
 * today, and the other half does no harm. Such texts are handed down with their measures, so a school keeps its recipes.
 */
import type { Rng } from '../kernel/index.ts';
import type { Desk, Note, Scene } from './desk.ts';
import type { Line } from './letters.ts';
import type { Page } from './page.ts';
import type { Clause, ConceptId, NP } from './say.ts';
import {
  a, about, and, at, before, both, c, did, do_, does, dont, during, for_, from, has, he, if_, is, it, like, may, mayNot, much, not, of, on, over, pl, r, shall, some, the, thepl, they, under, ere, gap, named, this_, until, when, will, with_,
} from './say.ts';
import { learning } from './schoolhouse.ts';

const him = he({ sex: 'm' });
const his = (id: ConceptId, x: Partial<NP> = {}): NP => of(id, him, x);
const nobody = some('no', 'person');
const jar = (n: number, id: ConceptId): NP => much(n, 'jar', id);
const pound = (n: number, id: ConceptId): NP => much(n, 'pound', id);
const measure = (n: number, id: ConceptId, x: Partial<NP> = {}): NP => much(n, 'measure', id, x);
/** Hurt, as in "if his head hurts him". */
const hurts = (part: ConceptId, whom: NP): Clause => does('to-hurt', the(part), whom);

interface Way {
  title: string;
  say(s: Scene): Line[];
  need?: ConceptId;
  /** How it ends, where the usual words do not fit. */
  end?: () => Line[];
}

// -- The sick ---------------------------------------------------------------------------------------------------------

const CURES: readonly Way[] = [
  {
    title: 'the cough',
    say: (s) => {
      const drink = s.eco.drink(s.year);
      return [do_('take', and(c('honey'), some(3, 'onion')), if_(does('cough', a('man'), on(the('night'))))), do_('boil', they, at(c(drink))), will('drink', him, the(drink), during(some(4, 'night')))];
    },
  },
  { title: 'the fever', say: () => [do_('take', of('bark', a('willow')), if_(is(the('skin', { of: a('man') }), 'hot'))), do_('boil', the('bark'), until(is(the('water'), 'red'))), will('drink', him, it, when(is(the('water'), 'cold'))), is(the('water'), 'bitter')] },
  { title: 'red eyes', say: () => [do_('take', and(c('malachite'), c('honey')), if_(is(the('eye', { num: 'pl', of: a('man') }), 'red'))), do_('grind', they), do_('smear', they, over(his('eye', { num: 'pl' })), on(the('evening'))), will('look', him, the('fire'), not)] },
  { title: 'a tooth', say: () => [do_('take', and(c('garlic'), c('salt')), if_(does('to-hurt', a('tooth'), a('man')))), do_('put', they, over(the('tooth'))), do_('pull', the('tooth'), if_(does('to-hurt', the('tooth'), him, 'still'))), will('hold', his('brother'), him)] },
  {
    title: 'the belly',
    say: (s) => [do_('take', and(pl('herb', { adj: ['bitter'] }), jar(1, s.eco.drink(s.year))), if_(hurts('belly', a('man')))), will('drink', him, they, 'at-once'), will('vomit', him), do_('say', the('price', { of: the('medicine') }), r(him), if_(does('vomit', him, not)))],
  },
  { title: 'a wound', say: () => [do_('wash', the('wound'), with_(c('wine')), if_(does('have', a('man'), a('wound')))), do_('smear', c('honey'), over(the('wound'))), do_('cover', the('wound'), with_(c('linen'))), do_('open', the('linen'), on(the('day', { ord: 4 }))), do_('call', the('priest'), if_(is(the('flesh'), 'black')))], need: 'wine' },
  { title: 'the scorpion', say: () => [do_('tie', the('leg'), with_(a('rope')), if_(does('bite', a('scorpion'), a('man')))), do_('cut', the('skin')), do_('suck', the('blood')), dont('swallow', the('blood')), do_('kill', the('scorpion')), does('heal', this_, him, not), does('comfort', it, him)] },
  { title: 'falling hair', say: (s) => [do_('take', of('fat', a(s.eco.beast)), if_(does('fall', the('hair', { of: a('man') })))), do_('smear', the('fat'), over(his('head')), 'daily', during(some(1, 'year'))), will('pay', him, the('price'), on(the('day', { ord: 1 })))] },
  { title: 'the morning after a feast', say: () => [do_('take', and(c('broth'), c('salt'), a('onion')), if_(did('drink', a('man'), c('beer', { count: 'many' }), 'yesterday'))), will('eat', him, 'alone'), will('speak', nobody, r(him), before(c('noon')))], need: 'beer' },
  { title: 'a child that weeps at night', say: () => [do_('take', and(c('milk', { adj: ['warm'] }), c('honey')), if_(does('weep', a('child'), on(some('every', 'night'))))), do_('carry', the('child')), do_('sing'), does('need', the('child'), some('no', 'song', { adj: ['good'] }))], end: () => [will('sleep', the('child'))] },
  { title: 'a dead man in a dream', say: (s) => [do_('take', and(c('bread'), c(s.eco.drink(s.year))), if_(does('see', a('man'), of('father', him, { adj: ['dead'] }), at(a('dream'))))), do_('put', they, before(the('grave'))), is(the('ghost'), 'angry', not), is(the('ghost'), 'hungry')] },
  { title: 'a hard birth', say: () => [do_('send', thepl('man'), from(the('house')), if_(does('come', the('child'), not))), do_('open', c('door', { count: 'every' })), do_('loosen', c('knot', { count: 'every' })), do_('give', c('water', { adj: ['warm'] }), r(the('mother'))), do_('do', the('thing', { rel: does('say', the('midwife'), gap()) }))], end: () => [will('live', and(the('mother'), the('child')))] },
  { title: 'a man who does not sleep', say: () => [do_('take', and(c('milk', { adj: ['warm'] }), c('honey')), if_(does('sleep', a('man'), not))), will('drink', him, they, on(the('evening'))), do_('ask', r(him), about(his('debt', { num: 'pl' })))] },
];

// -- The workshop -----------------------------------------------------------------------------------------------------

const CRAFTS: readonly Way[] = [
  {
    title: 'How beer is made',
    need: 'beer',
    say: (s) => [
      do_('put', measure(10, s.eco.staple === 'wheat' ? 'wheat' : 'barley'), at(c('water')), during(some(2, 'day'))),
      do_('spread', the('grain'), at(the('roof')), until(does('grow', the('grain')))),
      do_('grind', the('grain')),
      do_('bake', c('bread'), from(the('flour'))),
      do_('break', the('bread'), at(c('water'))),
      do_('mix', jar(1, 'honey'), with_(the('water'))),
      dont('touch', the('jar'), during(some(5, 'day'))),
      do_('strain', the('beer')),
      will('come', thepl('neighbour'), if_(is(the('beer'), 'good'))),
      will('come', thepl('neighbour'), 'also', if_(is(the('beer'), 'bad'))),
    ],
  },
  {
    title: 'How bronze is cast',
    need: 'bronze',
    say: () => [
      do_('take', and(pound(9, 'copper'), pound(1, 'tin'))),
      do_('put', the('copper'), at(the('fire')), until(does('flow', the('copper'), like(c('water'))))),
      do_('mix', the('tin'), with_(the('copper')), 'afterwards'),
      do_('pour', the('bronze'), at(the('mould'))),
      do_('take', pound(3, 'tin'), for_(a('mirror'))),
      shall(the('mirror'), 'bright'),
      dont('strike', the('mirror')),
    ],
  },
  {
    title: 'How glass is made',
    need: 'glass',
    say: () => [
      do_('build', the('kiln'), on(a('day', { adj: ['good'] }))),
      do_('take', and(measure(3, 'sand', { adj: ['white'] }), measure(2, 'ash'))),
      do_('grind', they, until(is(it, c('dust')))),
      mayNot('enter', a('stranger'), the('workshop')),
      do_('wait', until(does('shine', the('glass'), like(c('gold'))))),
      do_('pour', the('glass'), at(the('mould'))),
      do_('to-hide', the('glass'), under(c('ash', { adj: ['hot'] })), during(some(2, 'day'))),
      does('make', the('worker', { adj: ['swift'] }), pl('sherd')),
    ],
  },
  {
    title: 'How wool becomes purple',
    need: 'dye',
    say: () => [
      do_('gather', pl('shell'), on(the('winter'))),
      do_('break', thepl('shell')),
      do_('put', the('flesh'), at(c('salt')), during(some(3, 'day'))),
      do_('boil', the('flesh'), at(a('cauldron')), during(some(9, 'day'))),
      do_('put', the('wool'), at(the('cauldron'))),
      is(the('wool'), 'yellow'),
      do_('spread', the('wool'), under(the('sun'))),
      both(shall(the('wool'), 'green'), shall(the('wool'), 'purple', 'afterwards')),
      dont('to-work', at(the('town'))),
      does('have', thepl('neighbour'), pl('nose')),
    ],
  },
  {
    title: 'How ink is made',
    say: () => [
      do_('put', a('lamp'), under(a('bowl')), during(some(1, 'night'))),
      do_('gather', the('ash', { adj: ['black'] }), from(the('bowl')), with_(a('feather'))),
      do_('mix', the('ash'), with_(and(c('water'), c('resin')))),
      do_('rub', the('ink'), during(the('day', { adj: ['whole'] }))),
      do_('to-hide', the('ink'), from(thepl('pupil'))),
      does('drink', they, it),
    ],
  },
  {
    title: 'How incense is made for the god',
    say: () => [
      do_('take', and(pound(2, 'resin'), much(1, 'pound', 'wood', { of: the('cedar') }), jar(1, 'honey'))),
      do_('grind', the('resin')),
      dont('speak'),
      do_('mix', c('thing', { num: 'pl', count: 'all' }), at(a('bowl', { adj: ['new'] }))),
      do_('leave', the('bowl'), at(c('darkness')), during(some(7, 'day'))),
      may('to-smell', the('god'), the('incense'), before(the('king'))),
    ],
  },
  {
    title: 'How the cakes of the feast are made',
    say: () => [
      do_('take', and(measure(4, 'flour'), jar(1, 'honey'), jar(1, 'butter'))),
      do_('knead', the('dough'), during(some(1, 'hour'))),
      do_('cover', the('dough'), with_(a('cloth')), until(does('rise', the('dough')))),
      do_('bake', thepl('cake'), at(the('oven', { adj: ['hot'] }))),
      do_('to-count', thepl('cake'), ere(does('come', thepl('child')))),
    ],
  },
  {
    title: 'What takes the fat out of wool',
    say: () => [
      do_('take', and(measure(5, 'ash'), jar(1, 'fat'))),
      do_('boil', they, at(c('water')), until(is(the('water'), 'thick'))),
      do_('wash', the('wool'), with_(it)),
      dont('wash', the('child'), with_(it)),
    ],
  },
];

// -- The tablet -------------------------------------------------------------------------------------------------------

/** Three remedies in the order of the handbook, which has no other order than that somebody once wrote it down so. */
function remedies(p: Page, s: Scene, part: number): void {
  const { lore } = s;
  const all = lore.rng.fork('cures', lore.lineage(s.f.tradition).pop()!.id).shuffle(CURES.filter((x) => !x.need || s.eco.known(x.need, s.year)));
  const mine = [0, 1, 2].map((k) => all[(Math.floor(part * all.length) + k) % all.length]!);
  p.title = `Remedies: ${mine.map((x) => x.title).join('; ')}`;
  for (const x of mine) {
    p.say(...x.say(s));
    if (x.end) p.say(...x.end());
    else p.say(...s.f.one<() => Line[]>('cured', [() => [will('live', him)], () => [shall(him, 'healthy')], () => [has('to-help', this_, some('many', 'man'))], () => [will('heal', named(s.gods[0]!), him)]])());
  }
}

export function recipes(d: Desk): void {
  const { lore, town } = d;
  const add = (key: string, year: number, place: Note['place'], write: Note['write'], x: Partial<Note> = {}): void => d.add({ key, genre: 'recipe', year, day: d.rng('recipeday', key).int(lore.yearDays), place, write, ...x });
  const making = (x: Way): Note['write'] => (p, s) => {
    p.title = x.title;
    p.say(...x.say(s));
    p.say(...s.f.one<() => Line[]>('secret', [() => [dont('show', this_, r(a('stranger')))], () => [is(this_, 'good')], () => []])());
  };
  const craft = (year: number, rng: Rng): Way | undefined => rng.shuffle(CRAFTS.filter((x) => !x.need || d.eco.known(x.need, year)))[0];

  for (const span of d.spans)
    for (let block = Math.floor(span.from / 150); block * 150 < span.to; block++) {
      const rng = d.rng('recipe', block);
      const year = block * 150 + rng.int(150);
      if (year < span.from || year >= span.to || !d.allows('recipe', year)) continue;
      const wise = learning(d.lore, d.town, year);
      if (rng.fork('cure').chance(0.5 * wise)) {
        const part = rng.fork('part').float();
        const old = rng.fork('old').chance(0.35) ? lore.classical(d.tradition(year), year) : undefined;
        add(`cure${block}`, year, 'temple', (p, s) => remedies(p, s, part), old ?? {});
      }
      const way = craft(year, rng.fork('craft'));
      if (way && rng.fork('made').chance(0.35 * wise)) add(`craft${block}`, year, way.title.includes('incense') ? 'temple' : 'workshop', making(way));
    }

  // Some houses had their own.
  for (const h of d.folk.houses(town)) {
    const rng = d.rng('recipe', h.key);
    const year = rng.between(h.from, h.to);
    const part = rng.fork('part').float();
    if (h.trade === 'physician' && rng.fork('kept').chance(0.4)) add(`${h.key}/cure`, year, 'house', (p, s) => remedies(p, s, part), { voice: h.head, comm: h.comm, scribe: d.hand(h.head, year) });
    const mine = CRAFTS.find((x) => (h.trade === 'smith' && x.need === 'bronze') || (h.trade === 'brewer' && x.need === 'beer') || (h.trade === 'weaver' && x.need === 'dye') || (h.trade === 'baker' && x.title.includes('cakes')));
    if (mine && (!mine.need || d.eco.known(mine.need, year)) && rng.fork('kept').chance(0.12)) add(`${h.key}/craft`, year, 'house', making(mine), { voice: h.head, comm: h.comm, scribe: d.hand(h.head, year) });
  }
}
