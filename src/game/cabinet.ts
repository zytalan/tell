/**
 * The card cabinet: drawings and sign list as they stand after everything that was done at the desk. The list is not stored but
 * worked out from the list of what was done (`State.desk`), step by step, so that the next step is cheap.
 */
import { sortSigns } from '../desk/index.ts';
import type { Evidence, SignList, SignType, SpecimenId, TypeId } from '../desk/types.ts';
import { Drawer, evidenceOf, type Drawings } from './evidence.ts';
import type { DeskOp, State } from './state.ts';
import type { Table } from './table.ts';

interface Standing {
  drawings: Drawings;
  signs: SignList;
  pieces: number;
  joins: [number, number][];
  /** What the player has put together and taken apart, by drawings, since the numbers of the student's sorting may shift. */
  same: [SpecimenId, SpecimenId][];
  apart: { specimens: SpecimenId[]; type: TypeId }[];
  /** Everything that led here, in one word. */
  key: string;
}

export class Cabinet {
  readonly drawer: Drawer;
  private ops: DeskOp[] = [];
  private standing: Standing;

  constructor(private readonly t: Table) {
    // What a piece looks like follows from the world: two games on one table look at the same drawings.
    this.drawer = t.keep('drawer', () => new Drawer(t));
    this.standing = empty();
  }

  /** The state of the desk; `s` may be an earlier one than last time. */
  at(s: State): { evidence: Evidence; signs: SignList; drawings: Drawings; joins: [number, number][] } {
    let known = 0;
    while (known < this.ops.length && known < s.desk.length && this.ops[known] === s.desk[known]) known++;
    if (known < this.ops.length) [this.ops, this.standing, known] = [[], empty(), 0];
    // Joins are only done once at the end: only the drawings depend on them, and only sorting needs the drawings.
    for (const op of s.desk.slice(known)) {
      const key = `${this.standing.key}/${op.t === 'arrive' ? s.pieces.slice(this.standing.pieces, op.pieces).map((p) => p.find).join() : JSON.stringify(op)}`;
      this.standing = { ...this.step(s, this.standing, op, key), key };
    }
    this.ops = s.desk.slice();
    const { drawings, signs, joins } = this.standing;
    return { evidence: evidenceOf(this.t, s, drawings), signs, drawings, joins };
  }

  private step(s: State, x: Standing, op: DeskOp, key: string): Standing {
    switch (op.t) {
      case 'arrive': {
        const drawings = this.drawer.draw(s, op.pieces, x.joins);
        // Seconds of work, and the same for the same pieces after the same decisions: a game that is played again need not wait for it.
        const sorted = this.t.keep(`sorted ${key}`, () => sortSigns(evidenceOf(this.t, s, drawings), x.signs.types.length > 0 ? { before: x.signs } : {}));
        return { ...x, drawings, pieces: op.pieces, signs: again(sorted, x) };
      }
      case 'join':
      case 'part': {
        const joins = op.t === 'join' ? [...x.joins, [op.a, op.b] as [number, number]] : x.joins.filter(([a, b]) => a !== op.a && b !== op.a);
        const drawings = this.drawer.draw(s, x.pieces, joins);
        return { ...x, joins, drawings, signs: moved(x.signs, x.drawings, drawings) };
      }
      case 'merge': {
        const [a, b] = [x.signs.types[op.into], x.signs.types[op.type]];
        if (!a || !b || a === b || a.members.length === 0 || b.members.length === 0) return x;
        return { ...x, signs: merged(x.signs, op.into, op.type), same: [...x.same, [a.best, b.best]] };
      }
      case 'split': {
        const signs = parted(x.signs, op.type, op.specimens);
        return signs === x.signs ? x : { ...x, signs, apart: [...x.apart, { specimens: op.specimens, type: signs.types.length - 1 }] };
      }
    }
  }
}

const empty = (): Standing => ({ drawings: { pieces: [], specimens: [], origins: [], groups: [] }, signs: { types: [], typeOf: new Int32Array(0), scripts: [] }, pieces: 0, joins: [], same: [], apart: [], key: '' });

/** What the player had decided holds for the new sorting too. */
function again(list: SignList, x: Standing): SignList {
  let out = list;
  for (const { specimens, type } of x.apart) {
    const from = out.typeOf[specimens[0]!]!;
    // The type made by hand is there again under its old number, or it has to be made again.
    if (from !== type && from >= 0) out = parted(out, from, specimens.filter((i) => out.typeOf[i] === from));
  }
  for (const [a, b] of x.same) {
    const [p, q] = [out.typeOf[a]!, out.typeOf[b]!];
    if (p >= 0 && q >= 0 && p !== q) out = merged(out, Math.min(p, q), Math.max(p, q));
  }
  return out;
}

/** The second type goes into the first. Its number stays free, so that no other number changes. */
function merged(l: SignList, into: TypeId, type: TypeId): SignList {
  const typeOf = l.typeOf.slice();
  const types = l.types.slice();
  const b = types[type]!;
  for (const i of b.members) typeOf[i] = into;
  types[into] = { ...types[into]!, members: [...types[into]!.members, ...b.members].sort((x, y) => x - y) };
  types[type] = { ...b, members: [] };
  return { ...l, types, typeOf };
}

/** Some drawings of a type become a type of their own, the last in the list. */
function parted(l: SignList, type: TypeId, specimens: readonly SpecimenId[]): SignList {
  const old = l.types[type];
  const out = new Set(specimens.filter((i) => l.typeOf[i] === type));
  if (!old || out.size === 0 || out.size === old.members.length) return l;
  const typeOf = l.typeOf.slice();
  const id = l.types.length;
  for (const i of out) typeOf[i] = id;
  const letter = old.name.split(' ')[0] || 'A';
  const no = Math.max(0, ...l.types.filter((x) => x.script === old.script).map((x) => Number(x.name.split(' ')[1]) || 0)) + 1;
  const stay = old.members.filter((i) => !out.has(i));
  const own: SignType = { id, name: `${letter} ${no}`, script: old.script, members: [...out].sort((a, b) => a - b), best: Math.min(...out) };
  const types = l.types.map((x) => (x.id === type ? { ...x, members: stay, best: out.has(x.best) ? stay[0]! : x.best } : x));
  return { ...l, types: [...types, own], typeOf };
}

/** After pieces were joined or taken apart: the texts have other places, the drawings keep their types. */
function moved(l: SignList, before: Drawings, after: Drawings): SignList {
  const scriptAt = new Map(l.scripts.flatMap((x) => x.blocks.map((b) => [`${b.piece}/${b.block}`, x.id] as const)));
  const blocks: SignList['scripts'][number]['blocks'][] = l.scripts.map(() => []);
  const place = new Map(l.scripts.map((x, i) => [x.id, i]));
  for (const p of after.pieces)
    p.blocks.forEach((b, block) => {
      // In the script in which most of its drawings stood before.
      const votes = new Map<number, number>();
      for (const i of b.lines.flat()) {
        const was = before.specimens[i]!;
        const script = scriptAt.get(`${was.piece}/${was.block}`);
        if (script !== undefined) votes.set(script, (votes.get(script) ?? 0) + 1);
      }
      const best = [...votes].sort((x, y) => y[1] - x[1] || x[0] - y[0])[0];
      if (best) blocks[place.get(best[0])!]!.push({ piece: p.id, block });
    });
  return { ...l, scripts: l.scripts.map((x, i) => ({ ...x, blocks: blocks[i]! })) };
}
