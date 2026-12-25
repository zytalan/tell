/**
 * The pipeline: a seed becomes a world, one stage after the other. Every stage can be put away as plain data and taken up
 * again, so a world has to be made only once.
 */
import { makeHistory, type History } from './history/index.ts';
import { Chronicle } from './history/query.ts';
import { silent, type Report } from './kernel/index.ts';
import { dehydratePlanet, hydratePlanet, makePlanet, type Planet } from './planet/index.ts';
import { dehydrateScripts, hydrateScripts, makeScripts, type Cadmus } from './script/index.ts';
import { dehydrateTongues, hydrateTongues, makeTongues, type Babel } from './tongue/index.ts';

export const STAGES = ['planet', 'history', 'tongues', 'scripts'] as const;
export type Stage = (typeof STAGES)[number];

/** A world on its way: the fields of a stage may be read as soon as `knows(stage)` is true. */
export class World {
  readonly seed: string;
  planet!: Planet;
  history!: History;
  chronicle!: Chronicle;
  tongues!: Babel;
  scripts!: Cadmus;
  private known = 0;

  constructor(seed: string) {
    this.seed = seed;
  }

  /** A world whose stages are all at hand already. */
  static of(all: { planet: Planet; history: History; tongues: Babel; scripts: Cadmus }): World {
    const w = new World(all.planet.seed);
    w.planet = all.planet;
    w.settle(all.history);
    w.tongues = all.tongues;
    w.scripts = all.scripts;
    w.known = STAGES.length;
    return w;
  }

  knows(stage: Stage): boolean {
    return STAGES.indexOf(stage) < this.known;
  }

  /** The stage to come, or undefined when everything is there. */
  get next(): Stage | undefined {
    return STAGES[this.known];
  }

  /** Work out the next stage. */
  make(report: Report = silent): void {
    switch (this.next) {
      case 'planet':
        this.planet = makePlanet(this.seed, {}, report);
        break;
      case 'history':
        this.settle(makeHistory(this.planet, {}, report));
        break;
      case 'tongues':
        this.tongues = makeTongues(this.planet, this.history, {}, report);
        break;
      case 'scripts':
        this.scripts = makeScripts(this.planet, this.history, this.tongues, {}, report);
        break;
      case undefined:
        return;
    }
    this.known++;
  }

  /** A stage as plain data that can be cloned or stored. */
  dry(stage: Stage): unknown {
    switch (stage) {
      case 'planet':
        return dehydratePlanet(this.planet);
      case 'history':
        return this.history;
      case 'tongues':
        return dehydrateTongues(this.tongues);
      case 'scripts':
        return dehydrateScripts(this.scripts);
    }
  }

  /** Take up the next stage as `dry` left it. */
  take(dry: unknown): void {
    switch (this.next) {
      case 'planet':
        this.planet = hydratePlanet(dry);
        break;
      case 'history':
        this.settle(dry as History);
        break;
      case 'tongues':
        this.tongues = hydrateTongues(dry, this.planet, this.history);
        break;
      case 'scripts':
        this.scripts = hydrateScripts(dry, this.planet, this.history, this.tongues);
        break;
      case undefined:
        return;
    }
    this.known++;
  }

  private settle(history: History): void {
    this.history = history;
    this.chronicle = new Chronicle(this.planet, history);
  }
}

/** A whole world at once, for commands and tests. */
export function makeWorld(seed: string, report: Report = silent): World {
  const world = new World(seed);
  while (world.next) world.make(report);
  return world;
}
