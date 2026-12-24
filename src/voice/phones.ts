/**
 * What each segment of the table sounds like: a recipe for the synthesiser, worked out from its features, so that no
 * sound needs a recording and a new row of the table needs no new code.
 *
 * All numbers are for a man's vocal tract, 17 cm long, speaking carefully; the voice and the prosody scale them. They
 * are compiled from the usual handbooks: vowels after Peterson & Barney 1952 and Catford 1988, places of articulation as
 * locus equations after Sussman et al. 1991, voice onset times after Lisker & Abramson 1964 and Cho & Ladefoged 1999,
 * nasal zeros after Fujimura 1962, fricative and burst spectra after Stevens 1998, durations after Klatt 1979.
 */
import { SEGMENTS, type Consonant, type Place, type Vowel } from '../tongue/phon/segments.ts';
import { clamp, lerp, ramp } from '../kernel/index.ts';

/** F1 to F4 in Hz. */
export type Formants = readonly [number, number, number, number];

/** A hiss: white noise between `floor` and `top`, through up to three resonances side by side. */
export interface Hiss {
  /** Loudness in dB against a stressed vowel. */
  level: number;
  /** Below the one and above the other frequency there is next to nothing. */
  floor: number;
  top?: number;
  peaks: readonly (readonly [freq: number, width: number, level: number])[];
}

export interface VowelPhone {
  kind: 'V';
  seg: Vowel;
  f: Formants;
  /** Bandwidths of F1 to F4. */
  b: Formants;
  /** Seconds. */
  hold: number;
}

/**
 * What the vocal folds do while the mouth is constricted, and right after:
 * `open` plain voiceless, `spread` aspirated, `voiced`, `slack` breathy voiced, `shut` ejective (or the glottal stop
 * itself), `sinking` implosive.
 */
export type Glottis = 'open' | 'spread' | 'voiced' | 'slack' | 'shut' | 'sinking';

export interface ConsonantPhone {
  kind: 'C';
  seg: Consonant;
  /** The formants where the consonant meets a vowel with formants `v`: as it is `left`, or as it is entered. */
  edge(v: Formants, left: boolean): Formants;
  /** Seconds the formants need to move into the consonant, and out of it. */
  into: number;
  out: number;
  /** Seconds the mouth is constricted; for stops and affricates, closed. */
  hold: number;
  /** Seconds of friction after the closure of an affricate. */
  friction: number;
  /** The mouth is shut: stops, affricates and nasals. */
  closed: boolean;
  glottis: Glottis;
  /** Seconds from the release to the voice of the next sound; for `slack`, to the end of the murmur. */
  lag: number;
  /** Voicing during the constriction in dB against a vowel (-Infinity: none), and the damping of its upper spectrum. */
  voice: number;
  dark: number;
  /** Breath through the open glottis during the constriction, in dB, coloured by the whole vocal tract. */
  air: number;
  /** Part of the constriction that is voiceless in a voiceless nasal, liquid or trill. */
  hush: number;
  /** Noise made at the constriction, given the formants there. */
  hiss?: (at: Formants) => Hiss;
  burst?: (at: Formants) => Hiss;
  /** Seconds the burst lasts. */
  pop: number;
  /** Lowered velum, 0..1. */
  velum: number;
  /** Frequency of the zero that the closed mouth behind a nasal, or the pocket beside a lateral, cuts into the spectrum. */
  zero: number;
  /** Beats per second of a trilling tongue tip or uvula, and what a beat leaves of the sound; 0 if nothing beats. */
  beat: number;
  damp: number;
  /** Pitch of the beginning of the next vowel, in semitones against what it would have been. */
  pitch: number;
  /** Darkens (backs) or brightens (fronts) the vowels next to it. */
  colour: 'dark' | 'bright' | 'none';
}

export type Phone = VowelPhone | ConsonantPhone;

// ---------------------------------------------------------------------------------------------------------------
// Vowels
// ---------------------------------------------------------------------------------------------------------------

type Row = readonly [height: number, f1: number, f2: number, f3: number, f4: number];

/** Formants by backness (front, central, back) and rounding, from close to open. Heights in between are interpolated. */
const SPACE: readonly (readonly [spread: readonly Row[], round: readonly Row[]])[] = [
  [
    [
      [6, 285, 2260, 2950, 3600],
      [5, 375, 1930, 2560, 3500],
      [4, 400, 2130, 2680, 3500],
      [2, 560, 1820, 2540, 3480],
      [1, 680, 1690, 2450, 3450],
      [0, 790, 1550, 2480, 3450],
    ],
    [
      [6, 275, 1880, 2170, 3250],
      [5, 365, 1680, 2180, 3250],
      [4, 395, 1580, 2220, 3250],
      [2, 550, 1540, 2280, 3300],
      [0, 710, 1430, 2380, 3350],
    ],
  ],
  [
    [
      [6, 305, 1690, 2420, 3450],
      [4, 415, 1590, 2480, 3450],
      [3, 495, 1480, 2530, 3450],
      [2, 590, 1400, 2550, 3450],
      [1, 670, 1370, 2520, 3450],
      [0, 770, 1310, 2540, 3500],
    ],
    [
      [6, 305, 1420, 2230, 3250],
      [4, 415, 1320, 2250, 3250],
      [0, 700, 1180, 2400, 3300],
    ],
  ],
  [
    [
      [6, 315, 1270, 2360, 3350],
      [4, 445, 1190, 2440, 3350],
      [2, 630, 1190, 2540, 3400],
      [0, 740, 1050, 2580, 3450],
    ],
    [
      [6, 305, 760, 2250, 3250],
      [5, 390, 970, 2270, 3250],
      [4, 430, 800, 2380, 3300],
      [2, 590, 880, 2480, 3350],
      [0, 690, 930, 2520, 3400],
    ],
  ],
];

/** The resting tract: what the formants drift towards when nothing pulls at them. */
export const NEUTRAL: Formants = [495, 1480, 2530, 3450];

function vowelFormants(height: number, back: number, round: boolean): Formants {
  const column = SPACE[clamp(Math.round(back), 0, 2)]![round ? 1 : 0];
  let above = column[0]!;
  for (const row of column) {
    if (row[0] <= height) {
      const t = above[0] === row[0] ? 0 : (above[0] - height) / (above[0] - row[0]);
      return [lerp(above[1], row[1], t), lerp(above[2], row[2], t), lerp(above[3], row[3], t), lerp(above[4], row[4], t)];
    }
    above = row;
  }
  return [above[1], above[2], above[3], above[4]];
}

function vowelPhone(seg: Vowel): VowelPhone {
  const f = vowelFormants(seg.height, seg.back, seg.round);
  return {
    kind: 'V',
    seg,
    f,
    // Losses grow with the opening of the mouth (F1) and with friction and radiation at higher frequencies.
    b: [48 + 0.055 * f[0], 62 + 0.02 * f[1], 60 + 0.035 * f[2], 200],
    // Open vowels take longer because the jaw has further to go.
    hold: (seg.long ? 0.22 : 0.108) * (1.09 - 0.026 * seg.height),
  };
}

// ---------------------------------------------------------------------------------------------------------------
// Places of articulation
// ---------------------------------------------------------------------------------------------------------------

/**
 * Where a formant heads as the constriction forms, and how far the neighbouring vowel holds it back (0..1). These are the
 * values at the moment of closure and release; at the first pulse of the vowel, where locus equations are measured, part
 * of the way has already been covered.
 */
type Aim = readonly [locus: number, pull: number];

interface Mouth {
  f1: Aim;
  f2: Aim;
  f3: Aim;
  f4: Aim;
  into: number;
  out: number;
}

const MOUTH: Record<Place, Mouth> = {
  bilabial: { f1: [240, 0.12], f2: [700, 0.57], f3: [2080, 0.42], f4: [3250, 0.6], into: 0.05, out: 0.045 },
  labiodental: { f1: [270, 0.15], f2: [1050, 0.72], f3: [2280, 0.5], f4: [3350, 0.6], into: 0.055, out: 0.05 },
  dental: { f1: [270, 0.15], f2: [1430, 0.5], f3: [2620, 0.35], f4: [3600, 0.5], into: 0.055, out: 0.05 },
  alveolar: { f1: [250, 0.12], f2: [1800, 0.43], f3: [2700, 0.3], f4: [3600, 0.4], into: 0.06, out: 0.06 },
  postalveolar: { f1: [260, 0.1], f2: [1920, 0.35], f3: [2520, 0.25], f4: [3500, 0.4], into: 0.06, out: 0.055 },
  retroflex: { f1: [290, 0.15], f2: [1620, 0.4], f3: [1820, 0.12], f4: [2850, 0.2], into: 0.085, out: 0.055 },
  palatal: { f1: [240, 0.08], f2: [2260, 0.1], f3: [3050, 0.2], f4: [3700, 0.3], into: 0.085, out: 0.08 },
  velar: { f1: [250, 0.12], f2: [0, 1], f3: [0, 1], f4: [3300, 0.4], into: 0.075, out: 0.075 },
  labiovelar: { f1: [280, 0.1], f2: [660, 0.22], f3: [2200, 0.3], f4: [3250, 0.4], into: 0.085, out: 0.08 },
  uvular: { f1: [540, 0.45], f2: [1180, 0.6], f3: [2700, 0.25], f4: [3500, 0.4], into: 0.08, out: 0.075 },
  pharyngeal: { f1: [800, 0.2], f2: [1230, 0.3], f3: [2420, 0.3], f4: [3450, 0.5], into: 0.09, out: 0.085 },
  glottal: { f1: [0, 1], f2: [0, 1], f3: [0, 1], f4: [0, 1], into: 0.04, out: 0.04 },
};

/**
 * The tongue meets the velum wherever the vowel has already taken it, so velars have no fixed locus. F2 and F3 are read
 * off the F2 of the vowel; around a central vowel they nearly touch ("velar pinch").
 */
const VELAR: readonly (readonly [vowel: number, f2: number, f3: number])[] = [
  [600, 780, 2150],
  [760, 960, 2140],
  [1000, 1290, 2110],
  [1300, 1660, 2120],
  [1600, 1950, 2350],
  [1950, 2190, 2620],
  [2300, 2390, 2870],
];

function velar(f2: number, column: 1 | 2): number {
  let below = VELAR[0]!;
  for (const row of VELAR) {
    if (f2 <= row[0]) {
      return row === below ? row[column] : lerp(below[column], row[column], (f2 - below[0]) / (row[0] - below[0]));
    }
    below = row;
  }
  return below[column];
}

const aim = ([locus, pull]: Aim, v: number): number => locus + pull * (v - locus);

/** Secondary articulations and the sounds that shape the whole tract have loci of their own. */
const LABIALIZED: Partial<Mouth> = { f1: [270, 0.1], f2: [740, 0.24], f3: [2130, 0.35], out: 0.085 };
const PALATALIZED: Partial<Mouth> = { f1: [245, 0.08], f2: [2200, 0.12], f3: [2920, 0.25], into: 0.075, out: 0.085 };
const PHARYNGEALIZED: Partial<Mouth> = { f1: [400, 0.3], f2: [980, 0.27], f3: [2560, 0.35], into: 0.085, out: 0.085 };

function mouthOf(c: Consonant): Mouth {
  let m: Mouth = { ...MOUTH[c.place] };
  if (c.manner === 'nasal') {
    // The mouth is shut but the nose is open: F1 stays where the velum's own resonance can cancel it.
    m.f1 = [450, 0.15];
  } else if (c.manner === 'trill') {
    m = c.place === 'uvular'
      ? { f1: [490, 0.3], f2: [1090, 0.35], f3: [2600, 0.3], f4: [3450, 0.4], into: 0.07, out: 0.06 }
      : { f1: [440, 0.2], f2: [1390, 0.3], f3: [2320, 0.3], f4: [3300, 0.4], into: 0.06, out: 0.045 };
  } else if (c.manner === 'tap') {
    m.f1 = [360, 0.3];
    m.into = c.place === 'retroflex' ? 0.075 : 0.035;
    m.out = 0.03;
    if (c.place !== 'retroflex') {
      m.f2 = [1640, 0.45];
      m.f3 = [2480, 0.35];
    }
  } else if (c.manner === 'approximant') {
    if (c.lateral) {
      if (c.place === 'palatal') m = { f1: [275, 0.05], f2: [2080, 0.12], f3: [2850, 0.2], f4: [3500, 0.3], into: 0.08, out: 0.075 };
      else if (c.place === 'retroflex') m = { f1: [350, 0.1], f2: [1340, 0.25], f3: [1920, 0.12], f4: [2900, 0.2], into: 0.085, out: 0.05 };
      else m = { f1: [330, 0.1], f2: [1240, 0.25], f3: [2720, 0.2], f4: [3500, 0.4], into: 0.055, out: 0.05 };
    } else if (c.place === 'alveolar') {
      m = { f1: [330, 0.1], f2: [1170, 0.25], f3: [1600, 0.1], f4: [3050, 0.25], into: 0.085, out: 0.085 };
    } else if (c.place === 'palatal') {
      m = { f1: [255, 0.05], f2: [2240, 0.06], f3: [3000, 0.12], f4: [3650, 0.3], into: 0.095, out: 0.09 };
    } else if (c.place === 'labiodental') {
      m = { f1: [320, 0.15], f2: [1080, 0.6], f3: [2230, 0.4], f4: [3300, 0.5], into: 0.06, out: 0.055 };
    } else if (c.place === 'velar') {
      m = { f1: [320, 0.12], f2: [1330, 0.45], f3: [2280, 0.3], f4: [3300, 0.4], into: 0.075, out: 0.075 };
    }
  }
  const lateral = c.lateral && c.manner === 'approximant';
  if (c.secondary === 'labialized') {
    // Rounding a palatal lowers its high formants without making a [w] of it.
    if (c.place === 'palatal') m = { ...m, f2: [1830, 0.12], f3: [2130, 0.2] };
    else m = { ...m, ...LABIALIZED };
  } else if (c.secondary === 'palatalized' && c.place !== 'palatal') {
    m = { ...m, ...PALATALIZED, f1: c.manner === 'nasal' ? m.f1 : c.manner === 'trill' ? [380, 0.1] : [245, 0.08] };
    if (lateral) m = { ...m, f1: [290, 0.08], f2: [1980, 0.15], f3: [2760, 0.2] };
  } else if (c.secondary === 'pharyngealized') {
    m = { ...m, ...PHARYNGEALIZED };
    if (lateral) m = { ...m, f1: [410, 0.12], f2: [830, 0.15], f3: [2720, 0.2] };
  }
  return m;
}

function edgeOf(c: Consonant): ConsonantPhone['edge'] {
  const m = mouthOf(c);
  const pinched = c.place === 'velar' && c.secondary === 'none' && c.manner !== 'approximant';
  return (v, left) => {
    let f2 = pinched ? velar(v[1], 1) : aim(m.f2, v[1]);
    let f3 = pinched ? velar(v[1], 2) : aim(m.f3, v[2]);
    if (c.manner === 'stop') {
      // The velar closure of [k͡p] comes first and the labial one opens last, so the two sides differ.
      if (c.place === 'labiovelar') {
        f2 = left ? 740 + 0.72 * (v[1] - 740) : velar(v[1], 1) * 0.92;
        f3 = left ? 2180 + 0.5 * (v[2] - 2180) : velar(v[1], 2);
      }
    }
    // The curled tongue uncurls during the closure: a retroflex is clearest before it, not after.
    if (left && c.place === 'retroflex' && c.manner !== 'approximant') f3 = lerp(f3, v[2], 0.22);
    return [aim(m.f1, v[0]), f2, f3, aim(m.f4, v[3])];
  };
}

// ---------------------------------------------------------------------------------------------------------------
// Noise
// ---------------------------------------------------------------------------------------------------------------

/** Spectrum of steady friction, by place. The front cavity rings: the further back the constriction, the lower. */
function friction(c: Consonant): (at: Formants) => Hiss {
  if (c.lateral) {
    return () => ({ level: -14, floor: 1500, peaks: [[2650, 700, 0], [3900, 1500, 1], [6200, 3000, -5]] });
  }
  switch (c.place) {
    case 'bilabial':
      return () => ({ level: -23, floor: 350, peaks: [[1000, 1500, 0], [3300, 4000, -7], [7500, 5000, -10]] });
    case 'labiodental':
      return () => ({ level: -22, floor: 700, peaks: [[1500, 2200, -4], [4800, 5000, -2], [8300, 3500, 0]] });
    case 'dental':
      return () => ({ level: -24, floor: 1000, peaks: [[1450, 900, -7], [5600, 3600, -1], [7900, 3000, 0]] });
    case 'alveolar': {
      const dark = c.secondary === 'pharyngealized';
      const k = dark ? 0.92 : 1;
      return () => ({ level: -12, floor: 3700 * k, peaks: [[5000 * k, 1000, -4], [6700 * k, 1600, 0], [8800 * k, 2400, -4]] });
    }
    case 'postalveolar':
      return () => ({ level: -11, floor: 1950, peaks: [[2650, 420, 0], [3900, 1100, -4], [5700, 2400, -10]] });
    case 'retroflex':
      return () => ({ level: -11, floor: 1300, peaks: [[2050, 380, 0], [3150, 900, -7], [5000, 2000, -16]] });
    case 'palatal':
      // [ɕ] and the affricates made there hiss against the teeth; [ç] does not.
      if (c.secondary === 'palatalized' || c.manner === 'affricate') {
        return () => ({ level: -12, floor: 2500, peaks: [[3450, 600, 0], [5000, 1500, -2], [7200, 2600, -8]] });
      }
      return () => ({ level: -17, floor: 1900, peaks: [[3050, 420, 0], [4100, 900, -9], [6300, 2500, -18]] });
    case 'velar':
      return (at) => {
        const ring = c.secondary === 'labialized' ? 960 : lerp(1450, at[1], 0.55);
        return { level: -16, floor: 450, top: 5000, peaks: [[ring, 320, 0], [2.3 * ring, 700, -13], [4100, 1400, c.secondary === 'labialized' ? -24 : -17]] };
      };
    case 'uvular':
      return (at) => ({ level: -14, floor: 350, top: 4200, peaks: [[lerp(1050, at[1], 0.35), 380, 0], [2450, 700, -13], [3500, 1200, -17]] });
    case 'pharyngeal':
      return (at) => ({ level: -16, floor: 450, top: 4500, peaks: [[at[0] + 60, 330, -3], [at[1] + 330, 480, 0], [2750, 800, -9]] });
    case 'labiovelar':
      return (at) => ({ level: -20, floor: 250, top: 3000, peaks: [[at[1] + 60, 420, 0], [2150, 800, -15]] });
    case 'glottal':
      return () => ({ level: -60, floor: 500, peaks: [[1500, 3000, 0]] });
  }
}

/** Spectrum of the burst as a closure is blown open. */
function burst(c: Consonant): (at: Formants) => Hiss {
  switch (c.place) {
    case 'bilabial':
    case 'labiodental':
      return () => ({ level: -29, floor: 150, top: 2800, peaks: [[700, 900, 0], [1900, 2200, -8]] });
    case 'dental':
    case 'alveolar': {
      const k = c.secondary === 'pharyngealized' ? 0.85 : 1;
      return () => ({ level: -18, floor: 2300 * k, peaks: [[3900 * k, 900, 0], [6000 * k, 2300, -3]] });
    }
    case 'postalveolar':
      return () => ({ level: -18, floor: 1900, peaks: [[2900, 700, 0], [4300, 1400, -3]] });
    case 'retroflex':
      return () => ({ level: -18, floor: 1200, peaks: [[2350, 520, 0], [3700, 1200, -8]] });
    case 'palatal':
      return () => ({ level: -19, floor: 1900, peaks: [[3150, 520, 0], [4500, 1300, -7]] });
    case 'velar':
      return (at) => {
        // Before a front vowel the short cavity in front of the closure rings with F3 rather than F2; before a back one it
        // is long and closed by the lips, and nothing above it gets out.
        const front = ramp(at[1], 1900, 2350);
        const back = ramp(at[1], 1700, 1000);
        const ring = c.secondary === 'labialized' ? 960 : lerp(at[1] * 1.03, at[2] * 1.03, front);
        const round = c.secondary === 'labialized' ? 1 : back;
        return {
          level: -17,
          floor: 0.45 * ring,
          top: lerp(Math.max(4500, 1.7 * ring), 2100, round),
          peaks: [[ring, 260, 0], [Math.max(3700, 1.5 * ring), 1300, lerp(-13, -26, round)]],
        };
      };
    case 'uvular':
      return (at) => ({
        level: -10,
        floor: 500,
        top: c.secondary === 'labialized' ? 2000 : 3300,
        peaks: [[c.secondary === 'labialized' ? 800 : lerp(1560, at[1], 0.35), 300, 0], [3000, 800, -14]],
      });
    case 'labiovelar':
      return () => ({ level: -23, floor: 150, top: 2500, peaks: [[560, 450, 0], [1250, 600, -7]] });
    case 'pharyngeal':
    case 'glottal':
      return () => ({ level: -40, floor: 300, peaks: [[1200, 1500, 0]] });
  }
}

const louder = (make: (at: Formants) => Hiss, by: number): ((at: Formants) => Hiss) => (at) => {
  const h = make(at);
  return { ...h, level: h.level + by };
};

// ---------------------------------------------------------------------------------------------------------------
// Consonants
// ---------------------------------------------------------------------------------------------------------------

const CLOSURE: Record<Place, number> = {
  bilabial: 0.09, labiodental: 0.085, dental: 0.08, alveolar: 0.078, postalveolar: 0.078, retroflex: 0.074,
  palatal: 0.078, velar: 0.076, labiovelar: 0.098, uvular: 0.08, pharyngeal: 0.08, glottal: 0.062,
};

/** Voice onset time: the further back and the longer the contact, the later the voice. */
const LAG: Record<Place, readonly [plain: number, aspirated: number, ejective: number]> = {
  bilabial: [0.006, 0.062, 0.05],
  labiodental: [0.012, 0.05, 0.045],
  dental: [0.014, 0.064, 0.052],
  alveolar: [0.016, 0.068, 0.054],
  postalveolar: [0.016, 0.055, 0.05],
  retroflex: [0.012, 0.064, 0.05],
  palatal: [0.036, 0.075, 0.056],
  velar: [0.028, 0.084, 0.064],
  labiovelar: [0.006, 0.06, 0.05],
  uvular: [0.038, 0.086, 0.07],
  pharyngeal: [0.02, 0.06, 0.05],
  glottal: [0, 0, 0],
};

const POP: Record<Place, number> = {
  bilabial: 0.005, labiodental: 0.006, dental: 0.008, alveolar: 0.009, postalveolar: 0.01, retroflex: 0.008,
  palatal: 0.02, velar: 0.018, labiovelar: 0.007, uvular: 0.027, pharyngeal: 0.01, glottal: 0,
};

const GLOTTIS: Record<Consonant['phonation'], Glottis> = {
  voiceless: 'open', aspirated: 'spread', voiced: 'voiced', breathy: 'slack', ejective: 'shut', implosive: 'sinking',
};

/** Pitch of the next vowel after a stop or fricative; one of the seeds from which languages grow tones. */
const NUDGE: Record<Glottis, number> = { open: 0.5, spread: 0.9, voiced: -1.3, slack: -2.6, shut: 0.9, sinking: 0.7 };

function consonantPhone(seg: Consonant): ConsonantPhone {
  const mouth = mouthOf(seg);
  const obstruent = seg.manner === 'stop' || seg.manner === 'affricate' || seg.manner === 'fricative';
  const voiced = seg.phonation === 'voiced' || seg.phonation === 'breathy' || seg.phonation === 'implosive';
  const glottis = GLOTTIS[seg.phonation];
  const phone: ConsonantPhone = {
    kind: 'C',
    seg,
    edge: edgeOf(seg),
    into: mouth.into,
    out: mouth.out,
    hold: 0.075,
    friction: 0,
    closed: seg.manner === 'stop' || seg.manner === 'affricate' || seg.manner === 'nasal',
    glottis,
    lag: 0,
    voice: -Infinity,
    dark: 0,
    air: -Infinity,
    hush: 0,
    pop: 0,
    velum: 0,
    zero: 0,
    beat: 0,
    damp: 1,
    pitch: obstruent ? NUDGE[glottis] : 0,
    colour: seg.secondary === 'pharyngealized' || seg.place === 'uvular' || seg.place === 'pharyngeal' ? 'dark'
      : seg.secondary === 'palatalized' || seg.place === 'palatal' ? 'bright' : 'none',
  };

  if (seg.manner === 'stop' || seg.manner === 'affricate') {
    const [plain, aspirated, ejective] = LAG[seg.place];
    const width = { open: 1, spread: 0.92, voiced: 0.8, slack: 0.8, shut: 1.15, sinking: 0.98 }[glottis];
    phone.hold = CLOSURE[seg.place] * width;
    phone.lag = { open: plain, spread: aspirated, voiced: 0.002, slack: 0.09, shut: ejective, sinking: 0 }[glottis];
    if (voiced) {
      phone.voice = glottis === 'sinking' ? -3 : -7;
      phone.dark = glottis === 'sinking' ? 24 : 30;
    }
    if (seg.place === 'glottal') {
      phone.glottis = 'shut';
      phone.pitch = -0.8;
      return phone;
    }
    // Pressure from the closed larynx blows an ejective open harder; an implosive draws air in and hardly bursts at all.
    phone.burst = louder(burst(seg), { open: 0, spread: 1, voiced: -6, slack: -4, shut: 5, sinking: -13 }[glottis]);
    phone.pop = POP[seg.place];
    if (seg.secondary === 'labialized') phone.lag += glottis === 'open' ? 0.008 : 0;
    if (seg.secondary === 'palatalized') {
      phone.lag += glottis === 'open' ? 0.016 : 0;
      phone.pop += 0.01;
      // The raised tongue makes the release of a palatalised stop hiss.
      if (seg.place === 'velar') phone.burst = louder(burst({ ...seg, place: 'palatal' }), 1);
    }
    if (seg.manner === 'affricate') {
      phone.hold *= 0.66;
      phone.friction = { open: 0.075, spread: 0.07, voiced: 0.05, slack: 0.05, shut: 0.048, sinking: 0.05 }[glottis];
      phone.lag = { open: 0.012, spread: 0.05, voiced: 0.002, slack: 0.07, shut: 0.05, sinking: 0 }[glottis];
      phone.hiss = louder(friction(seg), voiced ? -5 : glottis === 'shut' ? 3 : 1);
    }
  } else if (seg.manner === 'fricative') {
    const sibilant = !seg.lateral && (seg.place === 'alveolar' || seg.place === 'postalveolar' || seg.place === 'retroflex' || (seg.place === 'palatal' && seg.secondary === 'palatalized'));
    if (seg.place === 'glottal') {
      phone.hold = voiced ? 0.068 : 0.078;
      phone.air = voiced ? -22 : -19;
      phone.voice = voiced ? -3 : -Infinity;
      phone.dark = voiced ? 5 : 0;
      phone.glottis = voiced ? 'slack' : 'spread';
      phone.pitch = voiced ? -1.6 : 0;
      return phone;
    }
    phone.hold = voiced ? 0.078 : sibilant ? 0.118 : 0.108;
    phone.lag = 0.008;
    phone.hiss = louder(friction(seg), voiced ? -5 : 0);
    if (seg.place === 'uvular') {
      // The uvula shakes in the draught: the scrape that tells [χ] from [x].
      phone.beat = 26;
      phone.damp = voiced ? 0.6 : 0.45;
    }
    if (voiced) {
      const back = seg.place === 'uvular' || seg.place === 'pharyngeal';
      phone.lag = 0;
      phone.voice = seg.place === 'pharyngeal' ? -2 : back ? -4 : -5;
      phone.dark = seg.place === 'pharyngeal' ? 0 : back ? 7 : sibilant ? 16 : 10;
      // The voiced pharyngeal is a tight, creaking vowel rather than a hiss.
      if (seg.place === 'pharyngeal') phone.hiss = louder(friction(seg), -14);
    } else {
      phone.air = seg.place === 'labiovelar' ? -20 : seg.place === 'pharyngeal' || seg.place === 'uvular' ? -27 : -36;
    }
  } else {
    phone.voice = -3.5;
    phone.dark = 2;
    if (seg.manner === 'nasal') {
      phone.hold = 0.08;
      phone.voice = -2.5;
      phone.dark = 7;
      phone.velum = 1;
      // The side branch is the mouth behind the closure: the shorter it is, the higher the zero.
      phone.zero = seg.place === 'bilabial' ? 950 : seg.place === 'alveolar' ? 1650 : seg.place === 'retroflex' ? 1450 : seg.place === 'palatal' ? 2350 : 3300;
    } else if (seg.manner === 'trill') {
      phone.hold = 0.092;
      phone.voice = -1.5;
      phone.dark = 0;
      phone.beat = seg.place === 'uvular' ? 27 : 28;
      phone.damp = seg.place === 'uvular' ? 0.25 : 0.12;
      if (seg.place === 'uvular') phone.hiss = louder(friction(seg), -8);
    } else if (seg.manner === 'tap') {
      phone.hold = 0.028;
      phone.voice = -11;
      phone.dark = 14;
    } else if (seg.lateral) {
      phone.hold = 0.076;
      phone.zero = seg.place === 'retroflex' ? 2500 : seg.place === 'palatal' ? 2500 : 2050;
    } else {
      phone.hold = seg.place === 'labiodental' || seg.place === 'velar' ? 0.07 : 0.08;
      phone.voice = seg.place === 'alveolar' ? -2.5 : -4;
      phone.dark = seg.place === 'labiodental' ? 6 : 3;
    }
    if (!voiced) {
      phone.hold *= 1.5;
      phone.hush = 0.66;
      phone.air = seg.manner === 'nasal' ? -19 : -18;
      phone.glottis = 'spread';
      const soft: Hiss =
        seg.manner === 'nasal' ? { level: -25, floor: 500, peaks: [[1300, 1500, 0], [2600, 2000, -4]] }
          : seg.manner === 'trill' ? { level: -15, floor: 1200, peaks: [[2300, 700, 0], [3700, 1500, -2]] }
            : { level: -22, floor: 1200, peaks: [[2500, 900, 0], [3900, 1700, -2]] };
      phone.hiss = () => soft;
    }
  }
  return phone;
}

const PHONES: (Phone | undefined)[] = [];

/** The recipe for a segment id or code. */
export function phoneOf(code: number): Phone {
  const id = code & 0xff;
  const known = PHONES[id];
  if (known) return known;
  const seg = SEGMENTS[id];
  if (!seg) throw new Error(`No such segment: ${id}`);
  return (PHONES[id] = seg.kind === 'V' ? vowelPhone(seg) : consonantPhone(seg));
}
