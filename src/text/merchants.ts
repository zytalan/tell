/**
 * Who trades with whom, and what passes between them. The dealings of a merchant house are worked out from the house alone;
 * the town of the partner asks for them as well and keeps the other half. A letter that was sent lies with its reader; the
 * writer may have kept a draft.
 */
import type { Good, HEvent, SettlementId } from '../history/types.ts';
import type { Desk } from './desk.ts';
import { Economy } from './economy.ts';
import { alive, reach, type House, type Small } from './folk.ts';
import { abroad, later } from './households.ts';
import { Pen } from './letters.ts';
import { complaint, dispatch, errand, heir, order, reply, silence, smuggling, type Affair } from './trade.ts';

interface Mail {
  key: string;
  by: Small;
  to: Small;
  /** Town of the writer and of the reader. */
  from: SettlementId;
  at: SettlementId;
  year: number;
  day: number;
  nth: number;
  goods: Good[];
  events: number[];
  write(pen: Pen): void;
}

const DISASTERS = new Set<HEvent['t']>(['sack', 'plague', 'quake', 'flood', 'siege']);

/** All letters between a merchant house and its partner abroad. */
function dealings(d: Desk, h: House): Mail[] {
  const there = abroad(d, h);
  if (there === undefined || h.trade !== 'merchant') return [];
  const { lore, folk } = d;
  const { ch } = lore;
  // Reckoned at the house, whoever asks: the partner's town must find the same sums in its half of the mail.
  const eco = h.town === d.town ? d.eco : new Economy(lore, h.town);
  const rng = lore.rng.fork('dealings', h.key);
  const out: Mail[] = [];
  const born = h.head.born + rng.between(-6, 8);
  // A cousin who went abroad, or somebody from there.
  const comm = h.home !== undefined || rng.chance(0.5) ? h.comm : ch.peopleOf(there, h.from);
  const person = (id: string, x: { town: SettlementId; trade: string; born: number; father?: Small }): Small => folk.make({ id: `${h.key}/${id}`, comm: x.town === there ? comm : h.comm, sex: 'm', lives: id === 'partner' ? 52 : reach(x.born, h.to, 52), ...x });
  const partner = person('partner', { town: there, trade: 'merchant', born });
  const son = person('partnerson', { town: there, trade: 'merchant', born: born + 26, father: partner });
  const friend = person('friendthere', { town: there, trade: rng.pick(['merchant', 'interpreter', 'priest']), born: born + 3 });
  const carriers = [0, 1, 2].map((k) => person(`carrier${k}`, { town: h.town, trade: k === 0 ? 'messenger' : 'merchant', born: born + 5 * k }));
  const post = (key: string, by: Small, to: Small, t: { year: number; day: number }, write: (pen: Pen) => void, x: { nth?: number; good: string; events?: number[] }): void => {
    if (t.year > h.to || !alive(by, t.year) || !alive(to, t.year)) return;
    const mine = by.town === h.town;
    out.push({ key: `${h.key}/m${key}`, by, to, from: mine ? h.town : there, at: mine ? there : h.town, ...t, nth: x.nth ?? 0, goods: [x.good as Good], events: x.events ?? [], write });
  };

  const trouble = ch.eventsOfTown(there).filter((e) => DISASTERS.has(e.t) && e.year > h.from && e.year <= h.to && (e.t !== 'sack' || e.dead > 0));
  const n = 1 + rng.poisson(1 + (h.to - h.from) / 18);
  for (let k = 0; k < n + Math.min(1, trouble.length); k++) {
    const x = rng.fork('affair', k);
    const { into, out: away } = lore.goods(h.town, h.from);
    const good = (x.chance(0.8) && into.length > 0 ? x.pick(into) : away.length > 0 && x.chance(0.4) ? x.pick(away) : x.pick(['cloth', 'copper', 'wool', 'oil'])) as string;
    if (good === 'slave') continue;
    const fate = k === n ? x.pick(trouble) : undefined;
    const t = fate ? { year: fate.year, day: Math.max(0, lore.dayOf(fate) - 20) } : { year: x.between(h.from, h.to), day: x.int(lore.yearDays) };
    // Whoever has inherited the papers goes on with the business.
    const mate = t.year < partner.died ? partner : son;
    const lot = eco.lot(good, x.fork('lot'), 1 + h.wealth);
    const bad = x.fork('bad').chance(0.6) ? Math.max(1, Math.round(lot * x.range(0.1, 0.6))) : 0;
    const said = x.fork('said').chance(0.45) ? Math.max(bad + 1, Math.round(lot * x.range(0.5, 0.9))) : Math.max(1, bad);
    const affair: Affair = { a: h.head, b: mate, carrier: x.pick(carriers), friend, good, n: lot, bad: Math.min(lot, bad), said: Math.min(lot, said), silver: Math.max(1, eco.worth(good, t.year) * lot * x.range(0.8, 1.2)), year: t.year };
    const go = (key: string, by: Small, to: Small, days: number, write: (pen: Pen) => void, more: { nth?: number; events?: number[] } = {}): void => post(`${k}/${key}`, by, to, later(d, t, days), write, { good, nth: more.nth ?? k, ...(more.events ? { events: more.events } : {}) });
    const kind = fate ? 1 : x.fork('kind').float();
    if (kind < 0.12) go('night', x.chance(0.5) ? h.head : mate, x.chance(0.5) ? mate : h.head, 0, (pen) => smuggling(pen, affair));
    else {
      go('order', h.head, mate, 0, (pen) => order(pen, affair));
      if (kind < 0.8) {
        const wait = x.between(40, 120);
        go('sent', mate, h.head, wait, (pen) => dispatch(pen, affair));
        if (kind > 0.35) {
          go('bad', h.head, mate, wait + 50, (pen) => complaint(pen, affair));
          if (x.fork('reply').chance(0.75)) go('reply', mate, h.head, wait + 95, (pen) => reply(pen, affair));
          if (x.fork('errand').chance(0.4)) go('errand', h.head, friend, wait + 140, (pen) => errand(pen, affair));
        }
      } else
        for (let q = 0; q < (fate ? 3 : x.fork('patience').between(1, 3)); q++) go(`silent${q}`, h.head, mate, 60 + q * 55, (pen) => silence(pen, affair, fate), { nth: q, ...(fate ? { events: [fate.id] } : {}) });
    }
  }
  if (partner.died > h.from + 1 && partner.died <= h.to) {
    const good = lore.goods(h.town, h.from).into[0] ?? 'wool';
    const affair: Affair = { a: h.head, b: partner, carrier: carriers[0]!, friend, good, n: 1, bad: 0, said: 0, silver: 10, year: partner.died };
    // Whoever has written until then stops, and his son finds the papers.
    const kept = out.filter((m) => m.by !== partner || m.year < partner.died);
    out.length = 0;
    out.push(...kept);
    post('heir', son, h.head, { year: partner.died, day: rng.fork('heir').int(lore.yearDays) }, (pen) => heir(pen, { ...affair, son }), { good });
  }
  return out;
}

/** Whether the post still arrives: not in a town that burned down that year, or that can no longer read. */
function arrives(d: Desk, m: Mail): boolean {
  if (!d.lore.ch.inhabited(m.at, m.year) || !d.lore.spans(m.at).some((x) => x.from <= m.year + 30 && m.year < x.to)) return false;
  return !m.events.some((id) => {
    const e = d.lore.ch.event(id);
    return (e.t === 'sack' || e.t === 'siege') && e.settlement === m.at && m.year >= e.year;
  });
}

export function merchants(d: Desk): void {
  const add = (h: House, m: Mail, draft: boolean): void => {
    const x = d.lore.rng.fork('kept', m.key);
    if (draft ? !x.fork('draft').chance(arrives(d, m) ? 0.22 : 0.85) : !arrives(d, m)) return;
    d.add({
      key: draft ? `${m.key}/draft` : m.key, genre: 'letter-merchant', year: m.year, day: m.day, place: 'house', voice: m.by, to: m.to, comm: m.by.comm, goods: m.goods, events: m.events, scribe: d.hand(m.by, m.year), care: draft ? 0.2 : 0.4,
      ...(draft ? (arrives(d, m) ? { copy: { at: m.at, key: m.key } } : {}) : { from: m.from }),
      write: (p, s) => m.write(new Pen(p, s, m.by, h.god, m.nth)),
    });
  };
  for (const h of d.folk.houses(d.town)) for (const m of dealings(d, h)) add(h, m, m.from === d.town);
  // The other half: letters to people of this town from houses elsewhere.
  const partners = new Set(d.lore.h.routes.filter((r) => r.a === d.town || r.b === d.town).map((r) => (r.a === d.town ? r.b : r.a)));
  for (const q of d.lore.h.settlements) if (q.quarters.some((x) => x.home === d.town)) partners.add(q.id);
  for (const t of [...partners].sort((a, b) => a - b))
    for (const h of d.folk.houses(t)) if (h.trade === 'merchant' && abroad(d, h) === d.town) for (const m of dealings(d, h)) if (m.at === d.town) add(h, m, false);
}
