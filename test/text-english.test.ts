import { describe, expect, it } from 'vitest';
import { english, newContext, ordinalWord, words } from '../src/text/english.ts';
import { SENTENCES, SENTENCE_NAMES } from '../src/tongue/sentences.ts';
import type { NameRef } from '../src/tongue/meaning.ts';

const key = (r: NameRef): string => `${r.t}${'id' in r ? r.id : ''}`;
const table = new Map(SENTENCE_NAMES.map(([r, s]) => [key(r), s]));
const names = (r: NameRef): string => table.get(key(r)) ?? '?';

describe('english', () => {
  it('says the sentences of the interlingua word for word', () => {
    const wrong = SENTENCES.map(({ u, en }) => ({ got: english(u, names, newContext()), en })).filter((x) => x.got !== x.en);
    expect(wrong).toEqual([]);
  });

  it('spells numbers', () => {
    expect([1, 12, 21, 40, 99, 100, 300, 342, 1000, 12000, 12345].map(words)).toEqual(['one', 'twelve', 'twenty-one', 'forty', 'ninety-nine', 'a hundred', 'three hundred', '342', 'a thousand', 'twelve thousand', '12,345']);
    expect([1, 2, 3, 12, 20, 27, 101, 112].map(ordinalWord)).toEqual(['first', 'second', 'third', 'twelfth', 'twentieth', 'twenty-seventh', '101st', '112th']);
  });
});
