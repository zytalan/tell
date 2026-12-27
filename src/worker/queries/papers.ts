/**
 * Finding texts: those of a town, and those in which a sign stands. To know what was written in a great town takes seconds
 * the first time, so these questions go to the second worker (see src/ui/client.ts).
 */
import { GENRES, type DocId, type DocPlan, type Genre } from '../../text/index.ts';
import { GENRE } from '../../text/kinds.ts';
import type { ObjectSpec } from '../../view/tablet/types.ts';
import type { World } from '../../world.ts';
import { libraryOf } from './library.ts';
import { count, grouped } from './prose.ts';
import { query } from './query.ts';
import { glue, listed, rich, type Part } from './rich.ts';
import { paper, paperRef, THING } from './sheets/document.ts';
import { Teller } from './teller.ts';
import { isAlive, lastOf } from './writing.ts';

/** The object of a text, for the lamp. */
export const thing = query('scripts', (w: World, { doc }: { doc: DocId }): ObjectSpec => libraryOf(w).thing(doc));

/** What one would like to read first. */
const RANK: Genre[] = ['last-word', 'lament', 'royal-inscription', 'letter-private', 'letter-royal', 'treaty', 'king-list', 'curse', 'letter-merchant', 'law', 'myth', 'omen', 'epitaph', 'school', 'contract', 'hymn', 'annals', 'proverb', 'recipe', 'graffito', 'prayer', 'dedication', 'boundary', 'inventory', 'ration-list', 'receipt', 'label'];
const SHOWN = 10;
const PAGE = 14;

/** One of each kind, as near to the year as possible; or, of one kind, those nearest to it. */
function choose(all: readonly DocPlan[], year: number, genre: Genre | undefined): DocPlan[] {
  const far = (p: DocPlan): number => Math.abs(p.year - year);
  if (genre) return all.filter((p) => p.genre === genre).sort((a, b) => far(a) - far(b) || a.id - b.id).slice(0, PAGE);
  const nearest = new Map<Genre, DocPlan>();
  for (const p of all) if (far(p) < far(nearest.get(p.genre) ?? p) || !nearest.has(p.genre)) nearest.set(p.genre, p);
  // What lies more than a lifetime away tells little about the year one looks at, unless there is nothing else.
  return [...nearest.values()].sort((a, b) => Number(far(a) > 60) - Number(far(b) > 60) || (far(a) > 60 ? far(a) - far(b) : 0) || RANK.indexOf(a.genre) - RANK.indexOf(b.genre)).slice(0, SHOWN);
}

export const papers = query('scripts', (w: World, { town, year, genre }: { town: number; year: number; genre?: Genre }): Part[] => {
  const all = libraryOf(w).plansOf(town);
  const t = new Teller(w, year);
  if (all.length === 0) return [{ t: 'prose', head: 'What was written here', text: [['Nobody ever wrote here.']] }];
  const kinds = new Map<Genre, number>();
  for (const p of all) kinds.set(p.genre, (kinds.get(p.genre) ?? 0) + 1);
  const genres = GENRES.filter((g) => kinds.has(g)).map((g) => ({ genre: g, name: GENRE[g][kinds.get(g) === 1 ? 0 : 1], count: kinds.get(g)! })).sort((a, b) => b.count - a.count);
  const [from, to] = [all.reduce((m, p) => Math.min(m, p.year), Infinity), all.reduce((m, p) => Math.max(m, p.year), -Infinity)];
  const most = genres.slice(0, 3).map((g) => `${grouped(g.count)} ${g.name}`);
  const rows = choose(all, year, genre).sort((a, b) => a.year - b.year || a.day - b.day).map((p) => paper(w, p));
  const text = [rich`${all.length === 1 ? 'One text' : `${grouped(all.length)} texts`} written in ${t.town(town)} can be read, ${from === to ? `from ${from}` : `from ${from} to ${to}`}${genres.length > 3 ? `: ${listed([...most, 'others']).join('')}` : ''}. ${genre || all.length <= SHOWN ? '' : `These are from about ${year}.`}`];
  return [{ t: 'papers', head: 'What was written here', town, year, text, genres, rows }];
});

/** How many texts are read in search of a sign, and how many finds are enough. */
const READ = 48;
const FOUND = 5;

export const standsIn = query('scripts', (w: World, { sign }: { sign: number }): Part[] => {
  const x = w.scripts.sign(sign);
  const s = w.scripts.scripts[x.script]!;
  const library = libraryOf(w);
  const { at } = w.history.traditions[s.tradition]!;
  const last = lastOf(w, x);
  const plans = library.plansOf(at).filter((p) => isAlive(x, p.year) && p.year <= last && p.versions.some((v) => v.tradition === s.tradition));
  if (plans.length === 0) return [];
  const rows: { left: string; text: ReturnType<typeof glue> }[] = [];
  let read = 0;
  // Spread over the whole time in which the sign was in use, not the first that come.
  const step = Math.max(1, Math.floor(plans.length / READ));
  for (let k = Math.floor(step / 2); k < plans.length && rows.length < FOUND && read < READ; k += step, read++) {
    const plan = plans[k]!;
    const n = library.doc(plan.id).versions.reduce((m, v) => m + v.lines.reduce((q, l) => q + l.filter((t) => t.sign === sign).length, 0), 0);
    if (n > 0) rows.push({ left: String(plan.year), text: glue(paperRef(w, plan), `, ${THING[plan.support]}${n > 1 ? `; ${count(n, 'time')}` : ''}`) });
  }
  const t = new Teller(w, x.born);
  const where = rich`the texts of ${t.town(at)}`;
  if (rows.length === 0) return [{ t: 'prose', head: 'Texts in which it stands', text: [rich`In ${count(read, 'text')} of ${t.town(at)} it does not stand once: it is a rare sign.`] }];
  return [{ t: 'list', head: 'Texts in which it stands', show: FOUND, note: rich`Some of ${where}; it stood in ${rows.length} of the ${read} that were looked through.`, rows }];
});
