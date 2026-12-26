/**
 * One line a week from the foreman of each team's work. He has dug for thirty years: what he says of earth, walls and ash is
 * what lies in the trench. Of writing he knows nothing and says so freely; what he takes a text for he judges by the thing it
 * stands on, so his guess tells nothing.
 */
import type { Find, Layer } from '../ruin/types.ts';
import { words } from '../text/english.ts';
import type { Support } from '../text/types.ts';
import { goesOn, thingsIn } from './dig.ts';
import { layerAt } from './layers.ts';
import { ON_THE_SURFACE } from './rules.ts';
import type { State, TeamState } from './state.ts';
import type { Table } from './table.ts';
import type { TeamReport } from './types.ts';

const ROAD = ['On the road. The mules eat better than we do.', 'Still on the way. Two of the men know a shorter road, so it will be longer.', 'We go tomorrow and arrive when we arrive.', 'Tents down, tents up. Nothing dug.', 'The carts have arrived. The tea has not.'];
const CLEARING_ = ['Trees first. Every root has its own opinion.', 'We cut, we burn, we cut. Below that there will be a mound.', 'Three days of thorns. The square is clear.'];
const NOTHING = ['Earth, and under it earth.', 'A clean week. Nobody lost a tool and nobody found one.', 'It goes down well when there is nothing in it.', 'My brother in law dug a well once that had more in it.', 'Quiet ground. We made good depth.'];
const SILT = ['Silt. The river was here and nobody else.', 'Water laid this down. You can see each spring in it, if you kneel.', 'Mud from the river, fine as flour.'];
const SAND = ['Sand. We dig a square and by morning it is a bowl.', 'Blown sand, and it keeps on blowing.', 'Sand again. It does not count as digging.'];
const WASH = ['Slope wash. It has come down from up there, so nothing in it is where it was.', 'Rain has carried this here, a bit every winter.'];
const ASHFALL = ['Grey, and light in the hand. This fell out of the sky in one day.', 'Ash, but no fire here. It came from a mountain.'];
const SEA = ['Sand with shells in it. The sea was here.', 'The sea has been over this. It left its floor behind.'];
const BURNT = ['Black, and red clay in it. The roof came down burning.', 'Ash everywhere, and under it the floor as they left it.', 'Fire. The men have stopped singing.', 'Charcoal. One can still see which way the beams lay.'];
const FALLEN = ['Walls that fell and stayed where they fell. Nobody came to clear them.', 'Rubble. Somebody lived beside this and did not mind.', 'The walls lie on their faces. They did not come down one by one.'];
const FLOORS = ['Floors, one on the other, like the skins of an onion.', 'They swept this floor and laid the next one on it. Many times.', 'A good floor. I would live on it.', 'Floor after floor. We go slowly here.', 'People lived here for a long time and were tidy.'];
const GREAT = ['Walls as thick as I am tall. Not a farmer.', 'Good walls, straight, with corners. Somebody paid for them.', 'This was something large.'];
const RUBBISH = ['A rubbish heap. It smells, after all that time.', 'They threw it here, year after year. So do we, at home.', 'What nobody wanted, all of it. This is where I would look, if I were you.'];
const GRAVES = ['Graves. We work with brushes now and nobody talks.', 'People lie here. The men have taken their hats off.', 'Another grave. The men have asked for a day off and I have given it.'];
const GROUND = ['This is ground nobody has touched. There is nothing under it but more of it.', 'The end. Below this there were only animals.', 'Clean ground. We are through the whole of it, top to bottom.'];
const GOAL = ['That is as deep as you wanted it.', 'We are down where you said. Tell me what comes next.', 'Done as ordered. I would have gone on, but it is your money.'];
const WALKED = ['We have walked all of it, in lines, like people who have lost a ring.', 'You see the walls best in the evening, when the sun is low. I have drawn what I saw.', 'Walked and drawn. The goats helped.', 'Some of these lines are walls. Some are only where the sheep go.'];
const WASHED = ['The rain has had the earth off it. It was not lying there when we first came.', 'In a gully, and the gully is new. Rain works for nothing.', 'The winter has dug there before us.', 'Washed out. Another few winters and the river would have had it.'];
const FOREST = ['Under these trees one sees one tree at a time. I have drawn what there was.', 'Roots, moss, and now and then a stone that is too straight.'];
/** What he sees and no more: whose they were he would not know. */
const BENCHES = ['Benches of clay along the walls, and too low for grown men. I sat down on one. It took two people to get me up.', 'A room with a bench all round it, no higher than my knee. Too low for grown men. My nephew fits.', 'There are benches here for people half as high as we are.', 'Low benches along the walls. The men have tried every one of them and none was made for them.', 'Somebody has built benches and forgotten that people have legs.'];
const FIRE_AND_ARROWS = ['Arrowheads in the ash. I have stopped asking what happened here.', 'Points, bent ones. They were shot, not dropped.'];

/** By what it is written on, and always the same prejudice: he has never been right about one of them. */
const WRITTEN: Partial<Record<Support, string[]>> = {
  tablet: ['Clay with scratches. A prayer, if you ask me. Small writing is always prayers.', 'More of the little clay cushions. Somebody was praying a great deal.', 'A piece of clay with hen tracks on it. I have put it in your box.'],
  potsherd: ['A sherd with writing. The potter signed it.', 'Somebody wrote on a broken pot. My uncle did that too, when he was drunk.'],
  vessel: ['A jar with writing round it. It says what was in it, surely. Honey.', 'Writing on a pot. A present for a wedding.'],
  stela: ['A stone with writing. A king, with stones it is always a king.', 'A big stone, written all over. Laws, I would say.'],
  wall: ['Letters on a building stone. The mason could not keep it to himself.', 'A block with writing. The name of the mason.'],
  rock: ['Writing on the living rock. A shepherd did that.'],
  statue: ['Somebody in stone, with writing on him. His tailor.', 'A piece of a stone person, and somebody has written on it. One should not lend out statues.'],
  seal: ['A little stone with a hole and pictures. A bead for a child.', 'A bead with scratches. My daughter has nicer ones.'],
  bronze: ['A bronze thing with writing. The price, I think.'],
  lead: ['Lead, with scratches. I have washed my hands. One does not open these.'],
  coin: ['A coin. It was in the sieve, not in my pocket.'],
  cylinder: ['A clay barrel, written all round. A calendar.'],
};
/** So many of one kind in a week are no longer a single thing to be wrong about. */
const HEAP = 4;
const HEAPS: Partial<Record<Support, string[]>> = {
  potsherd: ['{n} sherds with writing in one week. That is not a potter any more, that is a habit.', 'They lie about in here like nutshells, {n} of them, and every one is scratched.', '{n} broken pots, and somebody could not leave one of them in peace.', '{n} sherds with scratches. If these are signatures, they were very proud of their pots.'],
  tablet: ['{n} of the little clay cushions. They prayed a great deal here, if you ask me.', 'Clay with scratches, {n} pieces. We have run out of cotton wool and use socks.', '{n} pieces of clay with hen tracks. The hen was busy.'],
  stela: ['{n} stones with writing. So many kings, and not one of them could sweep.', '{n} written stones in a week. One stumbles over them.'],
  vessel: ['{n} jars with writing round them. A great deal of honey.', 'Writing on pots, {n} of them. One wedding after the other.'],
};
/** That scratches are the same he can see like anybody else. */
const ALIKE = ['{n} of them begin with the same scratches. I have laid them side by side for you.', 'The same scratches at the head of {n} of them. Either there was much to say about it or little else.', 'And {n} begin alike, scratch for scratch. I looked twice.'];

/** How many of these pieces begin with the same three signs, as far as one can see them: the largest such lot. */
function alike(t: Table, finds: readonly Find[]): number {
  const by = new Map<string, number>();
  for (const f of finds) {
    const head = t.ruins.signs(f).filter((x) => x.version === 0 && x.line === 0 && x.nth < 3);
    if (head.length < 3 || head.some((x) => x.legible < 0.5)) continue;
    const key = head.map((x) => x.token.sign).join();
    by.set(key, (by.get(key) ?? 0) + 1);
  }
  return Math.max(0, ...by.values());
}

const isGreat = (t: Table, mound: number, l: Layer): boolean => {
  const q = l.quarter < 0 ? undefined : t.mound(mound).at.plan.quarters[l.quarter]!.kind;
  return q === 'palace' || q === 'temple' || q === 'archive' || q === 'wall' || q === 'gate';
};

const counted = (line: string, n: number): string => line.replace('{n}', words(n)).replace(/^./, (c) => c.toUpperCase());

export function foremanSays(t: Table, s: State, team: TeamState, r: TeamReport): string {
  const say = (list: readonly string[], key: string): string => {
    // Not what he said the last time there was the same to say: he goes round his sayings, beginning anywhere.
    const n = s.year * 31 + s.week * 7 + team.team * 3;
    return list[(t.rng.fork('foreman', key).int(list.length) + n) % list.length]!;
  };
  if (team.how === 'walk') {
    if (!r.done) return say(ROAD, 'road');
    const stones = r.pieces.length > 0 ? ` And ${r.pieces.length === 1 ? 'a stone' : `${r.pieces.length} things`} with scratches on ${r.pieces.length === 1 ? 'it' : 'them'}, lying about for anybody.` : '';
    // What lies deeper than the turf was under the earth when they first came here.
    const washed = r.pieces.some((p) => s.pieces[p]!.depth >= ON_THE_SURFACE) ? ` ${say(WASHED, 'washed')}` : '';
    return say(t.mound(team.mound).at.state === 'in-forest' ? [...FOREST, ...WALKED] : WALKED, 'walked') + stones + washed;
  }
  if (r.contexts.length === 0) return team.clearing > 0 || r.to === undefined ? say(team.road > 0 || team.clearing <= 0 ? ROAD : CLEARING_, 'road') : say(NOTHING, 'nothing');
  const written = r.pieces.map((p) => t.ruins.find(s.pieces[p]!.find)!);
  const layers = r.contexts.map((c) => layerAt(t, s.contexts[c]!));
  // He says it once of a room, and before anything else.
  const low = r.contexts.filter((c) => !s.benches.includes(c) && thingsIn(t, s, s.contexts[c]!).some((x) => x.thing === 'seat'));
  s.benches = [...s.benches, ...low];
  const benches = low.length > 0 ? `${say(BENCHES, 'benches')} ` : '';
  // What he talks about is what was most of the week, but writing, fire and the dead come first.
  if (written.length > 0) {
    const lots = Object.entries(HEAPS).map(([support, lines]) => ({ support, lines, of: written.filter((f) => f.support === support) }));
    const heap = lots.reduce((a, b) => (b.of.length > a.of.length ? b : a));
    if (heap.of.length < HEAP) return benches + say(WRITTEN[written[0]!.support] ?? ['Something with writing. It is in your box.'], `written ${written[0]!.support}`);
    const k = alike(t, heap.of);
    return `${benches}${counted(say(heap.lines, `heap ${heap.support}`), heap.of.length)}${k > 2 && k < heap.of.length ? ` ${counted(say(ALIKE, 'alike'), k)}` : ''}`;
  }
  if (benches !== '') return benches.trim();
  if (r.done && layers.at(-1)!.soil === 'virgin soil') return say(GROUND, 'ground');
  const arrows = layers.some((l) => l.ash > 0.25 && l.things.some((x) => x.thing === 'arrow'));
  if (arrows) return say(FIRE_AND_ARROWS, 'arrows');
  if (layers.some((l) => l.ash > 0.25)) return say(BURNT, 'burnt');
  const thick = layers.reduce((a, b) => (b.bottom - b.top > a.bottom - a.top ? b : a));
  const kind = thick.quarter < 0 ? undefined : t.mound(team.mound).at.plan.quarters[thick.quarter]!.kind;
  if (kind === 'cemetery') return say(GRAVES, 'graves');
  if (thick.soil === 'river silt') return say(SILT, 'silt');
  if (thick.soil === 'sea sand') return say(SEA, 'sea');
  if (thick.soil === 'blown sand') return say(SAND, 'sand');
  if (thick.soil === 'slope wash') return say(WASH, 'wash');
  if (thick.soil === 'volcanic ash') return say(ASHFALL, 'ashfall');
  if (r.done) return say(GOAL, 'goal');
  if (kind === 'dump') return say(RUBBISH, 'rubbish');
  if (thick.soil === 'fallen walls' || thick.soil === 'rubble') return say(FALLEN, 'fallen');
  if (isGreat(t, team.mound, thick)) {
    // Which way it goes on he knows only where the whole square is open.
    const goes = team.how === 'square' && r.to! >= thick.bottom - 1e-6 ? goesOn(t, team.mound, team.square, thick) : [];
    return `${say(GREAT, 'great')}${goes.length > 0 ? ` It goes on to the ${goes.length === 1 ? goes[0] : `${goes.slice(0, -1).join(', ')} and ${goes.at(-1)}`}.` : ''}`;
  }
  if (thick.floors > 0) return say(FLOORS, 'floors');
  return say(NOTHING, 'nothing');
}
