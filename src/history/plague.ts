/** Plagues: they start where many people live close together and strangers come every day, and they travel with the goods. */
import { clamp01, ramp } from '../kernel/index.ts';
import type { Sim } from './sim.ts';
import type { EventId, HEvent } from './types.ts';
import type { Town, World } from './world.ts';
import { round2, strike } from './weather.ts';

interface Outbreak {
  event: EventId;
  severity: number;
  /** Towns that fell ill last year and can pass it on. */
  front: Town[];
}

export class Plagues {
  private readonly s: Sim;
  private readonly w: World;
  private running: Outbreak[] = [];

  constructor(s: Sim) {
    this.s = s;
    this.w = s.w;
  }

  yearly(): void {
    const { w } = this;
    for (const o of this.running) this.spread(o);
    this.running = this.running.filter((o) => o.front.length > 0);
    if (this.running.length > 0 || w.liveTowns.length === 0) return;
    let risk = 0;
    const weights = w.liveTowns.map((t) => {
      if (w.year <= t.immune) return 0;
      let busy = 0;
      for (const l of t.links) busy += l.traffic;
      const v = ramp(t.pop, 1500, 60_000) * (0.25 + 0.75 * ramp(busy, 2, 30)) * (0.6 + 0.8 * ramp(w.planet.temp[t.cell]!, 6, 24)) * (1 + t.hunger);
      risk += v;
      return v;
    });
    if (!w.chance(Math.min(0.05, 0.003 * risk), 'outbreak', w.year)) return;
    const rng = w.rng.fork('outbreak', w.year);
    const origin = w.liveTowns[rng.weighted(weights)];
    if (origin) this.start(origin, clamp01(0.2 + 0.75 * rng.float() * rng.float()), [origin.shock.event]);
  }

  start(origin: Town, severity: number, causes: EventId[]): EventId {
    const { w } = this;
    const event = w.log({ t: 'plague', settlements: [origin.id], severity: round2(severity), origin: origin.id }, 0.2 + 0.3 * severity, w.year - origin.shock.year < 4 ? causes : []);
    this.running.push({ event, severity, front: [origin] });
    this.fell(origin, event, severity);
    return event;
  }

  private spread(o: Outbreak): void {
    const { w } = this;
    const next: Town[] = [];
    const record = w.events[o.event] as HEvent & { t: 'plague' };
    for (const t of o.front) {
      for (const l of t.links) {
        const q = w.town(l.to);
        if (!q.alive || w.year <= q.immune || next.includes(q)) continue;
        const p = ((0.16 + 0.8 * ramp(l.traffic, 0, 5)) / (1 + l.days / 9)) * (0.45 + 0.75 * o.severity) * (0.55 + 0.45 * ramp(q.pop, 300, 4000));
        if (!w.chance(p, 'infect', o.event, t.id, q.id)) continue;
        next.push(q);
        record.settlements.push(q.id);
        this.fell(q, o.event, o.severity);
      }
    }
    o.front = next;
    record.weight = round2(clamp01(0.2 + 0.3 * o.severity + 0.5 * ramp(record.settlements.length, 2, 60)));
  }

  /** What it does to one town and the villages around it. */
  private fell(t: Town, event: EventId, severity: number): void {
    const { w, s } = this;
    const crowd = 0.55 + 0.45 * ramp(t.pop, 800, 15_000);
    const share = severity * crowd * (0.35 + 0.35 * w.roll('toll', event, t.id));
    t.pop *= 1 - share;
    t.trade *= 1 - 0.5 * share;
    t.immune = w.year + 45 + Math.floor(50 * w.roll('immune', event, t.id));
    strike(w, t, event, 'plague', severity);
    const { geo, serves, servesDays, pop } = w;
    for (let i = 0; i < geo.n; i++) if (serves[i] === t.id) pop[i] = pop[i]! * (1 - 0.6 * share * ramp(servesDays[i]!, 5, 0.5));
    if (t.realm < 0) return;
    const r = w.realm(t.realm);
    if (share > 0.12) {
      r.shock = event;
      r.shockYear = w.year;
      r.calm = clamp01(r.calm - 0.25 * share);
    }
    if (r.capital === t.id && w.chance(0.35 * share, 'royal', event, r.id)) s.rulers.fall(r, 'plague', [event]);
    const f = w.folk(t.people);
    if (severity > 0.35) f.shock = event;
  }
}
