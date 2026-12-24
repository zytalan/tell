/** All parts of the simulation in one place, so that each can call on the others. */
import { Contacts } from './contact.ts';
import { Ending } from './ending.ts';
import { Hordes } from './hordes.ts';
import { Letters } from './letters.ts';
import { Peoples } from './peoples.ts';
import { Plagues } from './plague.ts';
import { Policy } from './policy.ts';
import { Roads } from './roads.ts';
import { Rulers } from './rulers.ts';
import { SkyWatch } from './skywatch.ts';
import { States } from './states.ts';
import { Arts } from './techniques.ts';
import { Towns } from './towns.ts';
import { Trade } from './trade.ts';
import { Wars } from './war.ts';
import { Weather } from './weather.ts';
import type { World } from './world.ts';

export class Sim {
  readonly w: World;
  readonly weather: Weather;
  readonly peoples: Peoples;
  readonly arts: Arts;
  readonly contacts: Contacts;
  readonly roads: Roads;
  readonly towns: Towns;
  readonly trade: Trade;
  readonly states: States;
  readonly rulers: Rulers;
  readonly wars: Wars;
  readonly policy: Policy;
  readonly hordes: Hordes;
  readonly letters: Letters;
  readonly plagues: Plagues;
  readonly sky: SkyWatch;
  readonly ending: Ending;

  constructor(w: World) {
    this.w = w;
    this.ending = new Ending(this);
    this.weather = new Weather(w);
    this.peoples = new Peoples(w);
    this.peoples.settle(w);
    this.arts = new Arts(w);
    this.contacts = new Contacts();
    this.roads = new Roads();
    this.towns = new Towns(w, this.roads);
    this.trade = new Trade(this.roads);
    this.states = new States(this);
    this.rulers = new Rulers(this);
    this.wars = new Wars(this);
    this.policy = new Policy(this);
    this.hordes = new Hordes(this);
    this.letters = new Letters(this);
    this.plagues = new Plagues(this);
    this.sky = new SkyWatch(this);
  }
}
