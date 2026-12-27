/** An evening with names: of the mounds, the land, the sky, the months, the gods, the people. */
import type { ConceptId, NameRef, SettlementId } from '../history/types.ts';
import type { Form } from '../tongue/types.ts';
import { AGAIN } from './lines/index.ts';
import { GODS, LAND, MONTH_PLAIN, MONTHS, MOUND_NAMES, MOUND_TALES, PEOPLE, STARS } from './lines/names.ts';
import { close, open } from './scenes.ts';
import { aside } from './sit.ts';
import { Cap, mark, nameOf, nth, number, type Say, type Telling } from './talk.ts';
import type { Asked, NameTopic } from './types.ts';

const ASKS: Record<NameTopic, readonly string[]> = {
  mounds: ['> What are the hills called out there, the ones we dig in?', '> The mounds. Have they names?', '> There are some mounds we have not asked about.', '> And the others, further out?'],
  land: ['> The river, the mountains. What are they called?', '> What do you call the land around here?', '> Are there more names, further away?'],
  stars: ['> What do you call what is up there?', '> And the sky at night?'],
  months: ['> The months, please, in order.', '> And the rest of the year?', '> Could we go through the months again?'],
  gods: ['> Whom did one pray to?', '> Were there other gods?', '> And the gods we have not had?'],
  people: ['> What were the people called whom you knew?', '> And the others?', '> Who else was there?'],
};

/** How far a mound is, for somebody who goes there with a cart or with the bus. */
const NEAR = ['the one one sees from here', 'the one behind the fields'];
const HALF = ['half a day with the cart, or the bus', 'a day on foot', 'as far as the bus goes, and then a bit'];
const FAR = ['# days on foot', 'two buses, and then one asks', '# days, if one has the shoes for it'];

export function names(t: Telling, asked: Extract<Asked, { t: 'names' }>): void {
  const { x, mem } = t;
  const of = asked.of;
  const times = mem.names.get(of) ?? 0;
  mem.names.set(of, times + 1);
  const own = x.own;
  const h = own.tongues.history;
  const tell = (form: Form, is: string, site?: SettlementId): void => {
    t.told.names.push({ of, form, is, ...(site === undefined ? {} : { site }) });
  };
  const fresh = (id: string): boolean => !mem.used.has(id);
  const done = (id: string): void => void mem.used.add(id);
  /** Names of which everything has been said, in one breath. */
  const over = (all: readonly Form[]): void => {
    t.draw('again', AGAIN);
    t.put(all.map((f) => mark('', f)).join(', ') + '.');
  };

  open(t);
  const ask = ASKS[of];
  t.put(ask[Math.min(times, ask.length - 1)]!);
  switch (of) {
    case 'mounds': {
      const list = x.land.mounds.filter((m) => fresh(`mound/${m.id}`)).slice(0, 5);
      if (list.length === 0) over(x.land.mounds.map((m) => m.name));
      let before = -1;
      list.forEach((m, i) => {
        done(`mound/${m.id}`);
        mem.sites.add(String(m.id));
        const n = mark('', m.name);
        const days = number(Math.round(m.km / 32));
        const ways = m.km < 15 ? NEAR : m.km < 75 ? HALF : FAR.map((w) => w.replace('#', days));
        // How far it is one says once or twice in a winter, and then the listener knows it.
        const far = x.rng.fork('far', m.id).shuffle([...ways]).find((w) => fresh(`far/${w}`));
        if (far) done(`far/${far}`);
        const heads = !far ? [`${n}.`, `Then ${n}.`, `And ${n}.`] : i === 0 ? [`${n}. That is ${far}.`, `${Cap(far)}, that is ${n}.`] : [`${n}, ${far}.`, `Then there is ${n}, ${far}.`, `${Cap(far)}: ${n}.`];
        // The same beginning twice running is a list, and nobody tells a list.
        let which = heads.indexOf(x.rng.fork('head', m.id).pick(heads));
        if (which === before) which = (which + 1) % heads.length;
        const head = heads[(before = which)]!;
        const add = (say: Say): boolean => t.put(typeof say === 'string' ? `${head} ${say}` : [`${head} ${say[0]}`, ...say.slice(1)]);
        const byName = x.rng.fork('by', m.id).chance(0.5);
        const one = (): boolean => t.choose('mound-name', MOUND_NAMES, (r) => r(x, m), add) !== undefined;
        const two = (): boolean => t.choose('mound-tale', MOUND_TALES, (r) => r(x, m), add) !== undefined;
        if (!(byName ? one() || two() : two() || one())) t.put(head);
        const meant = own.tongues.nameStory({ t: 'settlement', id: m.id }, own.lect, own.year);
        t.behind(`${m.called}: ${typeof meant === 'string' ? meant : ''}`.trim());
        tell(m.name, `a mound, ${m.km < 15 ? NEAR[0]! : m.km < 75 ? HALF[0]! : `${days} days on foot`}`, m.id);
      });
      break;
    }
    case 'land': {
      const list = x.land.marks.filter((m) => fresh(`mark/${m.id}`)).slice(0, 5);
      if (list.length === 0) over(x.land.marks.slice(0, 12).map((m) => m.name));
      for (const m of list) {
        done(`mark/${m.id}`);
        const kind = { range: 'the mountains', peak: 'the mountain' }[m.kind as string] ?? `the ${m.kind}`;
        const n = mark('', m.name);
        const where = m.km < 12 ? 'here' : m.km < 60 ? 'over there' : 'far off';
        const head = x.rng.fork('head', m.id).pick([`${n}, that is ${kind}, ${where}.`, `${Cap(kind)} ${where === 'here' ? 'here' : where} is ${n}.`, `${n}. ${Cap(kind)}.`]);
        if (t.choose('land', LAND, (r) => r(x, m), (say) => t.put(typeof say === 'string' ? `${head} ${say}` : [`${head} ${say[0]}`, ...say.slice(1)])) === undefined) t.put(head);
        tell(m.name, kind);
      }
      break;
    }
    case 'months': {
      const all = h.communities[h.last]!.calendar.monthNames.map((_, id): NameRef => ({ t: 'month', id, comm: h.last }));
      const from = times === 0 ? 0 : times === 1 ? 7 : 99;
      const list = all.slice(from, from + 7);
      if (list.length === 0) over(all.map((r) => own.name(r)));
      list.forEach((ref, i) => {
        const id = from + i;
        const form = own.name(ref);
        const about = own.meaning(ref)?.concepts.find((c) => c !== 'month' && c !== 'moon');
        const remark = about && MONTHS[about];
        const n = mark('', form);
        const head = i === 0 && times === 0 ? `The first is ${n}.` : x.rng.fork('head', id).pick([`Then ${n}.`, `${Cap(nth(id + 1))}, ${n}.`, `${n}.`]);
        const name = about && own.meaning(ref)!.clear ? ` That is the ${nameOf(about)}.` : '';
        const text = `${head}${name}${remark && fresh(`month/${about}`) ? ` ${remark}` : ''}`;
        if (remark) done(`month/${about}`);
        if (remark || !t.choose('month', MONTH_PLAIN, (r) => r(x), (say) => t.put(`${head}${name} ${typeof say === 'string' ? say : say.join(' ')}`))) t.put(text);
        tell(form, `${nth(id + 1)} month`);
      });
      if (from + 7 < all.length && times === 0) t.put('That is half of it. The rest another time, otherwise there is nothing left for the year to do.');
      break;
    }
    case 'gods': {
      const all = h.communities[h.last]!.pantheon.at(-1)?.gods ?? [];
      const list = all.filter((id) => fresh(`god/${id}`)).slice(0, 5);
      if (list.length === 0) over(all.map((id) => own.name({ t: 'deity', id })));
      const from = x.rng.fork('gods').int(4);
      for (const [i, id] of list.entries()) {
        done(`god/${id}`);
        const domains = h.deities[id]!.domains;
        const form = own.name({ t: 'deity', id });
        const line = domains.flatMap((d) => (GODS[d] ?? []).map((s, i) => ({ d, s, key: `god-line/${d}/${i}` }))).find((q) => fresh(q.key) && t.can(q.s));
        const what = domains.map((d) => ({ grain: 'the corn', love: 'love', war: 'war', trade: 'buying and selling', craft: 'whatever is made', healing: 'getting well', herds: 'the beasts', hunt: 'hunting', writing: 'counting', fate: 'how it all turns out', underworld: 'down there', death: 'the dead', justice: 'what is right', wisdom: 'knowing better' })[d as string] ?? `the ${d}`).join(' and ');
        const m = own.meaning({ t: 'deity', id });
        const named = m?.clear && x.rng.fork('meaning', id).chance(0.5) ? ` There is ${m.concepts.map(nameOf).join(' and ')} in the name.` : '';
        if (line) done(line.key);
        const n = mark('', form);
        const head = i === 0 ? `${n}. That is for ${what}.` : [`${n} is for ${what}.`, `For ${what} there is ${n}.`, `Then ${n}, for ${what}.`, `${n}. ${Cap(what)}.`][(from + i) % 4]!;
        t.put(`${head}${named}${line ? ` ${line.s}` : ''}`);
        tell(form, `for ${what}`);
      }
      break;
    }
    case 'people': {
      const all = x.me.souls.filter((s) => s.spoke).sort((a, b) => Number(a.role === 'neighbour') - Number(b.role === 'neighbour'));
      const list = all.filter((s) => fresh(`soul/${s.key}`)).slice(0, 6);
      if (list.length === 0) over(all.slice(0, 14).map((s) => s.name));
      for (const s of list) {
        done(`soul/${s.key}`);
        const m = own.meaning(s.ref);
        const meaning = m?.clear ? m.concepts.map(nameOf).join(' and ') : '';
        if (t.choose('people', PEOPLE, (r) => r(x, s, meaning), (say) => t.put(say)) === undefined) t.put(`${mark('', s.name)}. ${Cap(s.role === 'neighbour' ? 'somebody from the lower houses' : `my ${x.kin(s)}`)}.`);
        tell(s.name, s.role === 'neighbour' ? 'somebody of the village' : x.kin(s));
      }
      break;
    }
    case 'stars': {
      const all = (['sun', 'moon', 'star', 'full-moon', 'new-moon', 'wandering-star', 'comet', 'eclipse', 'dawn', 'night'] as ConceptId[]).filter((c) => own.has(c));
      const list = all.filter((c) => fresh(`sky/${c}`)).slice(0, 6);
      if (list.length === 0) over(all.map((c) => own.form(c)));
      for (const c of list) {
        done(`sky/${c}`);
        const head = `${Cap(nameOf(c))}. ${x.w(c)}.`;
        const s = STARS[c]?.map((q) => (typeof q === 'function' ? q(x) : q)).find((q): q is string => typeof q === 'string');
        t.put(s ? `${head} ${s}` : head);
        tell(own.form(c), nameOf(c));
      }
      break;
    }
  }
  if (t.lines.length < 20) aside(t, { mounds: ['work', 'visitor'], land: ['water', 'road'], stars: ['night'], months: ['weather', 'winter'], gods: ['night', 'priest'], people: ['names', 'dead', 'village'] }[of]);
  close(t);
}
