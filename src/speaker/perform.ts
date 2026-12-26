/** Which evening it is. */
import type { Asked } from './types.ts';
import type { Telling } from './talk.ts';
import { book } from './book.ts';
import { names } from './naming.ts';
import { words } from './scenes.ts';
import { sentence } from './saying.ts';
import { once, sit } from './sit.ts';
import { reading } from './reading.ts';
import { show } from './showing.ts';
import { story } from './telling.ts';
import { write } from './writing.ts';

export function perform(t: Telling, asked: Asked): void {
  switch (asked.t) {
    case 'words':
      return words(t, asked);
    case 'sentence':
      return sentence(t, asked);
    case 'names':
      return names(t, asked);
    case 'reading':
      return reading(t, asked);
    case 'story':
      return story(t, asked);
    case 'write':
      return write(t, asked);
    case 'book':
      return book(t);
    case 'show':
      return show(t, asked);
    case 'again':
      return once(t, asked);
    case 'sit':
      return sit(t);
  }
}
