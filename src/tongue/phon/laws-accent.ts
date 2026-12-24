/**
 * Sound laws of tone and accent. They change every word at once and change what later laws can do, so they are rare: a
 * language moves its accent once or twice in the time of this simulation, or never.
 */
import { segs } from './features.ts';
import { listSounds } from './ipa.ts';
import { LONG, VOICED, VOWELS, sum, type Profile } from './profile.ts';
import { atLeast, braces, custom, reach, type Draft, type Schema } from './schema.ts';

const HIGH = 1;
const LOW = 2;
const MID = 3;
const RISING = 4;
const FALLING = 5;
const LETTER = ['', 'H', 'L', 'M', 'R', 'F'];
const NAME = ['no', 'high', 'low', 'middle', 'rising', 'falling'];

/** Mean number of syllables. */
const measure = (p: Profile): number => (p.words === 0 ? 0 : sum(p.count, VOWELS) / p.words);
/** 1 for languages of short words, in which a tone has work to do; 0.15 for those of long ones. */
const terse = (p: Profile): number => (measure(p) < 1.7 ? 1 : measure(p) < 2.2 ? 0.45 : 0.15);
/** Tones that bear a real part of the vocabulary, unmarked syllables counting as one. */
function tonesOf(p: Profile): number[] {
  const n = sum(p.count, VOWELS);
  return [0, HIGH, LOW, MID, RISING, FALLING].filter((t) => p.tones[t]! > 0.02 * n);
}
const isTonal = (p: Profile): boolean => p.toned > 0.04;

// ---------------------------------------------------------------------------------------------------------------
// Tone
// ---------------------------------------------------------------------------------------------------------------

const TONE: Schema[] = [
  custom({
    id: 'tone-from-codas', name: 'Final throat sounds leave a tone behind', family: 'tone', drift: { tone: 1, closure: -1, throat: -1 }, most: 0.9,
    seen: 'Vietnamese, Chinese, Slavey, Navajo, Hu',
    weight: (p) => (isTonal(p) ? 0 : 3 * terse(p) * reach(p, 0.8 * sum(p.closing, segs('ʔ h')) + 0.2 * sum(p.last, segs('s')))),
    instances: (rng, p) => {
      const breath = p.own(segs('h s')).filter((c) => p.closing[c]! > 0);
      const lost = p.own(segs('ʔ')).filter((c) => p.closing[c]! > 0);
      const turn = rng.chance(0.75);
      const rules: string[] = [];
      const says: string[] = [];
      const add = (ids: number[], tone: number): void => {
        if (ids.length === 0) return;
        rules.push(`V${braces(ids)} > V[+${LETTER[tone]}] 0 / _{C #}`);
        says.push(`${listSounds(ids)} ${ids.length === 1 ? 'leaves' : 'leave'} a ${NAME[tone]} tone`);
      };
      const contour = measure(p) < 1.6 && rng.chance(0.5);
      add(lost, turn ? (contour ? RISING : HIGH) : LOW);
      add(breath, turn ? (contour ? FALLING : LOW) : HIGH);
      return rules.length === 0 ? [] : [{ rules, gloss: `At the end of a syllable ${says.join(', and ')} on the vowel and ${says.length === 1 && lost.length + breath.length === 1 ? 'is' : 'are'} lost.` }];
    },
  }),
  custom({
    id: 'tone-from-stops', name: 'Final stops leave a tone behind', family: 'tone', drift: { tone: 1, closure: -1 }, most: 0.9,
    seen: 'Lhasa Tibetan, Mandarin, Cheyenne',
    weight: (p) => (p.tones[HIGH]! > 0.25 * sum(p.count, VOWELS) ? 0 : 0.9 * terse(p) * reach(p, sum(p.last, segs('p t k q')))),
    instances: (rng, p) => {
      const own = p.own(segs('p t k q')).filter((c) => p.last[c]! > 0);
      if (own.length === 0) return [];
      const tone = p.tones[HIGH]! > 0 ? RISING : rng.chance(0.7) ? HIGH : LOW;
      return [{ rules: [`V${braces(own)} > V[+${LETTER[tone]}] 0 / _#`], gloss: `At the end of a word ${listSounds(own)} ${own.length === 1 ? 'is' : 'are'} lost and ${own.length === 1 ? 'leaves' : 'leave'} a ${NAME[tone]} tone on the vowel.` }];
    },
  }),
  custom({
    id: 'tone-from-onsets', name: 'Voiced beginnings turn into low tones', family: 'tone', drift: { tone: 1, voice: -1 }, most: 1,
    seen: 'Khmu, Lhasa Tibetan, Punjabi, Cham',
    weight: (p) => (isTonal(p) ? 0 : 1.2 * terse(p) * reach(p, sum(p.first, VOICED)) * (atLeast(p, segs('b d g'), 2) ? 1 : 0.3)),
    instances: (_, p) => {
      const short = measure(p) < 1.7;
      const edge = short ? '' : '#';
      return [
        {
          rules: [`V > [+L] / ${edge}O[+voice](R)?_`, `O[+voice] > [-voice]${short ? '' : ' / #_'}`],
          gloss: `Voiced stops and fricatives${short ? '' : ' at the beginning of a word'} become voiceless, and the vowel after them gets a low tone.`,
        },
        {
          rules: [`V > [+L] / ${edge}O[+voice](R)?_`, `V > [+H] / ${edge}O[-voice](R)?_`, `O[+voice] > [-voice]${short ? '' : ' / #_'}`],
          gloss: `The vowel gets a low tone after voiced stops and fricatives and a high one after voiceless ones; then the voiced ones become voiceless${short ? '' : ' at the beginning of a word'}.`,
        },
      ];
    },
  }),
  custom({
    id: 'tone-split', name: 'Tones split after voiced consonants', family: 'tone', drift: { tone: 1, voice: -1 }, most: 1,
    seen: 'Middle Chinese to Cantonese, Thai, Hmong',
    weight: (p) => (isTonal(p) && tonesOf(p).length <= 3 ? 1.6 * terse(p) * reach(p, sum(p.first, VOICED)) : 0),
    instances: (rng, p) => {
      const have = tonesOf(p);
      const free = [LOW, MID, RISING, FALLING, HIGH].filter((t) => !have.includes(t));
      const after = '/ O[+voice](R)?_';
      const rules: string[] = [];
      const says: string[] = [];
      for (const t of have) {
        const to = t === HIGH ? free.find((x) => x === MID || x === RISING) : t === 0 ? free.find((x) => x === LOW || x === MID) : t === RISING || t === FALLING ? free.find((x) => x === LOW) : undefined;
        if (to === undefined || (rules.length > 0 && rng.chance(0.3))) continue;
        free.splice(free.indexOf(to), 1);
        rules.push(`V[${t === 0 ? '-tone' : `+${LETTER[t]}`}] > [+${LETTER[to]}] ${after}`);
        says.push(`${t === 0 ? 'plain' : NAME[t]} vowels get a ${NAME[to]} tone`);
      }
      if (rules.length === 0) return [];
      rules.push('O[+voice] > [-voice]');
      return [{ rules, gloss: `After voiced stops and fricatives ${says.join(', and ')}; then these consonants become voiceless.` }];
    },
  }),
  custom({
    id: 'tone-merger', name: 'Two tones fall together', family: 'tone', drift: { tone: -1 }, most: 0.8,
    seen: 'Mandarin, Vietnamese of Hue, Limburgish',
    weight: (p) => (tonesOf(p).length >= 5 ? 2 : tonesOf(p).length === 4 ? 1.4 : tonesOf(p).length === 3 && isTonal(p) ? 0.6 : 0),
    instances: (rng, p) => {
      const have = tonesOf(p);
      const ways: [number, number, number][] = [
        [MID, 0, 2], [MID, LOW, 1.4], [MID, HIGH, 0.8], [RISING, HIGH, 1.4], [RISING, MID, 0.8], [FALLING, LOW, 1.4], [FALLING, HIGH, 0.8], [RISING, FALLING, 0.8], [LOW, 0, 0.8], [HIGH, 0, 0.3],
      ];
      const own = ways.filter(([a, b]) => have.includes(a) && have.includes(b));
      const out: Draft[] = [];
      for (let k = 0; k < 3 && own.length > 0; k++) {
        const i = rng.weighted(own.map((x) => x[2]));
        const [a, b] = own.splice(Math.max(0, i), 1)[0]!;
        out.push({ rules: [`V[+${LETTER[a]}] > [${b === 0 ? '-tone' : `+${LETTER[b]}`}]`], gloss: `The ${NAME[a]} tone ${b === 0 ? 'is lost' : `becomes ${NAME[b]}`}.` });
      }
      return out;
    },
  }),
  custom({
    id: 'tone-spread', name: 'Tones spread to the next syllable', family: 'tone', most: 0.8,
    seen: 'Shona, Chichewa, Kikuyu, Yoruba',
    weight: (p) => (p.tones[0]! > 0.1 * sum(p.count, VOWELS) ? 1 : 0) * 2 * reach(p, 0.5 * p.tones[HIGH]! * Math.max(0, measure(p) - 1)),
    instances: (rng) =>
      rng.shuffle([
        { rules: ['V[-tone] > [+H] / V[+H]C0_'], gloss: 'A high tone spreads to the next syllable if that has none.' },
        { rules: ['V[-tone] > [+H] / V[+H]C0_C0V'], gloss: 'A high tone spreads to the next syllable, but not to the last one.' },
        { rules: ['V[-tone] > [+H] / _C0V[+H]'], gloss: 'A high tone spreads to the syllable before if that has none.' },
      ]),
  }),
  custom({
    id: 'tone-gliding', name: 'Tones run into each other', family: 'tone', most: 0.8,
    seen: 'Yoruba, Hausa, Attic Greek',
    weight: (p) => (isTonal(p) && measure(p) > 1.5 && tonesOf(p).length <= 3 ? 1.4 * reach(p, 0.4 * Math.min(p.tones[HIGH]!, p.tones[LOW]! + p.tones[0]!)) : 0),
    instances: (rng, p) =>
      rng.shuffle([
        ...(p.tones[LOW]! > 0
          ? [
              { rules: ['V[+L] > [+F] / V[+H]C0_#, V[+H]C0_C#'], gloss: 'A final low tone after a high one becomes falling.' },
              { rules: ['V[+H] > [+R] / V[+L]C0_'], gloss: 'A high tone after a low one becomes rising.' },
            ]
          : []),
        { rules: ['V[+H] > [+F] / _C0#'], gloss: 'High tones become falling in the last syllable.' },
      ]),
  }),
  custom({
    id: 'tone-lowering', name: 'Final high tones fall', family: 'tone', drift: { tone: -1 }, most: 0.8,
    seen: 'Kinyarwanda, Tswana, Seoul Korean',
    weight: (p) => (isTonal(p) && measure(p) > 1.5 ? 1.2 * reach(p, 0.4 * p.tones[HIGH]!) : 0),
    instances: (rng, p) => {
      const to = p.tones[LOW]! > 0 ? ['+L', 'low'] : ['-tone', 'plain'];
      return rng.shuffle([
        { rules: [`V[+H] > [${to[0]}] / _C0#`], gloss: `High tones become ${to[1]} in the last syllable.` },
        { rules: [`V[+H] > [${to[0]}] / V[+H]C0_`], gloss: `Of two high tones in a row the second becomes ${to[1]}.` },
        { rules: [`V[+H] > [${to[0]}] / _C0V[+H]`], gloss: `Of two high tones in a row the first becomes ${to[1]}.` },
      ]);
    },
  }),
  custom({
    id: 'tone-depression', name: 'Voiced consonants pull tones down', family: 'tone', most: 0.8,
    seen: 'Zulu, Ewe, Shona, Wu',
    weight: (p) => (p.tones[HIGH]! > 0 && !tonesOf(p).includes(RISING) ? 1.2 * reach(p, 0.5 * sum(p.count, VOICED) * (p.tones[HIGH]! / Math.max(1, sum(p.count, VOWELS)))) : 0),
    instances: () => [{ rules: ['V[+H] > [+R] / O[+voice]_'], gloss: 'High tones become rising after voiced stops and fricatives.' }],
  }),
  custom({
    id: 'tone-apocope', name: 'Final vowels leave their tone behind', family: 'tone', drift: { tone: 1, length: -1, closure: 1 }, most: 0.8,
    seen: 'Bamileke, Mende, Miyako',
    weight: (p) => (p.toned > 0.2 && measure(p) > 1.8 ? 1.8 * reach(p, 0.3 * sum(p.last, VOWELS)) : 0),
    instances: (rng, p) => {
      const low = p.tones[LOW]! > p.tones[0]! ? 'L' : '';
      const mark = low ? '+L' : '-tone';
      const high = rng.chance(0.5) ? ' +high' : '';
      return [
        {
          rules: [`V[+H] > [+F] / _CV[${mark} -long${high}]#`, `V[+H -long${high}] > 0 / V[+H]C_#`, `V[${mark} -long${high}] > 0 / VC_#`],
          gloss: `${high ? 'Final high vowels' : 'Final short vowels'} without a high tone are lost, and a high tone before them becomes falling.`,
        },
      ];
    },
  }),
  custom({
    id: 'tone-loss', name: 'Tones are lost', family: 'tone', drift: { tone: -1 }, most: 1,
    seen: 'Swahili, Korean, Songhay of Timbuktu',
    weight: (p) => (p.toned > 0.01 ? 0.3 * (measure(p) > 1.9 ? 1 : 0.15) * (p.toned < 0.12 ? 2 : 1) : 0),
    instances: (rng, p) => {
      const lose = 'V[+tone] > [-tone]';
      if (p.accent) return [{ rules: [lose], gloss: 'Differences of tone are lost.' }];
      return [
        rng.chance(0.65)
          ? { rules: [lose, 'V > [+stress] / _C0VC0#, #C0_C0#'], gloss: 'Differences of tone are lost, and the last syllable but one gets an accent.' }
          : { rules: [lose, 'V > [+stress] / #C0_'], gloss: 'Differences of tone are lost, and the first syllable gets an accent.' },
      ];
    },
  }),
];

// ---------------------------------------------------------------------------------------------------------------
// Accent
// ---------------------------------------------------------------------------------------------------------------

const TO_INITIAL: Draft = { rules: ['V > [+stress] / #C0_'], gloss: 'The accent moves to the first syllable.' };
const TO_FINAL: Draft = { rules: ['V > [+stress] / _C0#'], gloss: 'The accent moves to the last syllable.' };
const TO_PENULT: Draft = { rules: ['V > [+stress] / _C0VC0#'], gloss: 'The accent moves to the last syllable but one.' };

const ACCENT: Schema[] = [
  custom({
    id: 'accent-initial', name: 'The accent moves to the beginning', family: 'accent', drift: { accent: 1 }, most: 1, rest: 2600,
    seen: 'Germanic, Old Irish, Czech, Latvian, Hungarian',
    weight: (p) => (p.accent && p.stress.t !== 'initial' ? 0.3 : 0),
    instances: () => [TO_INITIAL],
  }),
  custom({
    id: 'accent-penult', name: 'The accent moves to the last syllable but one', family: 'accent', most: 1, rest: 2600,
    seen: 'Polish, Welsh, Swahili, Quechua',
    weight: (p) => (p.accent && p.stress.t !== 'penult' ? (p.stress.t === 'final' ? 0.2 : 0.28) : 0),
    instances: () => [TO_PENULT],
  }),
  custom({
    id: 'accent-final', name: 'The accent moves to the end', family: 'accent', drift: { accent: -1 }, most: 1, rest: 2600,
    seen: 'Turkish, Persian, Yucatec, Uyghur',
    weight: (p) => (p.accent && p.stress.t !== 'final' ? (p.stress.t === 'initial' ? 0.08 : 0.25) : 0),
    instances: () => [TO_FINAL],
  }),
  custom({
    id: 'accent-weight', name: 'The accent goes to heavy syllables', family: 'accent', most: 1, rest: 2600,
    seen: 'Latin, spoken Arabic, Munster Irish',
    weight: (p) => (p.accent && p.stress.t !== 'weight' && measure(p) > 2.2 && (p.long > 0.05 || sum(p.beforeC, p.consonants) > 0.2 * p.words) ? 0.24 : 0),
    instances: () => [
      {
        rules: ['V > [+stress] / #C0_C0VC0#', 'V > [+stress] / _C0VC0VC0#', 'V[+heavy] > [+stress] / _C0VC0#'],
        gloss: 'The accent moves to the last syllable but one if that is heavy, else to the one before.',
      },
    ],
  }),
  custom({
    id: 'accent-retraction', name: 'The accent draws back from the last syllable', family: 'accent', drift: { accent: 1 }, most: 0.9, rest: 2600,
    seen: 'Serbo-Croatian, Aeolic Greek, Lithuanian dialects',
    weight: (p) => {
      const many = p.words - p.syllables[0]! - p.syllables[1]!;
      return p.accent && many > 0 && p.stress.t !== 'final' ? 1.2 * reach(p, p.accentFromEnd[0]!) : p.stress.t === 'final' ? 0.15 : 0;
    },
    instances: (_, p) => [
      { rules: ['V > [+stress] / _C0V[+stress]C0#'], gloss: 'An accent on the last syllable moves back by one syllable.' },
      ...(p.long > 0.05 ? [{ rules: ['V > [+stress] / _C0V[+stress -long]C0#'], gloss: 'An accent on a last syllable with a short vowel moves back by one syllable.' }] : []),
    ],
  }),
  custom({
    id: 'accent-to-length', name: 'Long vowels draw the accent', family: 'accent', drift: { accent: -1 }, most: 0.8, rest: 2600,
    seen: 'Lithuanian, Munster Irish, Slavic',
    weight: (p) => (p.accent && p.long > 0.06 ? 0.5 * reach(p, sum(p.weak, LONG)) : 0),
    instances: () => [
      { rules: ['V:[-stress] > [+stress] / V[+stress -long]C0_'], gloss: 'The accent moves from a short vowel to a long vowel in the next syllable.' },
      { rules: ['V:[-stress] > [+stress] / _C0V[+stress -long]'], gloss: 'The accent moves from a short vowel to a long vowel in the syllable before.' },
    ],
  }),
  custom({
    id: 'accent-regular', name: 'The accent becomes regular', family: 'accent', most: 0.6, rest: 1500,
    seen: 'Welsh, Macedonian, Polish',
    weight: (p) => (p.accent ? 1.1 * reach(p, 0.6 * p.misplaced) : 0),
    instances: (_, p) => {
      const to = p.stress.t === 'initial' ? TO_INITIAL : p.stress.t === 'final' ? TO_FINAL : p.stress.t === 'penult' ? TO_PENULT : null;
      return to === null ? [] : [{ rules: to.rules, gloss: to.gloss.replace('The accent moves to', 'Words with another accent get it on') }];
    },
  }),
  custom({
    id: 'accent-rise', name: 'An accent arises', family: 'accent', most: 1, rest: 2600,
    seen: 'Ossetic, Udmurt, Indonesian',
    weight: (p) => (!p.accent && !isTonal(p) && measure(p) > 1.4 ? 0.35 : 0),
    instances: (rng) => {
      const kind = rng.weighted([4, 3, 1.4]);
      const to = [TO_INITIAL, { rules: ['V > [+stress] / _C0VC0#, #C0_C0#'], gloss: TO_PENULT.gloss }, TO_FINAL][Math.max(0, kind)]!;
      return [{ rules: to.rules, gloss: to.gloss.replace('The accent moves to the', 'An accent arises on the') }];
    },
  }),
];

export const ACCENT_LAWS: readonly Schema[] = [...TONE, ...ACCENT];
