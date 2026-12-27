/** The kinds of texts in plain words, one and several of them. */
import type { Genre } from './types.ts';

export const GENRE: Record<Genre, [one: string, many: string]> = {
  receipt: ['receipt', 'receipts'], 'ration-list': ['ration list', 'ration lists'], inventory: ['inventory', 'inventories'], contract: ['contract', 'contracts'], 'letter-royal': ['letter of a king', 'letters of kings'],
  'letter-private': ['private letter', 'private letters'], 'letter-merchant': ['merchant\u2019s letter', 'merchants\u2019 letters'], 'king-list': ['king list', 'king lists'], annals: ['book of annals', 'books of annals'],
  'royal-inscription': ['royal inscription', 'royal inscriptions'], dedication: ['dedication', 'dedications'], treaty: ['treaty', 'treaties'], law: ['law', 'laws'], boundary: ['boundary stone', 'boundary stones'], epitaph: ['epitaph', 'epitaphs'],
  curse: ['curse', 'curses'], hymn: ['hymn', 'hymns'], lament: ['lament', 'laments'], myth: ['tale of the gods', 'tales of the gods'], omen: ['omen', 'omens'], school: ['school text', 'school texts'], label: ['label', 'labels'],
  graffito: ['scribble on a wall', 'scribbles on walls'], prayer: ['prayer', 'prayers'], proverb: ['collection of proverbs', 'collections of proverbs'], recipe: ['recipe', 'recipes'], 'last-word': ['last message', 'last messages'],
};

/** "A receipt", "an omen". */
export const aText = (kind: Genre): string => `${/^[aeiou]/.test(GENRE[kind][0]) ? 'an' : 'a'} ${GENRE[kind][0]}`;
