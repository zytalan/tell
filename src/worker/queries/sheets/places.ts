/** Where things are and what sort of thing they are, in words. */
import { EPITHETS } from '../../../history/naming.ts';
import type { CommId, Person, PersonRole, PolityId, SettlementId } from '../../../history/types.ts';
import { BIOMES, type CellId, type Landmark, type LandmarkKind } from '../../../planet/types.ts';
import type { World } from '../../../world.ts';
import { country } from '../prose.ts';
import { rich, type Place, type Rich } from '../rich.ts';
import type { Teller } from '../teller.ts';

/** The middle of some cells and how much of the globe one has to see to have them all. */
export function placeOf(w: World, cells: readonly CellId[], least = 1400): Place | undefined {
  if (cells.length === 0) return undefined;
  const g = w.planet.grid;
  let [x, y, z] = [0, 0, 0];
  for (const c of cells) {
    x += g.x[c]!;
    y += g.y[c]!;
    z += g.z[c]!;
  }
  const n = Math.hypot(x, y, z) || 1;
  const at: [number, number, number] = [x / n, y / n, z / n];
  let far = 0;
  for (const c of cells) far = Math.max(far, Math.acos(Math.min(1, at[0] * g.x[c]! + at[1] * g.y[c]! + at[2] * g.z[c]!)));
  // More than half a globe is not to be seen at once.
  return { at, km: Math.min(2 * g.radiusKm, Math.max(least, far * g.radiusKm * 2.6)) };
}

/** The same with a mark on every one of the cells. */
export function marked(w: World, cells: readonly CellId[], least?: number): Place | undefined {
  const g = w.planet.grid;
  const place = placeOf(w, cells, least);
  return place && { ...place, marks: [...new Set(cells)].slice(0, 60).map((c) => [g.x[c]!, g.y[c]!, g.z[c]!]) };
}

/** How a sentence puts something beside, in or under a landmark. */
const BESIDE: Record<LandmarkKind, string> = {
  river: 'on the river ', lake: 'on the lake ', range: 'in the mountains of ', peak: 'under the mountain ', volcano: 'under the burning mountain ', desert: 'in the desert of ', plain: 'in the plain of ', plateau: 'on the high plain of ',
  forest: 'in the forest of ', marsh: 'in the marshes of ', sea: 'on the sea of ', gulf: 'on the gulf of ', strait: 'on the strait of ', island: 'on the island of ', cape: 'by the cape of ', valley: 'in the valley of ',
};
const RANK: LandmarkKind[] = ['river', 'lake', 'strait', 'gulf', 'island', 'marsh', 'valley', 'volcano', 'peak', 'range', 'plateau', 'cape', 'desert', 'forest', 'plain', 'sea'];

const marks = new WeakMap<object, Map<CellId, Landmark[]>>();
function marksAt(w: World, cell: CellId): Landmark[] {
  let index = marks.get(w.planet.landmarks);
  if (!index) {
    index = new Map();
    for (const l of w.planet.landmarks)
      for (const c of l.cells) {
        const list = index.get(c);
        if (list) list.push(l);
        else index.set(c, [l]);
      }
    marks.set(w.planet.landmarks, index);
  }
  return index.get(cell) ?? [];
}

/** The landmark one would name to say where a place is: on it, or in the cells around it. */
export function landmarkBy(w: World, cell: CellId): Landmark | undefined {
  const { adj, adjStart } = w.planet.grid;
  const best = (cells: number[]): Landmark | undefined => cells.flatMap((c) => marksAt(w, c)).sort((a, b) => RANK.indexOf(a.kind) - RANK.indexOf(b.kind) || b.prominence - a.prominence)[0];
  return best([cell]) ?? best([...adj.subarray(adjStart[cell]!, adjStart[cell + 1]!)]);
}

/** "on the river Ulua" */
export function whereabouts(t: Teller, cell: CellId, comm: CommId): Rich {
  const l = landmarkBy(t.world, cell);
  if (!l || comm < 0) return [`in ${country(t.world.planet.biome[cell]!)}`];
  return rich`${BESIDE[l.kind]}${t.landmark(l.id, comm)}`;
}

/** "city", "coastal town", "mountain village". `told`: the sentence goes on to name a river, a desert or a range. */
export function sortOfTown(w: World, id: SettlementId, told: boolean): string {
  const s = w.chronicle.town(id);
  const p = w.planet;
  const peak = Math.max(...s.population);
  const size = peak < 900 ? 'village' : peak < 12000 ? 'town' : 'city';
  if (p.coastal[s.cell]) return `coastal ${size}`;
  if (told) return size;
  const biome = BIOMES[p.biome[s.cell]!]!;
  const kind = p.riverAt[s.cell]! >= 0 && p.discharge[s.cell]! > 40 ? 'river ' : biome === 'desert' || biome === 'cold-desert' ? 'desert ' : p.elevation[s.cell]! > 900 ? 'mountain ' : '';
  return kind + size;
}

const KINDS: Record<string, string> = { chiefdom: 'chiefdom', 'city-state': 'city state', kingdom: 'kingdom', empire: 'empire', confederation: 'confederation', league: 'league' };
export const sortOfState = (kind: string): string => KINDS[kind] ?? kind;

/** What a ruler was: it depends on the size of the state and on how its people choose who rules. */
export function crown(w: World, state: PolityId, year: number, sex: Person['sex']): string {
  const c = w.chronicle;
  const kind = c.kindOf(state, year);
  const { kingship } = w.history.communities[c.rulingPeopleOf(state, year)]!.customs;
  if (kind === 'chiefdom') return 'chief';
  if (kingship === 'council') return 'head of the council';
  if (kind === 'confederation' || kind === 'league') return 'head';
  if (kind === 'empire') return sex === 'f' ? 'empress' : 'emperor';
  return sex === 'f' ? 'queen' : 'king';
}

export function office(role: PersonRole, sex: Person['sex']): string {
  if (role === 'priest') return sex === 'f' ? 'priestess' : 'priest';
  if (role === 'heir') return 'heir to the throne';
  return role;
}

/** The Conqueror, the Just: earned in a lifetime. */
export function epithetOf(p: Person): string | undefined {
  if (!p.epithet) return undefined;
  const id = EPITHETS.find((e) => e.name.length === p.epithet!.length && e.name.every((c, i) => c === p.epithet![i]))?.id;
  return id && `the ${id.charAt(0).toUpperCase()}${id.slice(1)}`;
}

/** The people that began the family of languages a people belonged to in a year. */
export function familyOf(w: World, comm: CommId, year: number): CommId {
  const { lects } = w.tongues;
  return lects[lects[w.tongues.lectOf(comm, year)]!.family]!.comm;
}
