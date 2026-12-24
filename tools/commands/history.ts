import { makePlanet } from '../../src/planet/index.ts';
import { cellAtLatLon } from '../../src/planet/grid.ts';
import { BIOMES, type Planet } from '../../src/planet/types.ts';
import { Chronicle, makeHistory, POP_UNIT, TECHS, type HEvent, type History, type NameRef, type NameSeed, type PersonId, type PolityId, type SettlementId, type TreatyTerm } from '../../src/history/index.ts';
import { num, str, type Args, type Command } from '../args.ts';
import { Raster, type Colour } from '../raster.ts';

const cap = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);
const list = (xs: readonly string[]): string => (xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`);

/** Stand-in for a word nobody can explain any more. */
function opaque(k: number): string {
  const c = ['k', 't', 'm', 'n', 's', 'r', 'l', 'h', 'd', 'g', 'p', 'z'];
  const v = ['a', 'u', 'i', 'e', 'o'];
  let x = (Math.imul(k + 7, 2654435761) >>> 0) % 216000;
  let out = '';
  for (let i = 0; i < 3; i++) {
    out += c[x % 12]! + v[Math.floor(x / 12) % 5]!;
    x = Math.floor(x / 60);
  }
  return cap(out);
}

/** Names as an English speaker would explain them: the languages are made later. */
export class Glosses {
  constructor(private readonly h: History, private readonly planet: Planet) {}

  seed(s: NameSeed, key: number, depth = 0): string {
    const m = s.motive;
    if (depth > 6) return '?';
    switch (m.t) {
      case 'describe':
      case 'epithet':
        return m.concepts.map(cap).join('-');
      case 'after':
        return this.of(m.name, depth + 1) + (m.generic ? `-${m.generic}` : '');
      case 'transfer':
        return `${cap(m.mod)} ${this.of(m.of, depth + 1)}`;
      case 'theophoric':
        return `${this.of({ t: 'deity', id: m.deity }, depth + 1)}-${m.concept}`;
      case 'namesake':
      case 'inherited':
        return this.of(m.of, depth + 1);
      case 'opaque':
        return opaque(key);
    }
  }

  of(r: NameRef, depth = 0): string {
    const { h } = this;
    switch (r.t) {
      case 'person':
        return this.seed(h.persons[r.id]!.name, r.id, depth);
      case 'settlement':
        return this.seed(h.settlements[r.id]!.name, 1000 + r.id, depth);
      case 'polity':
        return this.seed(h.polities[r.id]!.name, 2000 + r.id, depth);
      case 'people':
        return this.seed(h.communities[r.id]!.name, 3000 + r.id, depth);
      case 'deity':
        return this.seed(h.deities[r.id]!.name, 4000 + r.id, depth);
      case 'landmark': {
        const l = this.planet.landmarks[r.id]!;
        return `${cap(l.traits[0] ?? 'big')}-${l.kind}`;
      }
      case 'month':
        return `month ${r.id + 1}`;
      case 'small':
        return this.seed(r.seed, 0, depth);
    }
  }

  person(id: PersonId): string {
    if (id < 0) return 'nobody known';
    const p = this.h.persons[id]!;
    return this.of({ t: 'person', id }) + (p.epithet ? ` (${p.epithet.join('-')})` : '');
  }
  town(id: SettlementId): string {
    return id < 0 ? 'nowhere' : `${this.of({ t: 'settlement', id })}#${id}`;
  }
  state(id: PolityId): string {
    return id < 0 ? 'nobody' : `${this.of({ t: 'polity', id })}[${id}]`;
  }
  people(id: number): string {
    return `${this.of({ t: 'people', id })}<${id}>`;
  }
  god(id: number): string {
    return `${this.of({ t: 'deity', id })} (${this.h.deities[id]!.domains[0]})`;
  }
}

/** One plain sentence for an event. */
export function tell(g: Glosses, h: History, e: HEvent): string {
  const term = (t: TreatyTerm): string => {
    switch (t.t) {
      case 'border':
        return `the border is ${g.of({ t: 'landmark', id: t.landmark })}`;
      case 'tribute':
        return `${g.state(t.payer)} pays ${t.amount} ${t.good}`;
      case 'marriage':
        return `${g.person(t.person)} marries ${g.person(t.to)}`;
      case 'hostage':
        return `${g.person(t.person)} goes as a hostage`;
      case 'return-captives':
        return 'captives are returned';
      case 'free-passage':
        return `free passage for ${t.good}`;
      case 'mutual-aid':
        return 'mutual aid';
      case 'years':
        return `for ${t.n} years`;
    }
  };
  const some = (ids: readonly number[]): string => (ids.length > 3 ? `${ids.slice(0, 3).map((t) => g.town(t)).join(', ')} and ${ids.length - 3} more` : list(ids.map((t) => g.town(t))));
  switch (e.t) {
    case 'migration':
      return `${e.people} of the ${g.people(e.comm)} leave their country (${e.why})`;
    case 'split':
      return `${g.people(e.comm)} part from ${g.people(e.from)}`;
    case 'shift':
      return `${g.people(e.comm)} give up their language for that of ${g.people(e.to)}`;
    case 'absorbed':
      return `${g.people(e.comm)} are absorbed by ${g.people(e.by)}`;
    case 'founding':
      return `${g.town(e.settlement)} founded by ${g.people(e.by)}${e.person >= 0 ? ` under ${g.person(e.person)}` : ''}${e.mother >= 0 ? ` from ${g.town(e.mother)}` : ''}`;
    case 'abandonment':
      return `${g.town(e.settlement)} abandoned (${e.why})`;
    case 'state':
      return `${g.person(e.person)} founds ${g.state(e.polity)} at ${g.town(e.settlement)}${e.from >= 0 ? ` out of ${g.state(e.from)}` : ''}`;
    case 'state-end':
      return `end of ${g.state(e.polity)} (${e.cause}${e.by >= 0 ? ` by ${g.state(e.by)}` : ''})`;
    case 'accession':
      return `${g.person(e.person)} takes the throne of ${g.state(e.polity)} (${e.how})${e.after >= 0 ? ` after ${g.person(e.after)}` : ''}`;
    case 'death':
      return `${g.person(e.person)} dies (${e.how})`;
    case 'marriage':
      return `${g.person(e.a)} of ${g.state(e.between[0])} marries ${g.person(e.b)} of ${g.state(e.between[1])}`;
    case 'war':
      return `war of ${g.state(e.attacker)} on ${g.state(e.defender)} over ${e.why}, until ${e.endYear}: ${e.outcome === 'draw' ? 'undecided' : `${e.outcome} wins`}`;
    case 'battle':
      return `battle near ${g.town(e.near)}: ${g.state(e.winner)} under ${g.person(e.commanders[0])} beats ${g.state(e.loser)}, ${e.dead} dead`;
    case 'siege':
      return `${g.state(e.by)} besieges ${g.town(e.settlement)} for ${e.months} months: ${e.taken ? 'taken' : 'holds out'}`;
    case 'sack':
      return `${e.by >= 0 ? g.state(e.by) : 'strangers'} sack ${e.burned ? 'and burn ' : ''}${g.town(e.settlement)}, ${e.dead} dead`;
    case 'raid':
      return `${g.people(e.by)} raid ${g.town(e.settlement)}`;
    case 'conquest':
      return `${g.state(e.by)} takes ${g.town(e.settlement)} from ${g.state(e.from)}`;
    case 'treaty':
      return `${e.kind} between ${g.state(e.a)} and ${g.state(e.b)}: ${e.terms.map(term).join('; ')}`;
    case 'tribute':
      return `${g.state(e.from)} sends ${list(e.goods.map((x) => `${x.amount} ${x.good}`))} to ${g.state(e.to)}`;
    case 'rebellion':
      return `${g.town(e.settlement)} rises against ${g.state(e.polity)}${e.leader >= 0 ? ` under ${g.person(e.leader)}` : ''}: ${e.success ? 'succeeds' : 'fails'}`;
    case 'deportation':
      return `${e.people} ${g.people(e.comm)} deported from ${g.town(e.from)} to ${g.town(e.to)}`;
    case 'building':
      return `${e.by >= 0 ? g.person(e.by) : 'the town'} ${e.again ? 'rebuilds' : 'builds'} a ${e.what} at ${g.town(e.settlement)}`;
    case 'invention':
      return `${e.tech} begins among ${g.people(e.comm)}`;
    case 'adoption':
      return `${g.people(e.comm)} learn ${e.tech} from ${g.people(e.from)}`;
    case 'writing': {
      const t = h.traditions[e.tradition]!;
      return `writing ${t.how} at ${g.town(e.settlement)} for ${t.purpose}${t.parent >= 0 ? ` after tradition ${t.parent}` : ''}`;
    }
    case 'cult':
      return `${g.god(e.deity)} comes to ${g.town(e.settlement)} from ${g.people(e.from)}${e.identifiedWith >= 0 ? `, taken for ${g.god(e.identifiedWith)}` : ''}`;
    case 'erasure':
      return `${g.person(e.by)} has the name of ${g.person(e.of)} struck from the monuments of ${g.state(e.polity)}`;
    case 'reform':
      return `${g.person(e.person)} of ${g.state(e.polity)} reforms the ${e.what}`;
    case 'famine':
      return `famine (${e.because}, severity ${e.severity})`;
    case 'plague':
      return `plague from ${g.town(e.origin)}, ${e.settlements.length} towns, severity ${e.severity}`;
    case 'flood':
      return `flood at ${some(e.settlements)}, severity ${e.severity}`;
    case 'quake':
      return `earthquake at ${some(e.settlements)}, severity ${e.severity}`;
    case 'eruption':
      return `eruption near ${some(e.settlements) || 'nobody'}, size ${e.severity}`;
    case 'eclipse':
      return `the sun goes dark over ${some(e.settlements)}`;
    case 'comet':
      return 'a comet';
    case 'newstar':
      return 'a new star';
    case 'silence':
      return `nobody writes at ${g.town(e.settlement)} any more`;
  }
}

// -- Maps -------------------------------------------------------------------------------------------------------------

const GROUND: Record<string, [number, number, number]> = {
  ocean: [214, 224, 230], shelf: [222, 231, 235], lake: [190, 212, 226], ice: [246, 248, 250], tundra: [214, 216, 208], taiga: [196, 206, 190], steppe: [222, 220, 186],
  'temperate-forest': [196, 212, 182], 'temperate-rainforest': [182, 204, 184], mediterranean: [216, 216, 172], desert: [238, 228, 200], 'cold-desert': [228, 222, 208],
  savanna: [220, 214, 170], 'dry-forest': [204, 210, 164], rainforest: [176, 202, 170], alpine: [204, 200, 198], wetland: [184, 208, 198],
};

const hue = (h: number, s: number, l: number): [number, number, number] => {
  const a = s * Math.min(l, 1 - l);
  const f = (n: number): number => {
    const k = (n + h * 12) % 12;
    return 255 * (l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)));
  };
  return [f(0), f(8), f(4)];
};

/** Peoples in a hue per family, states as dark outlines and a tint, towns as dots. */
export function drawMap(planet: Planet, h: History, year: number, width: number): Raster {
  const c = new Chronicle(planet, h);
  const height = width >> 1;
  const r = new Raster(width, height);
  const shot = c.snapshotAt(year);
  const root = (id: number): number => {
    let x = id;
    while (h.communities[x]!.parent >= 0) x = h.communities[x]!.parent;
    return x;
  };
  const cells = new Int32Array(width * height);
  let hint = -1;
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      hint = cellAtLatLon(planet.grid, (0.5 - (y + 0.5) / height) * Math.PI, ((x + 0.5) / width - 0.5) * 2 * Math.PI, hint);
      cells[y * width + x] = hint;
    }
  const at = (x: number, y: number): number => c.landIndex(cells[Math.min(height - 1, y) * width + (x % width)]!);
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const cell = cells[y * width + x]!;
      const i = c.landIndex(cell);
      const ground = GROUND[BIOMES[planet.biome[cell]!]!]!;
      if (i < 0) {
        r.dot(x, y, ground);
        continue;
      }
      const m = shot.comm[i]!;
      const p = shot.polity[i]!;
      const relief = 1 - Math.min(0.4, Math.max(0, planet.roughness[cell]! - 1.4) * 0.09);
      let col: [number, number, number] = m < 0 ? ground : hue((root(m) * 0.381966) % 1, 0.5, 0.74 + (((m * 0.618) % 1) - 0.5) * 0.16);
      if (p >= 0) {
        const t = hue((p * 0.618) % 1, 0.6, 0.4);
        if ((x + y) % 5 < 2) col = [col[0] * 0.35 + t[0] * 0.65, col[1] * 0.35 + t[1] * 0.65, col[2] * 0.35 + t[2] * 0.65];
      }
      r.dot(x, y, [col[0] * relief, col[1] * relief, col[2] * relief]);
      if (planet.riverAt[cell]! >= 0 && planet.discharge[cell]! > 150) r.dot(x, y, [70, 120, 190], 0.45);
      for (const j of [at(x + 1, y), at(x, y + 1)]) {
        if (j < 0 || j === i) continue;
        if (shot.polity[j] !== p) r.dot(x, y, [30, 20, 20], 0.9);
        else if (shot.comm[j] !== m) r.dot(x, y, [90, 80, 80], 0.45);
      }
    }
  const seats = new Set(c.statesAt(year).map((p) => c.capitalOf(p, year)));
  for (const id of c.townsAt(year)) {
    const cell = c.town(id).cell;
    const x = (planet.grid.lon[cell]! / (2 * Math.PI) + 0.5) * width;
    const y = (0.5 - planet.grid.lat[cell]! / Math.PI) * height;
    const size = (0.6 + Math.sqrt(c.populationOf(id, year)) / 60) * (width / 1400);
    r.disc(x, y, size + 0.8, [255, 255, 255]);
    r.disc(x, y, size, seats.has(id) ? [170, 20, 20] : [20, 20, 20]);
  }
  r.text(6, 6, `year ${year}   peoples ${c.peoplesAt(year).length}   towns ${c.townsAt(year).length}   states ${c.statesAt(year).length}`, [0, 0, 0]);
  return r;
}

// -- Reports ----------------------------------------------------------------------------------------------------------

const biggest = (h: History, p: PolityId, c: Chronicle): number => {
  let most = 0;
  const s = h.polities[p]!;
  for (let y = s.founded; y < s.ended; y += 25) most = Math.max(most, c.townsOf(p, y).length);
  return most;
};

function digest(c: Chronicle, g: Glosses): void {
  const { history: h } = c;
  const line = (s = ''): void => console.log(s);
  const { endYear, presentYear } = h.options;
  line(`years 0 to ${endYear}, present ${presentYear}; doom: ${h.doom.kind} from ${h.doom.from}`);
  line(`${h.communities.length} peoples, ${h.settlements.length} towns, ${h.polities.length} states, ${h.persons.length} persons, ${h.deities.length} gods, ${h.traditions.length} writing traditions, ${h.routes.length} routes, ${h.events.length} events`);
  const n = new Map<string, number>();
  for (const e of h.events) n.set(e.t, (n.get(e.t) ?? 0) + 1);
  line([...n].sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${v}`).join(', '));
  line('\nyear  people(M)  peoples  families  towns  biggest town        states  biggest state');
  const root = (id: number): number => (h.communities[id]!.parent < 0 ? id : root(h.communities[id]!.parent));
  for (let y = 0; y <= endYear; y += 500) {
    const year = Math.min(y, endYear - 1);
    const shot = c.snapshotAt(year);
    const people = (shot.pop.reduce((a, b) => a + b, 0) * POP_UNIT) / 1e6;
    const peoples = c.peoplesAt(year);
    const towns = c.townsAt(year).sort((a, b) => c.populationOf(b, year) - c.populationOf(a, year));
    const states = c.statesAt(year).sort((a, b) => c.townsOf(b, year).length - c.townsOf(a, year).length);
    line(
      `${String(year).padStart(4)}  ${people.toFixed(2).padStart(8)}  ${String(peoples.length).padStart(7)}  ${String(new Set(peoples.map(root)).size).padStart(8)}  ${String(towns.length).padStart(5)}  ${(towns.length ? `${g.town(towns[0]!)} ${c.populationOf(towns[0]!, year)}` : '-').padEnd(34)}  ${String(states.length).padStart(4)}  ${states.length ? `${g.state(states[0]!)} ${c.kindOf(states[0]!, year)} of ${c.townsOf(states[0]!, year).length}` : '-'}`,
    );
  }
  line('\nStates that mattered');
  const weight = (p: PolityId): number => (h.polities[p]!.ended - h.polities[p]!.founded) * Math.sqrt(biggest(h, p, c));
  for (const p of h.polities.map((x) => x.id).sort((a, b) => weight(b) - weight(a)).slice(0, 14)) {
    const s = h.polities[p]!;
    line(
      `  ${s.founded}-${s.ended} ${g.state(p)} of the ${g.people(s.people[0]!.comm)}: ${s.kind.map((k) => `${k.what} ${k.from}`).join(', ')}; ${s.reigns.length} rulers in ${c.dynasties(p).length} houses, at most ${biggest(h, p, c)} towns; ${s.writing.length ? `writes from ${s.writing[0]!.from}` : 'no writing'}; ends by ${s.end?.cause}${s.end?.by !== undefined ? ` (${g.state(s.end.by)})` : ''}`,
    );
  }
  line('\nOldest towns');
  const age = (t: SettlementId): number => (h.settlements[t]!.abandoned < 0 ? endYear : h.settlements[t]!.abandoned) - h.settlements[t]!.founded;
  for (const t of h.settlements.map((x) => x.id).sort((a, b) => age(b) - age(a)).slice(0, 10)) {
    const s = h.settlements[t]!;
    const sacks = c.eventsOfTown(t).filter((e) => e.t === 'sack' || e.t === 'raid');
    line(
      `  ${g.town(t)} ${s.founded}-${s.abandoned < 0 ? 'the end' : s.abandoned}: peak ${Math.max(...s.population)}, ${s.people.length} peoples, ${new Set(s.rule.map((r) => r.polity)).size} masters, sacked ${sacks.length} times (${sacks.filter((e) => e.t === 'sack' && e.burned).length} burned), ${s.works.length} works`,
    );
  }
  line('\nGreatest events');
  for (const e of greatest(h.events, 28)) line(`  ${e.year} [${e.weight}] ${tell(g, h, e)}${e.causes.length ? `  <- ${e.causes.map((x) => `${h.events[x]!.year} ${h.events[x]!.t}`).join(', ')}` : ''}`);
  line('\nTechniques: first, where, how many peoples had it by 3000, 4500, the end');
  for (const t of TECHS) {
    const all = h.techs.filter((x) => x.tech === t);
    if (all.length === 0) continue;
    line(`  ${t.padEnd(10)} ${String(all[0]!.year).padStart(4)}  own inventions ${all.filter((x) => x.from < 0).length}, taken over ${all.filter((x) => x.from >= 0).length}; ${[3000, 4500, endYear].map((y) => all.filter((x) => x.year <= y).length).join(', ')}`);
  }
  line('\nWriting');
  for (const t of h.traditions) line(`  ${t.id}: ${t.year}-${t.ended} ${t.how} at ${g.town(t.at)} by the ${g.people(t.comm)} for ${t.purpose}${t.parent >= 0 ? `, from ${t.parent}` : ''}${t.inventor !== undefined ? `, by ${g.person(t.inventor)}` : ''}; used by ${new Set(h.polities.filter((p) => p.writing.some((x) => x.tradition === t.id)).map((p) => p.id)).size} states`);
  line('\nPeoples: founders and their descent at the end');
  const alive = c.peoplesAt(endYear - 1);
  for (const f of h.communities.filter((x) => x.parent < 0)) line(`  ${g.people(f.id)}: ${h.communities.filter((x) => root(x.id) === f.id).length} in all, ${alive.filter((x) => root(x) === f.id).length} at the end`);
  const chain: string[] = [];
  for (let x = h.last; x >= 0; x = h.communities[x]!.parent) chain.push(`${g.people(x)} ${h.communities[x]!.born}${h.communities[x]!.speech.filter((s) => s.t === 'shift').map((s) => ` (from ${s.from} the speech of ${g.people(s.of!)})`).join('')}`);
  line(`\nThe last speaker's people: ${chain.join(' <- ')}`);
  line(`Languages lost: ${[0.25, 0.5, 0.75, 1].map((q) => `${Math.round(q * 100)}% by ${h.silence[Math.max(0, Math.ceil(q * h.silence.length) - 1)]?.lost}`).join(', ')}`);
}

/** The weightiest events, without twenty of the same kind: each one chosen makes the next of its kind a little less remarkable. */
function greatest(events: readonly HEvent[], n: number): HEvent[] {
  const seen = new Map<string, number>();
  const best = new Map<string, HEvent[]>();
  for (const e of events) best.set(e.t, [...(best.get(e.t) ?? []), e]);
  for (const list of best.values()) list.sort((a, b) => b.weight - a.weight || a.id - b.id);
  const out: HEvent[] = [];
  while (out.length < n) {
    let top: HEvent | undefined;
    let most = -1;
    for (const [t, list] of best) {
      const k = seen.get(t) ?? 0;
      const e = list[k];
      if (e && e.weight - 0.06 * k > most) {
        most = e.weight - 0.06 * k;
        top = e;
      }
    }
    if (!top) break;
    seen.set(top.t, (seen.get(top.t) ?? 0) + 1);
    out.push(top);
  }
  return out.sort((a, b) => a.id - b.id);
}

function biography(c: Chronicle, g: Glosses, id: SettlementId): void {
  const { history: h, planet } = c;
  const t = c.town(id);
  console.log(`${g.town(id)}, founded ${t.founded} by the ${g.people(t.founder)}, ${t.abandoned < 0 ? 'inhabited to the end' : `abandoned ${t.abandoned}`}`);
  console.log(`cell ${t.cell} (${BIOMES[planet.biome[t.cell]!]}, ${Math.round(planet.elevation[t.cell]!)} m), patron ${g.god(t.patron)}`);
  console.log(`peoples: ${t.people.map((p) => `${p.from} ${g.people(p.comm)}`).join(', ')}`);
  console.log(`masters: ${t.rule.map((p) => `${p.from} ${g.state(p.polity)}`).join(', ')}`);
  console.log(`inhabitants: ${t.population.filter((_, k) => k % 8 === 0).map((p, k) => `${t.founded + k * 200}: ${p}`).join(', ')}`);
  console.log(`works: ${t.works.map((x) => `${x.kind} ${x.built}${x.history.map((y) => ` ${y.what} ${y.year}`).join(',')}`).join('; ')}`);
  for (const e of c.eventsOfTown(id)) if (e.t !== 'eclipse') console.log(`  ${e.year} ${tell(g, h, e)}`);
}

function story(c: Chronicle, g: Glosses, id: PolityId): void {
  const { history: h } = c;
  const s = c.state(id);
  console.log(`${g.state(id)} of the ${g.people(s.people[0]!.comm)}, ${s.founded} to ${s.ended}`);
  let house = -1;
  for (const r of s.reigns) {
    if (r.dynasty !== house) console.log(`House ${(house = r.dynasty) + 1}`);
    const p = c.person(r.person);
    const kin = p.father >= 0 ? `, child of ${g.person(p.father)}` : '';
    const t = Object.entries(p.traits).sort((a, b) => Math.abs(b[1] - 0.5) - Math.abs(a[1] - 0.5)).slice(0, 2).map(([k, v]) => (v > 0.5 ? k : `not ${k}`));
    console.log(` ${r.from}-${r.to} ${g.person(r.person)} (${p.sex}${kin}; aged ${r.from - p.born}; ${t.join(', ')}): ${r.how}, ${r.end}${r.erasedBy ? `, name struck out by ${g.person(r.erasedBy.person)}` : ''}`);
    for (const e of c.eventsOfState(id)) {
      if (e.year < r.from || e.year >= Math.max(r.to, r.from + 1) || e.weight < 0.2 || e.t === 'accession' || e.t === 'eclipse' || (e.t === 'death' && e.person === r.person)) continue;
      console.log(`     ${e.year} ${tell(g, h, e)}`);
    }
  }
  console.log(`End: ${s.end?.cause}${s.end?.by !== undefined ? ` by ${g.state(s.end.by)}` : ''}`);
}

function run(args: Args): void {
  const seed = str(args, 'seed', 'tell');
  const t0 = performance.now();
  const planet = makePlanet(seed, { freq: num(args, 'freq', 64) });
  const t1 = performance.now();
  const h = makeHistory(planet, args['end'] ? { endYear: num(args, 'end', 6000) } : {});
  const t2 = performance.now();
  const c = new Chronicle(planet, h);
  const g = new Glosses(h, planet);
  console.log(`seed ${seed}: planet ${Math.round(t1 - t0)} ms, history ${Math.round(t2 - t1)} ms`);
  const out = str(args, 'out', `out/history-${seed}`);
  const width = num(args, 'width', 1600);
  let asked = false;
  if (args['map']) {
    asked = true;
    for (const year of str(args, 'map', '3500').split(',').map(Number)) {
      const file = `${out}-${year}.png`;
      drawMap(planet, h, year, width).save(file);
      console.log(file);
    }
  }
  if (args['film']) {
    asked = true;
    const years: number[] = [];
    for (let y = 0; y < h.options.endYear; y += 500) years.push(y);
    const w = Math.round(width / 2);
    const sheet = new Raster(w * 3, Math.ceil(years.length / 3) * (w >> 1), [255, 255, 255] as Colour);
    years.forEach((y, k) => sheet.blit(drawMap(planet, h, y, w), (k % 3) * w, Math.floor(k / 3) * (w >> 1)));
    sheet.save(`${out}-film.png`);
    console.log(`${out}-film.png`);
  }
  if (args['town']) {
    asked = true;
    biography(c, g, num(args, 'town', 0));
  }
  if (args['reign']) {
    asked = true;
    const given = Number(args['reign']);
    const best = h.polities.map((p) => p.id).sort((a, b) => h.polities[b]!.reigns.length * biggest(h, b, c) - h.polities[a]!.reigns.length * biggest(h, a, c))[0]!;
    story(c, g, Number.isFinite(given) ? given : best);
  }
  if (args['years']) {
    asked = true;
    const [a, b] = str(args, 'years', '3000-3050').split('-').map(Number);
    for (const e of c.eventsBetween(a!, b!)) if (e.weight >= num(args, 'least', 0.2)) console.log(`${e.year} [${e.weight}] ${tell(g, h, e)}`);
  }
  if (!asked || args['digest']) digest(c, g);
}

const command: Command = { name: 'history', summary: 'peoples, towns, states and wars of a seed: digest, --map year, --film, --town id, --reign [id], --years a-b', run };
export default command;
