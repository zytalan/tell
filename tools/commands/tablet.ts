import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';

import type { Tool } from '../../src/script/types.ts';
import type { Support } from '../../src/text/types.ts';
import { handCopy, legibility } from '../../src/view/tablet/copy.ts';
import { makeRelief } from '../../src/view/tablet/relief.ts';
import { sampleSpec, signsOf, type SampleOptions } from '../../src/view/tablet/sample.ts';
import type { Mode } from '../../src/view/tablet/shade.ts';
import { plateOf, render, type Plate, type Shot } from '../../src/view/tablet/software.ts';
import type { Fabric, ObjectSpec } from '../../src/view/tablet/types.ts';
import { num, str, type Args, type Command } from '../args.ts';
import { encodePng } from '../raster.ts';

const ACROSS: Support[] = ['tablet', 'stela', 'potsherd', 'bronze', 'wood', 'papyrus', 'lead', 'seal'];
/** Azimuth and elevation: full light, half-high, raking from the left and from above. */
const LIGHTS: Light[] = [[0, 90], [318, 38], [290, 14], [350, 11]];

type Light = [number, number];

const lights = (text: string): Light[] => text.split(':').map((l) => l.split(',').map(Number) as Light);

/** One big picture put together from equal small ones. */
class Sheet {
  private readonly data: Uint8Array;

  constructor(
    private readonly columns: number,
    private readonly rows: number,
    private readonly w: number,
    private readonly h: number,
  ) {
    this.data = new Uint8Array(columns * w * rows * h * 4).fill(255);
  }

  put(column: number, row: number, plate: Plate, shot: Omit<Shot, 'width' | 'height'>): void {
    const { data } = render(plate, { ...shot, width: this.w, height: this.h });
    for (let y = 0; y < this.h; y++) {
      const to = ((row * this.h + y) * this.columns * this.w + column * this.w) * 4;
      this.data.set(data.subarray(y * this.w * 4, (y + 1) * this.w * 4), to);
    }
  }

  save(file: string): void {
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, encodePng(this.columns * this.w, this.rows * this.h, this.data));
    console.log(`${file}  ${this.columns * this.w} x ${this.rows * this.h}`);
  }
}

function specOf(args: Args, change: SampleOptions = {}): ObjectSpec {
  const seed = str(args, 'seed', 'x');
  const options: SampleOptions = { support: str(args, 'support', 'tablet') as Support, wear: num(args, 'wear', 0.3), ...change };
  if (args['broken']) options.broken = true;
  if (args['tool']) options.tool = str(args, 'tool', '') as Tool;
  if (args['fabric']) options.fabric = str(args, 'fabric', '') as Fabric;
  if (args['age']) options.signs = signsOf(seed, options.tool ?? sampleSpec(seed, options).marks[0]!.tool, num(args, 'age', 500));
  return sampleSpec(seed, options);
}

function shotOf(args: Args, [azimuth, elevation]: Light): Omit<Shot, 'width' | 'height'> {
  const shot: Omit<Shot, 'width' | 'height'> = { azimuth, elevation, mode: str(args, 'mode', 'photo') as Mode };
  if (args['scale']) shot.scale = num(args, 'scale', 0.1);
  if (args['at']) shot.centre = str(args, 'at', '').split(',').map(Number) as Light;
  return shot;
}

/** Say how long each step of the relief took. */
function timed(spec: ObjectSpec, max: number): Plate {
  const steps: string[] = [];
  const start = performance.now();
  let last = start;
  const relief = makeRelief(spec, {
    max,
    lap: (stage) => {
      const now = performance.now();
      steps.push(`${stage} ${(now - last).toFixed(0)}`);
      last = now;
    },
  });
  const whole = (last - start).toFixed(0);
  const plate = plateOf(relief);
  console.log(`relief ${relief.w} x ${relief.h}, ${relief.mmPerPixel.toFixed(3)} mm per pixel, ${whole} ms (${steps.join(', ')}), then ${(performance.now() - last).toFixed(0)} ms`);
  return plate;
}

export default {
  name: 'tablet',
  summary: 'photograph an invented object: --support --light az,el[:az,el] --wear --age --mode --scale --at x,y --copy --sheet --series',
  run(args) {
    const max = num(args, 'max', 1024);
    const w = num(args, 'w', 520);
    const h = num(args, 'h', 660);

    if (args['sheet']) {
      const across = typeof args['support'] === 'string' ? (str(args, 'support', '').split(',') as Support[]) : ACROSS;
      const under = args['light'] ? lights(str(args, 'light', '')) : LIGHTS;
      const small = num(args, 'w', 280);
      const sheet = new Sheet(under.length, across.length, small, num(args, 'h', Math.round(small * 0.86)));
      across.forEach((support, row) => {
        const plate = plateOf(makeRelief(specOf(args, { support }), { max: Math.min(max, small * 2) }));
        under.forEach((light, column) => sheet.put(column, row, plate, shotOf(args, light)));
      });
      return sheet.save(str(args, 'out', 'out/tablet-sheet.png'));
    }

    if (args['series']) {
      // The same piece growing older, in full light above and in raking light below.
      const ages = [0, 0.3, 0.6, 0.9];
      const under = args['light'] ? lights(str(args, 'light', '')) : ([[0, 90], [300, 12]] satisfies Light[]);
      const sheet = new Sheet(ages.length, under.length, num(args, 'w', 300), num(args, 'h', 380));
      ages.forEach((wear, column) => {
        const spec = specOf(args, { wear });
        const plate = plateOf(makeRelief(spec, { max }));
        under.forEach((light, row) => sheet.put(column, row, plate, shotOf(args, light)));
        const all = legibility(spec, plate.relief);
        console.log(`wear ${wear.toFixed(1)}  ${(all.reduce((s, m) => s + m.clear, 0) / all.length * 100).toFixed(0)}% of the strokes clear, ${(all.reduce((s, m) => s + m.lost, 0) / all.length * 100).toFixed(0)}% lost`);
      });
      return sheet.save(str(args, 'out', 'out/tablet-series.png'));
    }

    const spec = specOf(args);
    const plate = timed(spec, max);
    const under = lights(str(args, 'light', '300,14'));
    const sheet = new Sheet(under.length, 1, w, h);
    const start = performance.now();
    under.forEach((light, column) => sheet.put(column, 0, plate, shotOf(args, light)));
    console.log(`${spec.marks.length} signs, ${((performance.now() - start) / under.length).toFixed(0)} ms per photograph`);
    const out = str(args, 'out', `out/tablet-${spec.support}.png`);
    sheet.save(out);
    if (args['copy']) {
      const svg = handCopy(spec, { relief: plate.relief, scale: true });
      const file = out.replace(/\.png$/, '') + '.svg';
      writeFileSync(file, svg.replace('<svg ', '<svg style="background:#fff;color:#1d1f20" '));
      const sure = legibility(spec, plate.relief).filter((m) => m.clear > 0.75).length;
      console.log(`${file}  ${(svg.length / 1024).toFixed(0)} kB, ${sure} of ${spec.marks.length} signs clear`);
    }
  },
} satisfies Command;
