/**
 * Prints the globe: sea and net, water lines along the coasts, land, washes of colour, strokes, rivers, shore, borders. In
 * this order, each over the last, as the stones of a map were printed one after the other. Lettering lies on a page of its
 * own above (`lettering.ts`).
 */
import type { Engraving } from './engraver.ts';
import * as S from './shaders.ts';
import type { Terrain } from './terrain.ts';

export type Rgb = readonly [number, number, number];

/** Colours of the paper on which it is printed, 0..255. */
export interface Inks {
  sea: Rgb;
  land: Rgb;
  ink: Rgb;
  /** Relief, a softer black than the lines. */
  relief: Rgb;
  /** Water lines and rivers. */
  water: Rgb;
  accent: Rgb;
}

export interface Eye {
  /** Row by row: right, up, towards the reader. */
  turn: Float32Array;
  /** Pixels of the canvas to one radius of the globe, and the place of its middle. */
  scale: number;
  x: number;
  y: number;
}

/** How the washes are laid on. */
export interface Look {
  wash: number;
  band: number;
  line: number;
  groupLine: number;
  states: number;
  chosen: number;
}

interface Program {
  id: WebGLProgram;
  at: Record<string, WebGLUniformLocation | null>;
}

interface Lines {
  vao: WebGLVertexArrayObject;
  buffer: WebGLBuffer;
  count: number;
}

interface Printed {
  plate: Engraving;
  land: { vao: WebGLVertexArrayObject; buffer: WebGLBuffer; count: number };
  shore: Lines;
  rivers: Lines;
  strokes: Lines;
}

const TEXTURE = 256;

export class GlobePainter {
  private readonly gl: WebGL2RenderingContext;
  private readonly sphere: Program;
  private readonly landing: Program;
  private readonly lines: Program;
  private readonly wash: Program;
  private readonly washVao: WebGLVertexArrayObject;
  private readonly washCount: number;
  private readonly labels: WebGLTexture;
  private readonly tints: WebGLTexture;
  private readonly groups: WebGLTexture;
  private whole: Printed | undefined;
  private part: Printed | undefined;

  constructor(gl: WebGL2RenderingContext, terrain: Terrain) {
    this.gl = gl;
    this.sphere = this.program(S.SPHERE_VERTEX, S.SPHERE_FRAGMENT);
    this.landing = this.program(S.LAND_VERTEX, S.LAND_FRAGMENT);
    this.lines = this.program(S.LINE_VERTEX, S.LINE_FRAGMENT);
    this.wash = this.program(S.WASH_VERTEX, S.WASH_FRAGMENT);
    const { vao, count } = this.meshOf(terrain);
    this.washVao = vao;
    this.washCount = count;
    this.labels = this.table();
    this.tints = this.table();
    this.groups = this.table();
    const none = new Int16Array(TEXTURE * TEXTURE * 2).fill(-1);
    this.setLabels(none);
    this.setTints(new Uint8Array(TEXTURE * 16 * 4), new Int16Array(TEXTURE * 16));
  }

  private program(vertex: string, fragment: string): Program {
    const { gl } = this;
    const id = gl.createProgram();
    for (const [kind, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]] as const) {
      const s = gl.createShader(kind)!;
      gl.shaderSource(s, source);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(gl.getShaderInfoLog(s) ?? 'A shader did not compile');
      gl.attachShader(id, s);
    }
    gl.linkProgram(id);
    if (!gl.getProgramParameter(id, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error(gl.getProgramInfoLog(id) ?? 'A program did not link');
    const at: Program['at'] = {};
    const n = gl.getProgramParameter(id, gl.ACTIVE_UNIFORMS) as number;
    for (let i = 0; i < n; i++) {
      const { name } = gl.getActiveUniform(id, i)!;
      at[name] = gl.getUniformLocation(id, name);
    }
    return { id, at };
  }

  /** Every triangle that touches land, with the numbers of its three cells at each corner. */
  private meshOf(t: Terrain): { vao: WebGLVertexArrayObject; count: number } {
    const { gl } = this;
    const { x, y, z } = t.ground;
    const keep: number[] = [];
    for (let k = 0; k < t.triangles.length; k += 3) if (t.shore[t.triangles[k]!]! > 0 || t.shore[t.triangles[k + 1]!]! > 0 || t.shore[t.triangles[k + 2]!]! > 0) keep.push(k);
    const points = new Float32Array(keep.length * 9);
    const cells = new Uint16Array(keep.length * 12);
    keep.forEach((k, i) => {
      for (let v = 0; v < 3; v++) {
        const c = t.triangles[k + v]!;
        points.set([x[c]!, y[c]!, z[c]!], i * 9 + v * 3);
        cells.set([t.triangles[k]!, t.triangles[k + 1]!, t.triangles[k + 2]!], i * 12 + v * 4);
      }
    });
    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, points, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, cells, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribIPointer(1, 3, gl.UNSIGNED_SHORT, 8, 0);
    gl.bindVertexArray(null);
    return { vao, count: keep.length * 3 };
  }

  private table(): WebGLTexture {
    const { gl } = this;
    const t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.NEAREST], [gl.TEXTURE_MAG_FILTER, gl.NEAREST], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]] as const) gl.texParameteri(gl.TEXTURE_2D, k, v);
    return t;
  }

  /** Two numbers for each cell: who it is coloured for, and the state whose border is drawn. -1 for nobody. */
  setLabels(labels: Int16Array): void {
    const { gl } = this;
    gl.bindTexture(gl.TEXTURE_2D, this.labels);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RG16I, TEXTURE, labels.length / 2 / TEXTURE, 0, gl.RG_INTEGER, gl.SHORT, labels);
  }

  /** Colour and strength of each label, and the group it is in: borders inside a group are finer. Rows of 256. */
  setTints(rgba: Uint8Array, group: Int16Array): void {
    const { gl } = this;
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.bindTexture(gl.TEXTURE_2D, this.tints);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, TEXTURE, group.length / TEXTURE, 0, gl.RGBA, gl.UNSIGNED_BYTE, rgba);
    gl.bindTexture(gl.TEXTURE_2D, this.groups);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.R16I, TEXTURE, group.length / TEXTURE, 0, gl.RED_INTEGER, gl.SHORT, group);
  }

  private linesOf(data: Float32Array, stride: number): Lines {
    const { gl } = this;
    const vao = gl.createVertexArray();
    const buffer = gl.createBuffer();
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
    for (const k of [0, 1]) {
      gl.enableVertexAttribArray(k);
      gl.vertexAttribPointer(k, stride, gl.FLOAT, false, stride * 8, k * stride * 4);
      gl.vertexAttribDivisor(k, 1);
    }
    gl.bindVertexArray(null);
    return { vao, buffer, count: data.length / (stride * 2) };
  }

  /** Take a new plate: one for the whole globe, or one for the part under the glass. */
  setPlate(plate: Engraving): void {
    const { gl } = this;
    const vao = gl.createVertexArray();
    const buffer = gl.createBuffer();
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, plate.land, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);
    gl.bindVertexArray(null);
    const printed: Printed = { plate, land: { vao, buffer, count: plate.land.length / 3 }, shore: this.linesOf(plate.shore, 3), rivers: this.linesOf(plate.rivers, 4), strokes: this.linesOf(plate.strokes, 4) };
    if (plate.cap.cos <= -1) {
      this.drop(this.whole);
      this.whole = printed;
    } else {
      this.drop(this.part);
      this.part = printed;
    }
  }

  dropPart(): void {
    this.drop(this.part);
    this.part = undefined;
  }

  private drop(p: Printed | undefined): void {
    if (!p) return;
    const { gl } = this;
    for (const x of [p.land, p.shore, p.rivers, p.strokes]) {
      gl.deleteVertexArray(x.vao);
      gl.deleteBuffer(x.buffer);
    }
  }

  paint(eye: Eye, inks: Inks, look: Look, ratio: number): void {
    const { gl } = this;
    const { width, height } = gl.canvas;
    gl.viewport(0, 0, width, height);
    gl.clearColor(0, 0, 0, 0);
    gl.clearStencil(0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.STENCIL_BUFFER_BIT);
    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.CULL_FACE);
    gl.enable(gl.BLEND);
    // Over paper that shines through where nothing is printed.
    gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);

    const use = (p: Program): Program['at'] => {
      gl.useProgram(p.id);
      gl.uniformMatrix3fv(p.at['uTurn']!, true, eye.turn);
      gl.uniform2f(p.at['uSize']!, width, height);
      gl.uniform2f(p.at['uCentre']!, eye.x, height - eye.y);
      gl.uniform1f(p.at['uScale']!, eye.scale);
      gl.uniform1f(p.at['uDot'] ?? null, ratio);
      return p.at;
    };
    const colour = (at: WebGLUniformLocation | null | undefined, c: Rgb, a?: number): void => {
      if (a === undefined) gl.uniform3f(at ?? null, c[0] / 255, c[1] / 255, c[2] / 255);
      else gl.uniform4f(at ?? null, c[0] / 255, c[1] / 255, c[2] / 255, a);
    };

    /** How much larger than the smallest map this one is, for widths that grow, but more slowly than the map. */
    const zoom = Math.max(1, eye.scale / ratio / 380);
    const grown = Math.min(2.3, zoom ** 0.3);

    let at = use(this.sphere);
    colour(at['uSea'], inks.sea);
    colour(at['uInk'], inks.ink);
    const px = eye.scale / ratio;
    gl.uniform1f(at['uStep']!, px < 900 ? 15 : px < 2600 ? 5 : px < 9000 ? 2 : 1);
    gl.uniform1f(at['uNet']!, 0.17);
    gl.bindVertexArray(null);
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    if (!this.whole) return;
    /** The fine plate where there is one, the coarse one around it. */
    const { part } = this;
    const pieces: { p: Printed; cap: Engraving['cap']; side: number; own: number }[] = part
      ? [
          { p: this.whole, cap: part.plate.cap, side: -1, own: 1 },
          { p: part, cap: part.plate.cap, side: 1, own: 1 },
        ]
      : [{ p: this.whole, cap: { x: 0, y: 0, z: 1, cos: -2 }, side: 1, own: 1 }];
    const lines = (which: 'shore' | 'rivers' | 'strokes', c: Rgb, a: number, o: { fixed?: number; times?: number; round?: boolean; fade?: number }): void => {
      at = use(this.lines);
      colour(at['uColour'], c, a);
      gl.uniform1f(at['uFixed']!, o.fixed ?? 0);
      gl.uniform1f(at['uTimes']!, o.times ?? 1);
      gl.uniform1f(at['uRound']!, o.round ? 1 : 0);
      gl.uniform1f(at['uFade']!, o.fade ?? 0.1);
      for (const { p, cap, side } of pieces) {
        gl.uniform4f(at['uCap']!, cap.x, cap.y, cap.z, cap.cos);
        gl.uniform1f(at['uSide']!, side);
        // Strokes grow with the map until the next finer plate takes over.
        if (which === 'strokes') gl.uniform1f(at['uTimes']!, Math.min(1.9, Math.max(0.8, (p.plate.kmPerPixel * px) / 2900)));
        gl.bindVertexArray(p[which].vao);
        gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, p[which].count);
      }
    };

    // Water lines: broad strokes of ink, each with a slightly narrower one of sea in it. What is left are lines at even
    // distances from the shore, which turn every corner as a pen would.
    const rings = [[8.4, 0.42, 0.42], [5, 0.5, 0.55], [2.35, 0.6, 0.72]] as const;
    for (const [far, width_, strength] of rings) {
      const d = far * grown;
      lines('shore', mix(inks.sea, inks.water, strength), 1, { fixed: 2 * d + width_ * 1.1, round: true, fade: 0.02 });
      lines('shore', inks.sea, 1, { fixed: 2 * d - width_ * 1.1, round: true, fade: 0.02 });
    }

    gl.enable(gl.STENCIL_TEST);
    gl.stencilFunc(gl.ALWAYS, 1, 1);
    gl.stencilOp(gl.KEEP, gl.KEEP, gl.REPLACE);
    at = use(this.landing);
    colour(at['uTone'], inks.land);
    for (const { p, cap, side } of pieces) {
      gl.uniform4f(at['uCap']!, cap.x, cap.y, cap.z, cap.cos);
      gl.uniform1f(at['uSide']!, side);
      gl.bindVertexArray(p.land.vao);
      gl.drawArrays(gl.TRIANGLES, 0, p.land.count);
    }
    gl.stencilFunc(gl.EQUAL, 1, 1);
    gl.stencilOp(gl.KEEP, gl.KEEP, gl.KEEP);

    const wash = (pass: number): void => {
      at = use(this.wash);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, this.labels);
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, this.tints);
      gl.activeTexture(gl.TEXTURE2);
      gl.bindTexture(gl.TEXTURE_2D, this.groups);
      gl.uniform1i(at['uLabels']!, 0);
      gl.uniform1i(at['uTints']!, 1);
      gl.uniform1i(at['uGroups']!, 2);
      gl.activeTexture(gl.TEXTURE0);
      gl.uniform1f(at['uPass']!, pass);
      gl.uniform1f(at['uWash']!, look.wash);
      gl.uniform1f(at['uBand']!, look.band);
      gl.uniform1f(at['uLine']!, look.line);
      gl.uniform1f(at['uGroupLine']!, look.groupLine);
      gl.uniform1f(at['uStates']!, look.states);
      gl.uniform1i(at['uChosen']!, look.chosen);
      colour(at['uInk'], inks.ink);
      colour(at['uAccent'], inks.accent);
      gl.bindVertexArray(this.washVao);
      gl.drawArrays(gl.TRIANGLES, 0, this.washCount);
    };
    wash(0);
    lines('strokes', inks.relief, 0.86, { fade: 0.42 });
    lines('rivers', inks.water, 0.95, { times: grown, fade: 0.16 });
    if (look.states > 0) wash(1);
    gl.disable(gl.STENCIL_TEST);
    lines('shore', inks.ink, 0.92, { fixed: 0.95 * Math.min(1.4, grown), fade: 0.05 });
    gl.bindVertexArray(null);
  }

  dispose(): void {
    this.drop(this.whole);
    this.dropPart();
    this.gl.getExtension('WEBGL_lose_context')?.loseContext();
  }
}

const mix = (a: Rgb, b: Rgb, t: number): Rgb => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
