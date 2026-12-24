/** Substances as data: how they wear, how they look when made, stained, opened and weathered. */
import type { Fabric } from './types.ts';

export type Rgb = readonly [number, number, number];

export interface Palette {
  /** Two shades the face drifts between; what stains it; what lies under the skin and in the heart; mineral crust. sRGB. */
  a: Rgb;
  b: Rgb;
  stain: Rgb;
  inside: Rgb;
  core: Rgb;
  crust: Rgb;
  /** Two pigments the substance lays on for itself: rings in wood, verdigris on bronze, lichen on stone. */
  first?: Rgb;
  second?: Rgb;
}

export interface Matter {
  /** Skin lost and softening radius at full wear, in units of the usual depth of signs on such an object. */
  loss: number;
  melt: number;
  /** Texture by octave: feature size across and along in mm, standard deviation in mm as made and when worn out. */
  grain: [number, number, number, number][];
  /** Finest speckle: cell in mm, relief in mm as made and worn, spread of its colour. */
  sand: [number, number, number, number];
  /** Strength of large colour drift, of fine colour variation, and of water stains. */
  drift: number;
  fine: number;
  water: number;
  /** Roughness as made and worn, 0..1. */
  gloss: [number, number];
  palettes: Palette[];
}

export const MATTER: Record<Fabric, Matter> = {
  clay: {
    loss: 0.92,
    melt: 0.95,
    grain: [
      [15, 0.75, 0.006, 0],
      [7, 7, 0.018, 0.06],
      [2.6, 2.6, 0.007, 0.035],
      [1.1, 1.1, 0.005, 0.02],
      [0.48, 0.48, 0.004, 0.012],
      [0.21, 0.21, 0.0036, 0.008],
    ],
    sand: [0.11, 0.0032, 0.0082, 0.75],
    drift: 1,
    fine: 0.05,
    water: 1,
    gloss: [0.74, 0.84],
    palettes: [
      { a: [186, 161, 132], b: [168, 141, 113], stain: [124, 103, 84], inside: [192, 166, 138], core: [148, 128, 108], crust: [208, 200, 184] },
      { a: [168, 139, 112], b: [150, 120, 95], stain: [106, 86, 71], inside: [180, 148, 120], core: [122, 102, 86], crust: [200, 190, 174] },
      { a: [182, 143, 116], b: [164, 124, 99], stain: [118, 91, 76], inside: [194, 151, 122], core: [140, 112, 96], crust: [210, 198, 182] },
      { a: [158, 146, 130], b: [138, 126, 111], stain: [94, 85, 76], inside: [168, 154, 136], core: [110, 102, 94], crust: [198, 192, 180] },
      { a: [174, 159, 130], b: [156, 141, 112], stain: [112, 100, 80], inside: [180, 164, 134], core: [140, 126, 102], crust: [206, 200, 180] },
    ],
  },
  pottery: {
    loss: 0.7,
    melt: 0.7,
    grain: [
      [70, 5.2, 0.1, 0.1],
      [46, 1.7, 0.035, 0.03],
      [30, 0.5, 0.011, 0.004],
      [5, 5, 0.02, 0.05],
      [1.2, 1.2, 0.006, 0.018],
      [0.4, 0.4, 0.004, 0.01],
    ],
    sand: [0.13, 0.003, 0.008, 0.8],
    drift: 1,
    fine: 0.05,
    water: 0.8,
    gloss: [0.62, 0.84],
    palettes: [
      { a: [204, 158, 122], b: [188, 138, 102], stain: [132, 98, 76], inside: [206, 150, 112], core: [116, 106, 100], crust: [214, 204, 188], first: [232, 222, 204], second: [92, 72, 60] },
      { a: [210, 184, 152], b: [196, 166, 132], stain: [140, 114, 90], inside: [204, 162, 126], core: [126, 116, 106], crust: [216, 208, 194], first: [236, 228, 212], second: [104, 84, 70] },
      { a: [176, 106, 78], b: [156, 88, 64], stain: [104, 66, 52], inside: [198, 136, 102], core: [108, 98, 92], crust: [208, 198, 182], first: [226, 212, 192], second: [84, 62, 52] },
      { a: [150, 140, 128], b: [130, 120, 110], stain: [88, 80, 74], inside: [160, 148, 134], core: [92, 86, 82], crust: [200, 196, 186], first: [214, 208, 196], second: [70, 64, 60] },
    ],
  },
  limestone: {
    loss: 0.75,
    melt: 0.85,
    grain: [
      [70, 70, 0.32, 0.8],
      [22, 22, 0.1, 0.5],
      [7, 7, 0.05, 0.26],
      [2.6, 2.6, 0.03, 0.13],
      [1.1, 1.1, 0.018, 0.06],
    ],
    sand: [0.5, 0.012, 0.03, 0.7],
    drift: 1,
    fine: 0.045,
    water: 1.1,
    gloss: [0.72, 0.9],
    palettes: [
      { a: [212, 202, 180], b: [196, 184, 160], stain: [146, 132, 110], inside: [222, 212, 192], core: [214, 204, 184], crust: [224, 218, 204], first: [92, 88, 80], second: [186, 140, 82] },
      { a: [190, 184, 170], b: [172, 165, 150], stain: [122, 116, 104], inside: [206, 200, 186], core: [198, 192, 178], crust: [214, 210, 200], first: [76, 74, 70], second: [170, 128, 80] },
      { a: [208, 188, 154], b: [190, 168, 132], stain: [138, 116, 86], inside: [218, 200, 168], core: [208, 190, 158], crust: [222, 212, 194], first: [88, 80, 68], second: [180, 126, 66] },
    ],
  },
  sandstone: {
    loss: 0.95,
    melt: 0.9,
    grain: [
      [80, 80, 0.35, 0.9],
      [160, 9, 0.05, 0.5],
      [12, 12, 0.08, 0.4],
      [3.5, 3.5, 0.05, 0.2],
      [1.3, 1.3, 0.035, 0.1],
    ],
    sand: [0.55, 0.03, 0.055, 0.9],
    drift: 1.1,
    fine: 0.06,
    water: 1,
    gloss: [0.85, 0.95],
    palettes: [
      { a: [196, 160, 120], b: [178, 138, 100], stain: [124, 96, 74], inside: [208, 170, 130], core: [200, 162, 122], crust: [214, 200, 178], first: [146, 92, 60], second: [84, 74, 64] },
      { a: [178, 122, 92], b: [158, 102, 76], stain: [110, 74, 58], inside: [194, 138, 106], core: [186, 130, 98], crust: [208, 190, 168], first: [122, 66, 48], second: [78, 66, 58] },
    ],
  },
  basalt: {
    loss: 0.55,
    melt: 0.6,
    grain: [
      [80, 80, 0.3, 0.6],
      [20, 20, 0.1, 0.3],
      [6, 6, 0.06, 0.16],
      [2.2, 2.2, 0.035, 0.09],
      [1.1, 1.1, 0.02, 0.05],
    ],
    sand: [0.5, 0.016, 0.034, 1],
    drift: 0.8,
    fine: 0.075,
    water: 0.6,
    gloss: [0.6, 0.8],
    palettes: [
      { a: [98, 96, 93], b: [82, 81, 79], stain: [58, 56, 54], inside: [116, 114, 110], core: [104, 102, 99], crust: [168, 160, 146], first: [150, 146, 138], second: [130, 104, 72] },
      { a: [112, 104, 96], b: [94, 87, 80], stain: [64, 59, 54], inside: [128, 120, 110], core: [116, 108, 100], crust: [172, 162, 146], first: [156, 148, 136], second: [134, 100, 66] },
    ],
  },
  diorite: {
    loss: 0.5,
    melt: 0.5,
    grain: [
      [60, 60, 0.12, 0.3],
      [14, 14, 0.03, 0.12],
      [4, 4, 0.01, 0.06],
      [1.4, 1.4, 0.005, 0.03],
    ],
    sand: [0.45, 0.0025, 0.016, 1.1],
    drift: 0.6,
    fine: 0.13,
    water: 0.3,
    gloss: [0.3, 0.6],
    palettes: [{ a: [74, 78, 72], b: [60, 63, 59], stain: [44, 45, 43], inside: [106, 108, 102], core: [92, 95, 89], crust: [160, 156, 144], first: [140, 142, 130], second: [38, 40, 40] }],
  },
  carnelian: seal([176, 74, 40], [150, 52, 28], [92, 34, 24], [196, 104, 66], [220, 150, 110], [84, 28, 22]),
  lapis: seal([46, 66, 132], [34, 50, 108], [26, 34, 72], [72, 92, 156], [196, 200, 206], [206, 172, 92]),
  chalcedony: seal([178, 184, 190], [156, 164, 176], [116, 118, 124], [200, 204, 208], [214, 214, 210], [134, 124, 116]),
  haematite: seal([84, 82, 86], [70, 68, 72], [52, 48, 48], [110, 98, 96], [128, 90, 80], [50, 46, 48]),
  steatite: seal([118, 122, 104], [98, 102, 88], [70, 70, 60], [146, 148, 130], [160, 160, 142], [66, 70, 62]),
  bronze: {
    loss: 0.5,
    melt: 0.6,
    grain: [
      [40, 40, 0.08, 0.14],
      [9, 9, 0.02, 0.07],
      [2.6, 2.6, 0.01, 0.045],
      [0.9, 0.9, 0.006, 0.026],
      [0.35, 0.35, 0.004, 0.012],
    ],
    sand: [0.14, 0.003, 0.009, 0.9],
    drift: 1.2,
    fine: 0.07,
    water: 0,
    gloss: [0.42, 0.74],
    palettes: [
      { a: [96, 82, 58], b: [76, 74, 56], stain: [48, 42, 34], inside: [128, 74, 50], core: [150, 100, 62], crust: [150, 186, 158], first: [86, 128, 102], second: [122, 62, 44] },
      { a: [84, 104, 84], b: [70, 86, 70], stain: [42, 46, 38], inside: [124, 78, 54], core: [150, 100, 62], crust: [154, 192, 168], first: [104, 152, 122], second: [112, 64, 46] },
      { a: [88, 70, 52], b: [66, 56, 44], stain: [40, 34, 30], inside: [134, 76, 50], core: [152, 100, 60], crust: [140, 176, 152], first: [80, 116, 96], second: [126, 60, 42] },
    ],
  },
  lead: {
    loss: 0.9,
    melt: 0.9,
    grain: [
      [16, 16, 0.12, 0.16],
      [5, 5, 0.03, 0.06],
      [1.7, 1.7, 0.012, 0.028],
      [0.6, 0.6, 0.006, 0.014],
    ],
    sand: [0.13, 0.003, 0.007, 0.6],
    drift: 1.3,
    fine: 0.05,
    water: 0.7,
    gloss: [0.5, 0.75],
    palettes: [
      { a: [136, 136, 134], b: [114, 115, 116], stain: [82, 81, 80], inside: [104, 106, 110], core: [128, 130, 134], crust: [190, 187, 178], first: [174, 171, 162], second: [150, 118, 88] },
      { a: [126, 122, 116], b: [104, 101, 98], stain: [76, 72, 68], inside: [100, 100, 102], core: [124, 125, 128], crust: [186, 180, 168], first: [168, 162, 150], second: [142, 106, 74] },
    ],
  },
  silver: metal([188, 184, 176], [172, 168, 160], [58, 54, 54], [196, 192, 184], [96, 84, 78], [120, 128, 116]),
  gold: metal([222, 176, 92], [212, 164, 80], [110, 74, 40], [230, 186, 104], [150, 96, 50], [150, 60, 40]),
  bone: {
    loss: 0.95,
    melt: 0.85,
    grain: [
      [34, 9, 0.12, 0.16],
      [26, 0.8, 0.012, 0.03],
      [9, 0.32, 0.006, 0.016],
      [3, 3, 0.012, 0.045],
      [0.8, 0.8, 0.005, 0.016],
    ],
    sand: [0.13, 0.002, 0.006, 0.6],
    drift: 1.3,
    fine: 0.035,
    water: 1.5,
    gloss: [0.42, 0.7],
    palettes: [
      { a: [222, 204, 168], b: [200, 176, 134], stain: [146, 112, 74], inside: [214, 190, 150], core: [190, 160, 118], crust: [226, 218, 200], first: [126, 92, 60], second: [92, 70, 50] },
      { a: [204, 178, 136], b: [180, 148, 104], stain: [118, 86, 56], inside: [200, 170, 128], core: [170, 138, 98], crust: [220, 208, 186], first: [104, 74, 48], second: [78, 58, 42] },
    ],
  },
  wood: {
    loss: 0.95,
    melt: 0.7,
    grain: [
      [90, 6, 0.06, 0.1],
      [60, 0.9, 0.016, 0.04],
      [30, 0.35, 0.01, 0.024],
      [8, 0.18, 0.006, 0.012],
    ],
    sand: [0.12, 0.002, 0.006, 0.5],
    drift: 0.9,
    fine: 0.05,
    water: 0.8,
    gloss: [0.62, 0.85],
    palettes: [
      { a: [150, 112, 76], b: [126, 90, 58], stain: [78, 56, 40], inside: [170, 130, 90], core: [156, 118, 82], crust: [190, 178, 160], first: [82, 54, 34], second: [58, 40, 28] },
      { a: [128, 96, 68], b: [104, 76, 52], stain: [62, 46, 34], inside: [150, 114, 80], core: [138, 104, 72], crust: [184, 172, 154], first: [66, 45, 30], second: [48, 34, 25] },
    ],
  },
  papyrus: {
    loss: 0.2,
    melt: 0.3,
    grain: [
      [40, 6, 0.03, 0.05],
      [70, 0.62, 0.016, 0.026],
      [40, 0.27, 0.01, 0.018],
      [0.8, 60, 0.008, 0.02],
    ],
    sand: [0.13, 0.0015, 0.004, 0.5],
    drift: 1.2,
    fine: 0.035,
    water: 2,
    gloss: [0.66, 0.84],
    palettes: [
      { a: [206, 176, 124], b: [188, 154, 100], stain: [138, 104, 64], inside: [184, 148, 96], core: [176, 140, 90], crust: [214, 200, 170], first: [150, 114, 68], second: [226, 200, 150] },
      { a: [186, 150, 98], b: [164, 126, 78], stain: [112, 80, 48], inside: [164, 126, 78], core: [156, 120, 74], crust: [206, 188, 154], first: [124, 90, 52], second: [208, 176, 124] },
    ],
  },
  skin: {
    loss: 0.2,
    melt: 0.3,
    grain: [
      [18, 18, 0.12, 0.2],
      [5, 5, 0.03, 0.07],
      [1.4, 1.4, 0.01, 0.024],
      [0.5, 0.5, 0.005, 0.01],
    ],
    sand: [0.13, 0.0015, 0.004, 0.5],
    drift: 1.5,
    fine: 0.03,
    water: 1.7,
    gloss: [0.5, 0.72],
    palettes: [
      { a: [224, 204, 166], b: [204, 178, 134], stain: [146, 108, 68], inside: [214, 192, 154], core: [200, 174, 132], crust: [230, 222, 204], first: [164, 126, 82], second: [118, 84, 54] },
      { a: [186, 146, 100], b: [160, 118, 76], stain: [98, 68, 44], inside: [178, 138, 94], core: [160, 122, 82], crust: [214, 198, 172], first: [122, 84, 52], second: [82, 56, 38] },
    ],
  },
  leaf: {
    loss: 0.3,
    melt: 0.4,
    grain: [
      [120, 1.3, 0.022, 0.03],
      [90, 0.45, 0.012, 0.018],
      [60, 0.2, 0.006, 0.01],
    ],
    sand: [0.12, 0.0015, 0.004, 0.5],
    drift: 1.1,
    fine: 0.035,
    water: 1.4,
    gloss: [0.5, 0.72],
    palettes: [
      { a: [204, 174, 122], b: [184, 150, 98], stain: [126, 94, 58], inside: [190, 158, 108], core: [170, 138, 92], crust: [214, 198, 166], first: [146, 110, 66], second: [96, 70, 44] },
      { a: [178, 144, 94], b: [156, 122, 76], stain: [102, 74, 46], inside: [166, 132, 86], core: [150, 118, 76], crust: [204, 186, 152], first: [122, 90, 54], second: [82, 60, 38] },
    ],
  },
};

function seal(a: Rgb, b: Rgb, stain: Rgb, inside: Rgb, first: Rgb, second: Rgb): Matter {
  return {
    loss: 0.75,
    melt: 0.8,
    grain: [
      [6, 6, 0.012, 0.03],
      [1.6, 1.6, 0.003, 0.02],
      [0.5, 0.5, 0.001, 0.009],
    ],
    sand: [0.07, 0.0004, 0.004, 0.5],
    drift: 1.2,
    fine: 0.04,
    water: 0,
    gloss: [0.14, 0.42],
    palettes: [{ a, b, stain, inside, core: inside, crust: [206, 200, 188], first, second }],
  };
}

function metal(a: Rgb, b: Rgb, stain: Rgb, inside: Rgb, first: Rgb, second: Rgb): Matter {
  return {
    loss: 1.05,
    melt: 0.75,
    grain: [
      [5, 5, 0.012, 0.022],
      [1.4, 1.4, 0.005, 0.014],
      [0.45, 0.45, 0.002, 0.007],
    ],
    sand: [0.06, 0.0008, 0.003, 0.5],
    drift: 0.8,
    fine: 0.04,
    water: 0,
    gloss: [0.34, 0.5],
    palettes: [{ a, b, stain, inside, core: inside, crust: [170, 176, 164], first, second }],
  };
}
