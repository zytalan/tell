/** What people see in the sky and cannot leave alone. The sky itself is computed by the planet; here it finds witnesses. */
import { ramp } from '../kernel/index.ts';
import type { Eclipse } from '../planet/types.ts';
import type { Sim } from './sim.ts';
import type { EventId, SettlementId } from './types.ts';
import type { Town, World } from './world.ts';

export class SkyWatch {
  private readonly s: Sim;
  private readonly w: World;
  private decade = -1;
  private eclipses: Eclipse[] = [];
  private comets: { comet: number; year: number; day: number; brightness: number }[] = [];

  constructor(s: Sim) {
    this.s = s;
    this.w = s.w;
  }

  yearly(): void {
    const { w } = this;
    // Before there are towns nobody keeps count of such things.
    if (w.liveTowns.length === 0 || w.year < 1500) return;
    const { sky } = w.planet;
    const decade = Math.floor(w.year / 10);
    if (decade !== this.decade) {
      this.decade = decade;
      const last = Math.min(w.options.endYear, decade * 10 + 9);
      this.eclipses = sky.eclipses(decade * 10, last).filter((e) => e.kind === 'solar' && e.magnitude > 0.9);
      this.comets = sky.apparitions(decade * 10, last).map((a) => ({ comet: a.comet.id, year: a.year, day: a.day, brightness: a.comet.brightness }));
    }
    for (const e of this.eclipses) if (e.year === w.year) this.darkness(e);
    for (const c of this.comets) if (c.year === w.year && c.brightness > 0.35) this.omen(w.log({ t: 'comet', comet: c.comet }, 0.1 + 0.3 * c.brightness, [], c.day), 0.02 * c.brightness);
    sky.newStars.forEach((n, index) => {
      if (n.year === w.year) this.omen(w.log({ t: 'newstar', index }, 0.2 + 0.4 * n.brightness, [], n.day), 0.03);
    });
  }

  /** The sun goes out at noon. */
  private darkness(e: Eclipse): void {
    const { w, s } = this;
    // Somebody of consequence has to stand in the dark, or nobody will speak of it next year.
    const matters = (t: Town): boolean => t.pop > 12_000 || (t.realm >= 0 && w.realm(t.realm).capital === t.id && (w.realm(t.realm).letters >= 0 || t.pop > 3000));
    if (!w.liveTowns.some((t) => matters(t) && e.seenFrom(t.cell) > 0.985)) return;
    const seen: SettlementId[] = [];
    const stricken: Town[] = [];
    let people = 0;
    for (const t of w.liveTowns) {
      if (t.pop < 500) continue;
      const cover = e.seenFrom(t.cell);
      if (cover < 0.93) continue;
      seen.push(t.id);
      people += t.pop;
      if (cover > 0.985) stricken.push(t);
    }
    const event = w.log({ t: 'eclipse', kind: 'solar', settlements: seen, magnitude: Math.round(e.magnitude * 1000) / 1000 }, 0.15 + 0.3 * ramp(people, 1500, 60_000), [], e.day);
    // Armies have gone home for less.
    const dark = new Set(stricken.map((t) => t.realm));
    for (const x of w.liveWars.slice()) if (!x.over && dark.has(x.attacker) && dark.has(x.defender) && w.year > x.start && w.chance(0.4, 'awe', event, x.id)) {
      x.last = event;
      s.wars.conclude(x, 'draw');
    }
    for (const t of stricken) if (t.realm >= 0 && w.realm(t.realm).capital === t.id) this.shake(t.realm, event, 0.05);
  }

  /** A sign that everybody sees and that every enemy of the king can explain. */
  private omen(event: EventId, force: number): void {
    for (const r of this.w.liveRealms.slice()) if (r.kind !== 'chiefdom') this.shake(r.id, event, force);
  }

  private shake(id: number, event: EventId, force: number): void {
    const { w } = this;
    const r = w.realm(id);
    r.right = Math.max(0, r.right - force);
    if (r.right > 0.35 || r.calm > 0.4) return;
    r.shock = event;
    r.shockYear = w.year;
  }
}
