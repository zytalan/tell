/** Everything the page can ask about a world. To add a question, write it in this folder and name it here. */
import { film, ground, names, routes } from './atlas.ts';
import { find } from './find.ts';
import { dictionary, grammar } from './grammar.ts';
import { papers, standsIn, thing } from './papers.ts';
import { relics } from './relics.ts';
import { object, wording } from './sheets/document.ts';
import { sheet } from './sheets/index.ts';
import { strokes } from './sheets/sign.ts';
import { signs } from './signs.ts';
import { said, tree } from './tree.ts';
import { voices } from './voices.ts';

export const QUERIES = { ground, film, names, routes, sheet, grammar, dictionary, signs, papers, standsIn, thing, tree, said, find, voices, relics, object, wording, strokes };

export type Queries = typeof QUERIES;
export type QueryName = keyof Queries;
export type Args<Q extends QueryName> = Parameters<Queries[Q]['run']>[1];
export type Answer<Q extends QueryName> = ReturnType<Queries[Q]['run']>;
export type { AnyQuery } from './query.ts';
