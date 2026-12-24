import { drawings } from './notation.ts';

/** Emblems, ideas that have no shape of their own, and counting marks. */
export const EMBLEMS = drawings({
  knot: [
    'a knot',
    'c 2,34 44,34 66,28 76,50 66,72 44,66 2,66 | c 98,34 56,34 34,28 24,50 34,72 56,66 98,66',
  ],
  rope: [
    'a twisted rope',
    'c 38,3 40,10 62,20 62,28 38,42 38,50 62,64 62,72 40,84 38,97 | c 62,3 60,10 38,20 38,28 62,42 62,50 38,64 38,72 60,84 62,97',
  ],
  chain: ['a chain', 'o 50,16 13,13 | l 50,23 50,43 | o 50,50 13,13 | l 50,57 50,77 | o 50,84 13,13'],
  staff: [
    'a staff with its knob',
    'l 50,18 50,97 | o 50,10 8 | l 40,30 60,30 | l 40,38 60,38 | l 42,97 58,97',
  ],
  sceptre: [
    'a sceptre like a lotus bud',
    'l 50,40 50,97 | sC 50,3 38,16 40,34 50,40 | mc 48,40 28,34 24,12 | l 38,48 62,48 | l 38,56 62,56',
  ],
  crook: ["a shepherd's crook", 'c 34,97 36,54 34,22 50,5 68,14 68,34 56,36 | l 28,52 42,52 | l 28,62 42,62'],
  'snake-staff': [
    'a snake on a staff',
    'l 50,3 50,97 | c 30,92 56,88 68,76 50,64 32,54 50,42 66,30 52,18 32,14 20,24 | l 20,24 10,20',
  ],
  mask: [
    'a mask',
    'sC 50,5 18,8 12,44 28,82 50,96 | mC 22,38 34,28 45,42 32,48 | C 30,64 50,58 70,64 50,84 | l 50,40 44,55 56,55 | ml 14,28 2,20',
  ],
  idol: [
    'a stone idol with folded arms',
    'sC 50,2 38,8 40,24 42,32 22,38 22,60 38,68 38,97 50,97 | l 50,12 50,22 | l 26,48 62,48 | l 38,58 74,58 | l 50,72 50,97',
  ],
  'incense-burner': [
    'an incense burner',
    'l 18,50 82,50 | sc 24,50 32,64 50,66 | sl 32,96 44,66 50,66 | l 26,96 74,96 | c 42,42 32,30 50,20 40,3 | c 58,42 48,30 66,20 58,6',
  ],
  'winged-sun': [
    'a sun with wings',
    'o 50,32 12 | mc 39,26 24,18 1,14 | ml 1,14 5,31 16,32 19,44 30,44 34,55 44,43 | ml 14,18 16,32 | ml 27,21 30,44 | sl 43,45 38,64 50,64',
  ],
  spiral: [
    'two spirals in one',
    'c 50,50 60,44 66,56 54,68 36,62 30,42 46,22 72,26 88,50 | c 50,50 40,56 34,44 46,32 64,38 70,58 54,78 28,74 12,50',
  ],
  maze: [
    'a maze',
    'l 42,96 5,96 5,5 95,5 95,96 58,96 58,78 77,78 77,23 23,23 23,78 42,78 | l 41,60 41,41 59,41 59,60 50,60 50,96',
  ],
  'eye-with-tears': [
    'a weeping eye',
    'sc 5,34 26,14 50,9 | sc 5,34 28,50 50,54 | d 50,32 9 | l 30,60 26,90 | l 50,64 50,97 | l 70,60 74,90',
  ],
  'crossed-sticks': [
    'two sticks lashed crosswise',
    'l 10,6 90,94 | l 90,6 10,94 | L 50,36 62,50 50,64 38,50',
    'l 12,12 88,88 | l 88,12 12,88',
  ],
  enter: [
    'a foot inside a doorway',
    'l 6,97 6,6 94,6 94,97 | C 40,56 56,50 62,62 58,76 60,92 44,94 44,78 | d 36,42 4 | d 47,37 4 | d 58,38 4',
  ],
  exit: [
    'a foot leaving a doorway',
    'l 8,46 8,4 92,4 92,46 | C 60,74 44,80 38,68 42,54 40,38 56,36 56,52 | d 64,88 4 | d 53,93 4 | d 42,92 4',
  ],
  up: ['up from the ground', 'l 6,95 94,95 | l 50,95 50,8 | l 24,36 50,6 76,36'],
  down: ['down from the sky', 'l 6,5 94,5 | l 50,5 50,92 | l 24,64 50,94 76,64'],
  inside: ['something in a vessel', 'l 8,14 8,88 92,88 92,14 | d 50,52 11'],
  outside: ['something beside a vessel', 'l 4,14 4,88 58,88 58,14 | d 82,50 11'],
  above: ['something over a line', 'l 6,68 94,68 | l 26,84 74,84 | d 50,32 12'],
  below: ['something under a line', 'l 6,32 94,32 | l 26,16 74,16 | d 50,68 12'],
  between: ['something between two posts', 'l 12,6 12,94 | l 88,6 88,94 | d 50,50 11'],
  around: ['a way round a post', 'd 50,54 10 | a 50,54 38,36 135,-160 | l 4,28 13,46 32,38'],
  through: ['a way through a gap', 'l 50,4 50,34 | l 50,66 50,96 | l 4,50 94,50 | l 72,32 95,50 72,68'],
  split: ['a stem split by a wedge', 'mc 46,97 46,62 38,38 8,6 | L 50,50 39,20 61,20'],
  join: [
    'two sticks lashed into one',
    'l 3,40 66,40 | l 34,60 97,60 | l 40,28 40,72 | l 50,28 50,72 | l 60,28 60,72',
  ],
  turn: ['a way that turns back', 'c 22,94 18,30 34,8 62,8 78,30 78,74 | l 58,56 78,78 97,56'],
  balance: ['two loads in balance', 'l 4,46 96,46 | L 50,46 68,92 32,92 | d 14,32 9 | d 86,32 9'],
  half: ['a disc half dark', 'o 50,50 42 | l 50,8 50,92 | l 50,26 18,26 | l 50,42 9,42 | l 50,58 9,58 | l 50,74 18,74'],
  equal: ['two rods of one length', 'l 16,36 84,36 | l 16,64 84,64 | l 8,14 8,86 | l 92,14 92,86'],
  opposite: ['two points against each other', 'l 6,10 42,50 6,90 | l 94,10 58,50 94,90 | l 50,6 50,94'],
  many: [
    'a heap',
    'd 50,16 7 | d 38,36 7 | d 62,36 7 | d 26,56 7 | d 50,56 7 | d 74,56 7 | d 14,76 7 | d 38,76 7 | d 62,76 7 | d 86,76 7 | l 3,92 97,92',
  ],
  stroke: ['one stroke', 'l 50,8 50,92'],
  dot: ['the print of a round stylus end', 'd 50,50 15'],
  'ring-impression': ['the print of a hollow reed', 'o 50,50 28'],
  'cone-impression': ['the print of a stylus held aslant', 'C 50,92! 30,40 32,18 50,8 68,18 70,40'],
});
