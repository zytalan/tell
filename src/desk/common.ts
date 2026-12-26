/** What anybody who has read the papers of a few palaces expects of the next one, whatever its language: general knowledge, none of it about this world. */
import { concept, hasConcept } from '../tongue/concepts/index.ts';

/**
 * What archives talk about, in words out of a thousand: he and to and give, sheep and silver and the king's year. The
 * numbers are rounded from texts of other worlds.
 */
const ARCHIVES: Readonly<Record<string, number>> = Object.fromEntries(
  `f:pro:3sg 60 f:adp:to 34 f:pro:1sg 32 measure 25 f:cop 23 year 21 f:art:def 20 f:adp:in-time 19 wheat 17 day 13 f:pro:3pl 13 f:link:and 12 f:pro:2sg 12 f:neg 11 overseer 10 f:gen 10 give 9
  king 9 f:opt 8 f:dem:this 7 son 7 f:adp:for 7 f:total 7 say 6 f:adp:by 6 man 6 sign 5 jar 5 pound 5 seed 5 f:rel 5 bring 5 word 4.5 storehouse 4.5 f:quant:no 4.5 silver 4.5 person 4.5 house 4.3 bread 4.3
  lord 4 f:adp:at 4 f:adp:before 4 f:adp:from 4 pay 4 tax 4 send 3.6 make 3.6 beer 3.5 ounce 3.5 come 3.4 hear 3.2 messenger 3.2 sheep 3.2 wool 3 receive 3 take 3 merchant 3 big 3 know 3 weight 2.7 see 2.7 witness 2.5
  harvest 2.5 f:link:if 2.5 gold 2.4 f:link:that 2.4 hand 2.4 cloth 2.4 one 2.3 name 2.3 small 2.3 donkey 2.2 go 2.1 thing 2 child 2 die 2 eat 2 ten 2 land 2 brother 2 god 2 field 2 f:pro:1pl 2 f:fut 3 f:done 3`
    .trim()
    .split(/\s+/)
    .reduce<[string, number][]>((out, x, i, all) => (i % 2 === 0 ? [...out, [x, Number(all[i + 1])]] : out), []),
);

/** The share of all words of a text that a meaning may be expected to have. */
export function commonness(means: string): number {
  const known = ARCHIVES[means];
  if (known !== undefined) return known / 1000;
  return (hasConcept(means) ? concept(means).freq : 5) * 5e-5;
}

const COUNTABLE = new Set(['animal', 'thing', 'stuff', 'plant', 'person', 'man', 'woman', 'place']);
const NEVER = new Set(['sky', 'land', 'water', 'body', 'disaster', 'time', 'fire', 'speech', 'war', 'music', 'faith', 'law']);

/** Whether a storehouse counts it: goods, beasts, vessels and people, not hills and stars. */
export function isCounted(means: string): boolean {
  if (!hasConcept(means)) return false;
  const c = concept(means);
  return c.pos === 'n' && COUNTABLE.has(c.sort as string) && !NEVER.has(c.field);
}

/** What clerks draw beside figures, in pictures out of a thousand. The mean of the archives of other worlds, each world counting alike. */
const DRAWN: Readonly<Record<string, number>> = Object.fromEntries(
  `measure 255.3 wheat 95.7 pound 77.4 rice 54.4 jar 50.3 sheep 37.2 slave 29.8 cloth 29.2 millet 27.2 oil 24.5 barley 22.2 ounce 22.0 wool 21.0 basket 18.0 bread 17.3 pig 17.2 beer 13.8 gold 13.2 woman 12.5 goat 11.0 copper 9.7 ram 9.6 donkey 9.6 child 9.5 coin 9.1 ivory 9.1 bronze 8.1 lamb 7.6 man 6.5 iron 6.4 incense 6.0 sack 5.3 cow 5.3 honey 5.0 salt 4.5 pot 3.3 ewe 3.3 silver 3.3 hoe 3.3 onion 3.0 flour 2.7 cup 2.6 seat 2.6 bowl 2.5 knife 2.0 bed 2.0 papyrus 1.3 fig 1.3 fish 1.3 jug 1.0 bracelet 0.7 comb 0.7 mirror 0.7 necklace 0.7 horse 0.7 bundle 0.7`
    .trim()
    .split(/\s+/)
    .reduce<[string, number][]>((out, x, i, all) => (i % 2 === 0 ? [...out, [x, Number(all[i + 1])]] : out), []),
);

/** How often a storehouse draws a thing beside a figure, against other things. */
export const drawn = (means: string): number => DRAWN[means] ?? (isCounted(means) ? 0.3 : 0.02);

/** Words that say how much of a thing. */
export const MEASURES: ReadonlySet<string> = new Set(['measure', 'jar', 'pound', 'ounce', 'sack', 'basket', 'jug', 'cup', 'piece', 'pair']);

/** What has no shape of its own is drawn as what it comes in: silver is a bar, salt a sack, oil and wine are jars. */
export const COMES_AS: Readonly<Record<string, readonly string[]>> = {
  ingot: ['silver', 'copper', 'gold', 'tin', 'iron', 'bronze', 'lead'],
  sack: ['salt', 'flour', 'grain', 'spice'],
  jar: ['oil', 'wine', 'beer', 'honey'],
  'wine-jar': ['oil', 'beer'],
  'beer-jar': ['wine'],
  bead: ['glass', 'amber'],
  horn: ['ivory'],
  cloth: ['blanket', 'garment'],
  jug: ['oil', 'wine'],
};
