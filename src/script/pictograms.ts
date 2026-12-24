/**
 * The pictures that signs begin as. Drawn by hand, one file per kind of thing in `pictograms/`.
 *
 * `PICT_NAMES` is the public list: concepts refer to these names in their `pict` field.
 */
import type { Glyph } from './types.ts';
import { DRAWINGS } from './pictograms/index.ts';

export interface Pictogram {
  glyph: Glyph;
  /** What the drawing shows, for people who read the sign list. */
  note: string;
  /** Other ways peoples have drawn the same thing. */
  variants?: Glyph[];
}

export const PICT_NAMES = [
  // the body
  'head', 'face', 'eye', 'ear', 'mouth', 'nose', 'tooth', 'tongue', 'hand', 'open-hand', 'fist', 'finger', 'arm',
  'foot', 'leg', 'heart', 'breast', 'belly', 'back', 'hair', 'beard', 'bone', 'skull', 'blood-drop', 'footprint',
  'horn', 'wing', 'feather', 'paw', 'hide',
  // people
  'man', 'woman', 'child', 'old-person', 'king', 'priest', 'warrior', 'captive', 'prisoner', 'pregnant-woman',
  'birth', 'mother-and-child', 'couple', 'dancer', 'corpse', 'crowd', 'god', 'ghost', 'mourner', 'sleeper',
  'kneeling-person', 'rider', 'runner', 'swimmer', 'shepherd', 'archer', 'scribe',
  // what people do
  'carry', 'fall', 'fight', 'eat', 'drink', 'speak', 'see', 'give', 'strike', 'sow', 'clasped-hands', 'raised-arms',
  // animals
  'ox', 'cow', 'calf', 'sheep', 'ram', 'goat', 'pig', 'dog', 'horse', 'ass', 'camel', 'lion', 'wolf', 'bear', 'deer',
  'hare', 'fox', 'cat', 'mouse', 'elephant', 'monkey', 'bird', 'flying-bird', 'eagle', 'duck', 'owl', 'crane', 'cock',
  'nest', 'fish', 'snake', 'scorpion', 'turtle', 'frog', 'lizard', 'crab', 'octopus', 'shell', 'snail', 'worm', 'bee',
  'fly', 'ant', 'spider', 'butterfly', 'locust',
  // plants
  'tree', 'palm', 'cedar', 'forest', 'log', 'branch', 'leaf', 'root', 'thorn', 'flower', 'lotus', 'reed', 'grass',
  'seed', 'sprout', 'grain-ear', 'sheaf', 'vine', 'grape', 'fruit', 'olive', 'pomegranate', 'pod', 'gourd', 'onion',
  'mushroom',
  // land and water
  'mountain', 'hill', 'valley', 'cave', 'volcano', 'mound', 'island', 'desert-dune', 'field', 'garden', 'canal',
  'road', 'crossroads', 'bridge', 'boundary-stone', 'water', 'river', 'spring', 'waterfall', 'lake', 'sea-waves',
  'marsh',
  // sky
  'sky', 'sun', 'rising-sun', 'eclipse', 'moon-crescent', 'full-moon', 'star', 'stars', 'comet', 'night', 'cloud',
  'rain', 'snow', 'lightning', 'rainbow', 'wind', 'whirlwind',
  // fire, building, furniture
  'fire', 'smoke', 'torch', 'lamp', 'hearth', 'kiln', 'stone', 'brick', 'house', 'hut', 'tent', 'palace', 'door',
  'gate', 'window', 'wall', 'tower', 'town-in-a-ring', 'temple', 'altar', 'tomb', 'stela', 'pillar', 'stairs', 'well',
  'granary', 'fence', 'fold', 'bed', 'stool', 'throne', 'table', 'chest',
  // vessels and food
  'jar', 'bowl', 'cup', 'cauldron', 'jug', 'spouted-jar', 'basket', 'sack', 'bucket', 'ladle', 'mortar', 'quern',
  'bread', 'meat', 'egg', 'cheese', 'beer-jar', 'wine-jar', 'honeycomb',
  // tools
  'axe', 'hammer', 'knife', 'plough', 'sickle', 'net', 'hook', 'needle', 'spindle', 'loom', 'saw', 'adze', 'brush',
  'chisel', 'reed-pen', 'writing-tablet', 'scroll', 'hoe', 'spade', 'pitchfork', 'tongs', 'bellows', 'anvil', 'whip',
  'trap', 'shears', 'nail', 'drill', 'plumb-line', 'potters-wheel', 'fan',
  // war
  'bow', 'arrow', 'quiver', 'spear', 'sword', 'dagger', 'mace', 'sling', 'shield', 'helmet', 'armour', 'chariot',
  'standard', 'siege-ladder', 'battering-ram',
  // going from place to place
  'boat', 'ship', 'raft', 'sail', 'oar', 'anchor', 'wheel', 'cart', 'sled', 'yoke', 'bridle', 'litter',
  // trade, dress, music
  'scales', 'weight', 'seal', 'ingot', 'bead', 'ring', 'tally', 'token', 'purse', 'loincloth', 'robe', 'cloth', 'belt',
  'hat', 'crown', 'necklace', 'sandal', 'comb', 'mirror', 'bundle-of-wool', 'drum', 'harp', 'flute', 'trumpet',
  'rattle', 'bell',
  // emblems
  'knot', 'rope', 'chain', 'staff', 'sceptre', 'crook', 'snake-staff', 'mask', 'idol', 'incense-burner', 'winged-sun',
  'spiral', 'maze', 'eye-with-tears', 'crossed-sticks',
  // gestures: ideas that have no shape of their own
  'enter', 'exit', 'up', 'down', 'inside', 'outside', 'above', 'below', 'between', 'around', 'through', 'split',
  'join', 'turn', 'balance', 'half', 'equal', 'opposite', 'many',
  // counting marks
  'stroke', 'dot', 'ring-impression', 'cone-impression',
] as const;

export type PictName = (typeof PICT_NAMES)[number];

/** Other names under which a drawing may be asked for. */
export const PICT_ALIASES: Readonly<Record<string, PictName>> = {
  'old-man': 'old-person', 'old-woman': 'old-person', elder: 'old-person', blood: 'blood-drop', drop: 'blood-drop',
  person: 'man', moon: 'moon-crescent', crescent: 'moon-crescent', sea: 'sea-waves', waves: 'sea-waves',
  wave: 'sea-waves', dune: 'desert-dune', desert: 'desert-dune', sand: 'desert-dune', town: 'town-in-a-ring',
  city: 'town-in-a-ring', grain: 'grain-ear', barley: 'grain-ear', wheat: 'grain-ear', 'beer-jar-with-straw': 'beer-jar',
  beer: 'beer-jar', wine: 'wine-jar', wool: 'bundle-of-wool', tears: 'eye-with-tears', ladder: 'siege-ladder',
  pen: 'reed-pen', tablet: 'writing-tablet', pot: 'jar', cone: 'cone-impression', 'finger-ring': 'ring',
};

export const PICTOGRAMS: Record<string, Pictogram> = DRAWINGS;

/** A drawing by name or alias; undefined when there is none. */
export function pictogram(name: string): Pictogram | undefined {
  return PICTOGRAMS[name] ?? PICTOGRAMS[PICT_ALIASES[name] ?? ''];
}
