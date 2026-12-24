/**
 * Colour and gloss. Colour never knows about the signs: it follows the substance, its texture, what has been laid open,
 * dirt, crust and fire. If a sign can be seen, the light has found it.
 */
import { clamp01 } from '../../kernel/index.ts';
import { wobble } from './body.ts';
import { MATTER } from './fabric.ts';
import { addFbm, addNoise, addSpeckle, field, seedOf, spread } from './field.ts';
import type { Ground } from './ground.ts';
import { unitOf } from './weather.ts';

export interface Coat {
  albedo: Uint8Array;
  roughness: Uint8Array;
  metal: Uint8Array;
}

export function paint(g: Ground): Coat {
  const { f, rng, tex, bare, core, dirt, crust, fire, wear, spec } = g;
  const n = f.w * f.h;
  const albedo = new Uint8Array(n * 3);
  const roughness = new Uint8Array(n);
  const metal = new Uint8Array(n);
  const matter = MATTER[g.body.fabric];
  const pal = rng.fork('palette').pick(matter.palettes);
  const S = Math.min(spec.width, spec.height);
  const s1 = seedOf(rng, 'cloud');
  // Large drifts of colour from firing and burial, patches where water stood, and fine mineral speckle.
  const { drift } = matter;
  const cloud = spread(f, S / 40, (x, y) => 0.5 + drift * (0.42 * wobble(s1, x / (S * 0.6), y / (S * 0.6)) + 0.2 * wobble(s1 + 1, x / (S * 0.21), y / (S * 0.21))));
  const water = field(f);
  if (matter.water > 0) {
    addNoise(water, f, s1 + 2, S * 0.22, S * 0.22, 0.75);
    addNoise(water, f, s1 + 3, S * 0.08, S * 0.08, 0.5);
    addNoise(water, f, s1 + 4, S * 0.027, S * 0.027, 0.34);
    addNoise(water, f, s1 + 5, S * 0.01, S * 0.01, 0.22);
  }
  const fine = field(f);
  const grit = matter.sand[0];
  addFbm(fine, f, seedOf(rng, 'speckle'), grit * 15, 3, 0.75, 0.85);
  addSpeckle(fine, f, seedOf(rng, 'grains'), grit, matter.sand[3]);
  const wetness = 0.3 * matter.water;
  const level = 1.7 - 0.2 * matter.water;
  const tint = matter.fine;
  const [polish, dull] = matter.gloss;
  const metallic = g.metal.some((v) => v > 0);
  const [ar, ag, ab] = pal.a;
  const [br, bg, bb] = pal.b;
  const [sr, sg, sb] = pal.stain;
  const [or, og, ob] = pal.inside;
  const [er, eg, eb] = pal.core;
  const [cr, cg, cb] = pal.crust;
  const [fr, fg, fb] = pal.first ?? pal.stain;
  const [nr, ng, nb] = pal.second ?? pal.stain;
  const { first, second } = g;
  const depthTint = 1.3 * Math.min(1, 0.85 / unitOf(spec));
  for (let p = 0, q = 0; p < n; p++, q += 3) {
    const v = fine[p]!;
    const w = wear[p]!;
    const c = clamp01(cloud[p]! + 0.1 * v);
    let red = ar + (br - ar) * c;
    let green = ag + (bg - ag) * c;
    let blue = ab + (bb - ab) * c;
    const x = first[p]!;
    if (x > 0) {
      red += (fr - red) * x;
      green += (fg - green) * x;
      blue += (fb - blue) * x;
    }
    const y = second[p]!;
    if (y > 0) {
      red += (nr - red) * y;
      green += (ng - green) * y;
      blue += (nb - blue) * y;
    }
    const wet = water[p]! - level;
    // Water leaves its darkest line at the rim of the stain.
    const mark = wet <= 0 ? 0 : wetness * (wet < 0.35 ? wet / 0.35 : 1 - 0.27 * Math.min(1, (wet - 0.35) / 0.6));
    const t = Math.min(1, mark + dirt[p]! * 0.8);
    red += (sr - red) * t;
    green += (sg - green) * t;
    blue += (sb - blue) * t;
    const o = Math.min(1, bare[p]! * 0.55 + w * 0.1);
    red += (or - red) * o;
    green += (og - green) * o;
    blue += (ob - blue) * o;
    const deep = core[p]!;
    if (deep > 0) {
      // Fired from outside: the heart of the clay kept its own colour.
      const e = Math.min(1, 0.35 + 2.2 * deep * (1.25 - deep)) * 0.85;
      red += (er - red) * e;
      green += (eg - green) * e;
      blue += (eb - blue) * e;
    }
    const h = fire[p]!;
    if (h > 0) {
      red += (176 - red) * h * 0.7;
      green += (98 - green) * h * 0.7;
      blue += (68 - blue) * h * 0.7;
    } else if (h < 0) {
      const k = -h * 0.92;
      red += (44 - red) * k;
      green += (41 - green) * k;
      blue += (40 - blue) * k;
    }
    const m = crust[p]!;
    red += (cr - red) * m;
    green += (cg - green) * m;
    blue += (cb - blue) * m;
    // Dust lies in the texture's hollows, grit catches the light.
    const film = g.ink[p]!;
    if (film > 0) {
      // Carbon ink: black where it lies thick, brown where it is a wash.
      const e = film > 1 ? 1 : film;
      red *= 1 - e * (0.7 + 0.18 * e);
      green *= 1 - e * (0.76 + 0.12 * e);
      blue *= 1 - e * (0.8 + 0.08 * e);
    }
    const z = tex[p]! * depthTint;
    const k = 1 + (z < -0.25 ? -0.25 : z > 0.08 ? 0.08 : z) + tint * v;
    albedo[q] = Math.min(255, red * k);
    albedo[q + 1] = Math.min(255, green * k);
    albedo[q + 2] = Math.min(255, blue * k);
    const o2 = o + deep;
    let gloss = polish + (dull - polish) * Math.min(1, w + o2) + 0.03 * v - (h < -0.8 ? 0.25 : 0) + m * 0.2;
    if (metallic) {
      const u = g.metal[p]!;
      metal[p] = 255 * u;
      gloss -= u * 0.08;
    }
    roughness[p] = 255 * (gloss < 0.06 ? 0.06 : gloss > 1 ? 1 : gloss);
  }
  return { albedo, roughness, metal };
}
