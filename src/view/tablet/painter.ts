/** The two ways to put the photograph on a canvas: the graphics card, and `software.ts` where there is none. */
import { rimSpot, turn, unproject, type Eye, type Stage } from './camera.ts';
import { datum, faceLevel, hang, looksAt, OPTICS, STEPS, type Look, type Level, type Mode } from './shade.ts';
import { FACE_VERTEX, ROOM_FRAGMENT, ROOM_VERTEX, surfaceFragment, WALL_ROWS, WALL_VERTEX } from './shader.ts';
import { render, type Plate } from './software.ts';
import { solidOf, WALL, type Solid } from './solid.ts';

export interface Scene {
  /** Size of the picture in its own pixels; `eye.scale` counts the same pixels. */
  width: number;
  height: number;
  eye: Eye;
  azimuth: number;
  elevation: number;
  mode: Mode;
  /** Picture pixels per pixel of the page, for things that keep their size on the screen. */
  ratio: number;
  /** Strength of the glow that shows where the lamp stands, 0..1. */
  spill: number;
}

export interface Painter {
  readonly kind: 'webgl' | 'software';
  /** False while the card is still busy with preparations. */
  ready(): boolean;
  load(plate: Plate): void;
  paint(scene: Scene): void;
  /** Milliseconds one such picture takes, waited for. */
  cost(scene: Scene): number;
  /** Work for about `ms` on a picture that takes too long to be made at one go. True when it is finished. */
  refine?(scene: Scene, ms: number): boolean;
  dispose(): void;
}

type Program = { program: WebGLProgram; at: Map<string, WebGLUniformLocation | null> };

/** Cells of the net along either side of the picture, at most, when the object is seen from the side. */
const FINEST_NET = 320;

export class GlPainter implements Painter {
  readonly kind = 'webgl';
  private readonly face: Program;
  private readonly wall: Program;
  private readonly room: Program;
  private readonly bare: WebGLVertexArrayObject;
  private readonly fence: WebGLVertexArrayObject;
  private readonly posts: WebGLBuffer;
  private readonly steps: number;
  private readonly parallel: { COMPLETION_STATUS_KHR: number } | null;
  private linked = false;
  private textures: WebGLTexture[] = [];
  private plate: Plate | undefined;
  private net: Level[] = [];
  private level = 0;
  private pieces = 0;

  constructor(private readonly gl: WebGL2RenderingContext) {
    const filtered = gl.getExtension('OES_texture_float_linear') !== null;
    // Four reads instead of one for each look at the height field, so fewer looks.
    this.steps = filtered ? STEPS : 14;
    this.parallel = gl.getExtension('KHR_parallel_shader_compile') as { COMPLETION_STATUS_KHR: number } | null;
    this.face = this.build(FACE_VERTEX, surfaceFragment({ steps: this.steps, filtered, part: 'face' }));
    this.wall = this.build(WALL_VERTEX, surfaceFragment({ steps: this.steps, filtered, part: 'wall' }));
    this.room = this.build(ROOM_VERTEX, ROOM_FRAGMENT);
    this.bare = gl.createVertexArray()!;
    this.fence = gl.createVertexArray()!;
    this.posts = gl.createBuffer()!;
    gl.bindVertexArray(this.fence);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.posts);
    [3, 3, 3, 3].reduce((offset, size, k) => {
      gl.enableVertexAttribArray(k);
      gl.vertexAttribPointer(k, size, gl.FLOAT, false, WALL * 4, offset);
      gl.vertexAttribDivisor(k, 1);
      return offset + size * 4;
    }, 0);
    gl.bindVertexArray(null);
  }

  private build(vertex: string, fragment: string): Program {
    const { gl } = this;
    const program = gl.createProgram()!;
    for (const [kind, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]] as const) {
      const shader = gl.createShader(kind)!;
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      gl.attachShader(program, shader);
      gl.deleteShader(shader);
    }
    gl.linkProgram(program);
    return { program, at: new Map() };
  }

  ready(): boolean {
    if (this.linked) return true;
    const { gl, parallel } = this;
    const programs = [this.face, this.wall, this.room];
    if (parallel && !gl.isContextLost() && programs.some((p) => !gl.getProgramParameter(p.program, parallel.COMPLETION_STATUS_KHR))) return false;
    for (const { program } of programs)
      if (!gl.getProgramParameter(program, gl.LINK_STATUS) && !gl.isContextLost()) {
        const logs = (gl.getAttachedShaders(program) ?? []).map((s) => gl.getShaderInfoLog(s));
        throw new Error(`The shader does not build: ${gl.getProgramInfoLog(program) ?? ''} ${logs.join(' ')}`);
      }
    this.linked = true;
    return true;
  }

  load(plate: Plate): void {
    const { gl } = this;
    for (const t of this.textures) gl.deleteTexture(t);
    this.plate = plate;
    const { relief: r } = plate;
    const solid: Solid = (plate.solid ??= solidOf(r));
    this.level = faceLevel(r);
    this.net = solid.net;
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    const sharp = gl.getExtension('EXT_texture_filter_anisotropic');
    const picture = (data: Uint8Array, format: number): WebGLTexture => {
      const t = gl.createTexture()!;
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texStorage2D(gl.TEXTURE_2D, 1 + Math.floor(Math.log2(Math.max(r.w, r.h))), format, r.w, r.h);
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, r.w, r.h, gl.RGBA, gl.UNSIGNED_BYTE, data);
      gl.generateMipmap(gl.TEXTURE_2D);
      this.sampling(gl.LINEAR_MIPMAP_LINEAR, gl.LINEAR);
      if (sharp) gl.texParameterf(gl.TEXTURE_2D, sharp.TEXTURE_MAX_ANISOTROPY_EXT, 4);
      return t;
    };
    const smooth = this.steps === STEPS;
    this.textures = [
      this.raster(plate.height, gl.R32F, gl.RED, smooth),
      this.raster(plate.slope, gl.RG16F, gl.RG, true),
      picture(solid.coat, gl.SRGB8_ALPHA8),
      picture(solid.stuff, gl.RGBA8),
      this.raster(solid.net, gl.R32F, gl.RED, false),
    ];
    gl.bindBuffer(gl.ARRAY_BUFFER, this.posts);
    gl.bufferData(gl.ARRAY_BUFFER, solid.wall, gl.STATIC_DRAW);
    this.pieces = solid.wall.length / WALL;
  }

  private raster(levels: Level[], inside: number, format: number, smooth: boolean): WebGLTexture {
    const { gl } = this;
    const t = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texStorage2D(gl.TEXTURE_2D, levels.length, inside, levels[0]!.w, levels[0]!.h);
    levels.forEach((l, n) => gl.texSubImage2D(gl.TEXTURE_2D, n, 0, 0, l.w, l.h, format, gl.FLOAT, l.data));
    if (smooth) this.sampling(gl.LINEAR_MIPMAP_LINEAR, gl.LINEAR);
    else this.sampling(gl.NEAREST_MIPMAP_NEAREST, gl.NEAREST);
    return t;
  }

  private sampling(less: number, more: number): void {
    const { gl } = this;
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, less);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, more);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  }

  private to(p: Program, name: string): WebGLUniformLocation | null {
    let at = p.at.get(name);
    if (at === undefined) p.at.set(name, (at = this.gl.getUniformLocation(p.program, name)));
    return at;
  }

  paint(scene: Scene): void {
    const { gl, plate } = this;
    const { width, height, eye } = scene;
    gl.viewport(0, 0, width, height);
    gl.disable(gl.BLEND);
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.ALWAYS);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.bindVertexArray(this.bare);
    gl.useProgram(this.room.program);
    gl.uniform2f(this.to(this.room, 'uPicture'), width, height);
    const [sx, sy] = rimSpot(scene.azimuth, width, height, 2 * scene.ratio);
    gl.uniform4f(this.to(this.room, 'uSpill'), sx, sy, 90 * scene.ratio, plate ? scene.spill * (0.5 - 0.42 * Math.min(1, scene.elevation / 75)) : 0);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    if (!plate) return;

    gl.depthFunc(gl.LEQUAL);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    this.textures.forEach((t, k) => {
      gl.activeTexture(gl.TEXTURE0 + k);
      gl.bindTexture(gl.TEXTURE_2D, t);
    });
    const tipped = eye.pitch !== 0 || eye.yaw !== 0;
    if (tipped && this.pieces > 0) {
      this.set(this.wall, scene, plate);
      gl.bindVertexArray(this.fence);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, (WALL_ROWS + 1) * 2, this.pieces);
    }
    this.set(this.face, scene, plate);
    gl.bindVertexArray(this.bare);
    this.drawNet(scene, plate, tipped);
    gl.bindVertexArray(null);
  }

  private set(p: Program, scene: Scene, plate: Plate): void {
    const { gl } = this;
    const { relief: r, height: levels } = plate;
    const { eye, width, height } = scene;
    const mm = r.mmPerPixel;
    const lamp = hang(r, scene.azimuth, scene.elevation);
    const looks = looksAt(levels.length, eye.scale, mm, lamp.half, this.steps);
    const optics = OPTICS[r.fabric];
    const m = turn(eye);
    gl.useProgram(p.program);
    const at = (name: string): WebGLUniformLocation | null => this.to(p, name);
    ['uHeight', 'uSlope', 'uColour', 'uStuff', 'uNet'].forEach((name, k) => gl.uniform1i(at(name), k));
    // Columns first, as the language of shaders wants it.
    gl.uniformMatrix3fv(at('uTurn'), false, [m[0], m[3], m[6], m[1], m[4], m[7], m[2], m[5], m[8]]);
    gl.uniform3f(at('uEye'), eye.x, eye.y, this.level);
    gl.uniform3f(at('uHalf'), (width / 2) * eye.scale, (height / 2) * eye.scale, 4 * lamp.half + 2 * plate.top);
    gl.uniform3f(at('uView'), m[6], m[7], m[8]);
    gl.uniform2f(at('uPicture'), width, height);
    gl.uniform2f(at('uSize'), r.w, r.h);
    gl.uniform2f(at('uCorner'), r.x0, r.y0);
    gl.uniform1f(at('uMm'), mm);
    gl.uniform1f(at('uDetail'), Math.min(looks.detail, levels.length - 1));
    const pack = (l: Look): number[] => {
      const k = 1 << l.level;
      return [l.at, l.level, 1 / (k * levels[l.level]!.w), 1 / (k * levels[l.level]!.h)];
    };
    gl.uniform4fv(at('uBase'), pack({ at: 0, level: looks.base }));
    gl.uniform4fv(at('uAhead'), looks.ahead.flatMap(pack));
    gl.uniform4fv(at('uBehind'), looks.behind.flatMap(pack));
    gl.uniform3f(at('uLamp'), lamp.x, lamp.y, lamp.z);
    gl.uniform3f(at('uBright'), lamp.power, lamp.reach, plate.top);
    gl.uniform4f(at('uOptics'), optics.f0, optics.rough, optics.glow, 0);
    gl.uniform1i(at('uMode'), ['photo', 'gloss', 'height', 'infrared'].indexOf(scene.mode));
    const { unit, level } = datum(r);
    const n = Math.min(level, levels.length - 1);
    gl.uniform4f(at('uAround'), 0.5 * (1 << n), n, unit, 0);
  }

  /** The part of the net that is in the picture, coarse from above, where it makes no difference, and fine from the side. */
  private drawNet(scene: Scene, plate: Plate, tipped: boolean): void {
    const { gl, net } = this;
    const { relief: r } = plate;
    const { width, height, eye } = scene;
    const stage: Stage = { width, height, level: this.level };
    let ax = Infinity;
    let ay = Infinity;
    let bx = -Infinity;
    let by = -Infinity;
    for (const px of [0, width])
      for (const py of [0, height])
        for (const z of [0, plate.top]) {
          const [x, y] = unproject(eye, stage, px, py, z);
          ax = Math.min(ax, x - r.x0);
          bx = Math.max(bx, x - r.x0);
          ay = Math.min(ay, y - r.y0);
          by = Math.max(by, y - r.y0);
        }
    let level = tipped ? 0 : Math.min(3, net.length - 1);
    const box = (n: number): [number, number, number, number, number] => {
      const cell = r.mmPerPixel * 2 * (1 << n);
      const x0 = Math.max(-1, Math.floor(ax / cell - 1.5));
      const y0 = Math.max(-1, Math.floor(ay / cell - 1.5));
      return [x0, y0, Math.min(net[n]!.w, Math.ceil(bx / cell + 0.5)) - x0, Math.min(net[n]!.h, Math.ceil(by / cell + 0.5)) - y0, cell];
    };
    let [x0, y0, cols, rows, cell] = box(level);
    while (level < net.length - 1 && tipped && (Math.max(cols, rows) > FINEST_NET || cell < 2 * eye.scale)) [x0, y0, cols, rows, cell] = box(++level);
    if (cols <= 0 || rows <= 0) return;
    const p = this.face;
    gl.uniform1i(this.to(p, 'uNetLevel'), level);
    gl.uniform4i(this.to(p, 'uPatch'), x0, y0, cols, rows);
    gl.uniform1f(this.to(p, 'uCell'), cell);
    gl.uniform2f(this.to(p, 'uSpan'), r.w * r.mmPerPixel, r.h * r.mmPerPixel);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, (cols + 1) * 2, rows);
  }

  cost(scene: Scene): number {
    const t = performance.now();
    this.paint(scene);
    // Reading a pixel back waits for the picture.
    this.gl.readPixels(0, 0, 1, 1, this.gl.RGBA, this.gl.UNSIGNED_BYTE, new Uint8Array(4));
    return performance.now() - t;
  }

  dispose(): void {
    const { gl } = this;
    for (const t of this.textures) gl.deleteTexture(t);
    this.textures = [];
    for (const p of [this.face, this.wall, this.room]) gl.deleteProgram(p.program);
    gl.deleteBuffer(this.posts);
    gl.deleteVertexArray(this.fence);
    gl.deleteVertexArray(this.bare);
    this.plate = undefined;
  }
}

/** Without a graphics card: straight from above only, and at rest the picture sharpens row by row. */
export class SoftPainter implements Painter {
  readonly kind = 'software';
  private readonly paper: CanvasRenderingContext2D;
  private plate: Plate | undefined;
  private work: Scene | undefined;
  private row = 0;

  constructor(canvas: HTMLCanvasElement) {
    this.paper = canvas.getContext('2d', { alpha: false })!;
  }

  ready(): boolean {
    return true;
  }

  load(plate: Plate): void {
    this.plate = plate;
    this.work = undefined;
  }

  paint(scene: Scene): void {
    this.work = undefined;
    this.band(scene, 0, scene.height);
  }

  private band(scene: Scene, from: number, to: number): void {
    if (!this.plate) {
      this.paper.fillStyle = '#050505';
      this.paper.fillRect(0, 0, scene.width, scene.height);
      return;
    }
    const { width, height, eye, azimuth, elevation, mode } = scene;
    const { data } = render(this.plate, { width, height, azimuth, elevation, mode, centre: [eye.x, eye.y], scale: eye.scale }, from, to);
    this.paper.putImageData(new ImageData(data as Uint8ClampedArray<ArrayBuffer>, width, to - from), 0, from);
  }

  refine(scene: Scene, ms: number): boolean {
    if (this.work !== scene) {
      this.work = scene;
      this.row = 0;
    }
    const end = performance.now() + ms;
    while (this.row < scene.height && performance.now() < end) {
      const to = Math.min(scene.height, this.row + 6);
      this.band(scene, this.row, to);
      this.row = to;
    }
    return this.row >= scene.height;
  }

  cost(scene: Scene): number {
    // A few rows from the middle tell enough.
    const rows = Math.min(12, scene.height);
    const from = Math.max(0, (scene.height - rows) >> 1);
    const t = performance.now();
    this.band(scene, from, from + rows);
    return ((performance.now() - t) * scene.height) / rows;
  }

  dispose(): void {
    this.plate = undefined;
    this.work = undefined;
  }
}
