import { deflateSync } from 'node:zlib';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';

/**
 * A plain software canvas for the command-line tools: enough to draw maps, contact sheets and charts and to look at
 * them. Coordinates are pixels, colours are [r, g, b] or [r, g, b, a] with 0..255 channels.
 */
export type Colour = readonly [number, number, number] | readonly [number, number, number, number];

const GLYPH_W = 6;
const GLYPH_H = 11;
/** ASCII 32..126, eleven rows each, six bits per row offset by '0'. */
const FONT = "00000000000000HHHH0H00000DDD0000000DDnDDnDD008NblN6fl8000hZl8NZ>00000L`Hn\\n0000<8@0000000048HHHH84000@8<<<<8@0008lHT0000000088n8800000000000<8@00000n0000000000000H0000224488@@000LfffffL0000<l<<<<o0000Lf6<Hfn0000Lf6L6fL00006>Ffo660000n`lf6Vl0000Lf`lffL0000nf6<<HH0000LffLffL0000LffN6fL0000000H00H0000000H00H@P000<H`H<0000000l0l0000000H<6<H000000LV<H0H0000LbVZZW`L0000lLDnfg00000lflffl00000Nf``fL00000lffffl00000n`l`fn00000n`l``h00000Lf`nfN00000gfnffg00000lHHHHl00000N<<\\\\h00000fdhlfk00000h```fn00000RffnZZ00000gjjffb00000LffffL00000lffl`h00000LffffL60000lfflfk00000Nbl>Vl00000nJHHHl00000gffffL00000gfDLL800000[ZZnLD00000cN<<Nc00000ccN<<N00000nf<Hfn0000LHHHHHHL000PP@@8844000L<<<<<<L0008Lf0000000000000000o00H840000000000LfNfo0000``lfffl000000Lf`fL0000>6NfffO000000Lfn`N0000>HnHHHn000000KfffN6l00``lffff0000<0l<<<o0000<0l<<<<<h00``flhlg0000l<<<<<o000000lnZZZ000000\\ffff000000LfffL000000lfffl`h0000KfffN6?0000gMHHl000000NhN7n0000HHnHHK>000000ffffO000000ffLL8000000[ZnND000000kN<Ng000000gffDLH`0000n\\Hfn00006<<H<<<600008888888000`HH<HHH`00000J\\00000";

export class Raster {
  readonly w: number;
  readonly h: number;
  readonly data: Uint8Array;

  constructor(w: number, h: number, bg: Colour = [255, 255, 255]) {
    this.w = Math.round(w);
    this.h = Math.round(h);
    this.data = new Uint8Array(this.w * this.h * 4);
    for (let i = 0; i < this.w * this.h; i++) {
      this.data[i * 4] = bg[0];
      this.data[i * 4 + 1] = bg[1];
      this.data[i * 4 + 2] = bg[2];
      this.data[i * 4 + 3] = 255;
    }
  }

  /** Blend one pixel with the given coverage (0..1). */
  dot(x: number, y: number, c: Colour, cover = 1): void {
    x = Math.floor(x);
    y = Math.floor(y);
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return;
    const a = cover * (c.length === 4 ? c[3]! / 255 : 1);
    if (a <= 0) return;
    const i = (y * this.w + x) * 4;
    const d = this.data;
    d[i] = d[i]! + (c[0] - d[i]!) * a;
    d[i + 1] = d[i + 1]! + (c[1] - d[i + 1]!) * a;
    d[i + 2] = d[i + 2]! + (c[2] - d[i + 2]!) * a;
  }

  rect(x: number, y: number, w: number, h: number, c: Colour): void {
    for (let j = Math.max(0, Math.floor(y)); j < Math.min(this.h, y + h); j++)
      for (let i = Math.max(0, Math.floor(x)); i < Math.min(this.w, x + w); i++) this.dot(i, j, c);
  }

  /** Anti-aliased line of a given width. */
  line(x0: number, y0: number, x1: number, y1: number, c: Colour, width = 1): void {
    const r = width / 2;
    const dx = x1 - x0;
    const dy = y1 - y0;
    const len2 = dx * dx + dy * dy;
    const minX = Math.floor(Math.min(x0, x1) - r - 1);
    const maxX = Math.ceil(Math.max(x0, x1) + r + 1);
    const minY = Math.floor(Math.min(y0, y1) - r - 1);
    const maxY = Math.ceil(Math.max(y0, y1) + r + 1);
    for (let y = Math.max(0, minY); y <= Math.min(this.h - 1, maxY); y++) {
      for (let x = Math.max(0, minX); x <= Math.min(this.w - 1, maxX); x++) {
        const px = x + 0.5 - x0;
        const py = y + 0.5 - y0;
        const t = len2 > 0 ? Math.max(0, Math.min(1, (px * dx + py * dy) / len2)) : 0;
        const ex = px - t * dx;
        const ey = py - t * dy;
        const d = Math.sqrt(ex * ex + ey * ey);
        const cover = Math.max(0, Math.min(1, r + 0.5 - d));
        if (cover > 0) this.dot(x, y, c, cover);
      }
    }
  }

  /** Points as x0, y0, x1, y1, ... */
  polyline(pts: ArrayLike<number>, c: Colour, width = 1, closed = false): void {
    const n = pts.length >> 1;
    for (let i = 0; i + 1 < n; i++) this.line(pts[i * 2]!, pts[i * 2 + 1]!, pts[i * 2 + 2]!, pts[i * 2 + 3]!, c, width);
    if (closed && n > 2) this.line(pts[n * 2 - 2]!, pts[n * 2 - 1]!, pts[0]!, pts[1]!, c, width);
  }

  disc(cx: number, cy: number, r: number, c: Colour): void {
    for (let y = Math.floor(cy - r - 1); y <= cy + r + 1; y++)
      for (let x = Math.floor(cx - r - 1); x <= cx + r + 1; x++) {
        const d = Math.sqrt((x + 0.5 - cx) * (x + 0.5 - cx) + (y + 0.5 - cy) * (y + 0.5 - cy));
        const cover = Math.max(0, Math.min(1, r + 0.5 - d));
        if (cover > 0) this.dot(x, y, c, cover);
      }
  }

  /** Even-odd filled polygon, sampled at pixel centres. */
  polygon(pts: ArrayLike<number>, c: Colour): void {
    const n = pts.length >> 1;
    let lo = Infinity;
    let hi = -Infinity;
    for (let i = 0; i < n; i++) {
      lo = Math.min(lo, pts[i * 2 + 1]!);
      hi = Math.max(hi, pts[i * 2 + 1]!);
    }
    for (let y = Math.max(0, Math.floor(lo)); y <= Math.min(this.h - 1, Math.ceil(hi)); y++) {
      const yy = y + 0.5;
      const xs: number[] = [];
      for (let i = 0; i < n; i++) {
        const j = (i + 1) % n;
        const ya = pts[i * 2 + 1]!;
        const yb = pts[j * 2 + 1]!;
        if (ya <= yy !== yb <= yy) xs.push(pts[i * 2]! + ((yy - ya) / (yb - ya)) * (pts[j * 2]! - pts[i * 2]!));
      }
      xs.sort((a, b) => a - b);
      for (let k = 0; k + 1 < xs.length; k += 2)
        for (let x = Math.max(0, Math.ceil(xs[k]! - 0.5)); x <= Math.min(this.w - 1, xs[k + 1]! - 0.5); x++) this.dot(x, y, c);
    }
  }

  /** ASCII label in a small fixed font; other characters are drawn as '?'. */
  text(x: number, y: number, s: string, c: Colour = [0, 0, 0], scale = 1): void {
    for (let k = 0; k < s.length; k++) {
      let code = s.charCodeAt(k);
      if (code < 32 || code > 126) code = 63;
      for (let j = 0; j < GLYPH_H; j++) {
        const bits = FONT.charCodeAt((code - 32) * GLYPH_H + j) - 48;
        for (let i = 0; i < GLYPH_W; i++)
          if (bits & (1 << (GLYPH_W - 1 - i))) this.rect(x + (k * GLYPH_W + i) * scale, y + j * scale, scale, scale, c);
      }
    }
  }

  /** Copy another raster onto this one. */
  blit(src: Raster, x: number, y: number): void {
    for (let j = 0; j < src.h; j++)
      for (let i = 0; i < src.w; i++) {
        const k = (j * src.w + i) * 4;
        this.dot(x + i, y + j, [src.data[k]!, src.data[k + 1]!, src.data[k + 2]!]);
      }
  }

  save(path: string): void {
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, encodePng(this.w, this.h, this.data));
  }
}

const CRC = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

function chunk(type: string, body: Uint8Array): Buffer {
  const out = Buffer.alloc(body.length + 12);
  out.writeUInt32BE(body.length, 0);
  out.write(type, 4, 'latin1');
  out.set(body, 8);
  let c = 0xffffffff;
  for (let i = 4; i < out.length - 4; i++) c = CRC[(c ^ out[i]!) & 255]! ^ (c >>> 8);
  out.writeUInt32BE((c ^ 0xffffffff) >>> 0, out.length - 4);
  return out;
}

export function encodePng(w: number, h: number, rgba: Uint8Array): Buffer {
  const head = Buffer.alloc(13);
  head.writeUInt32BE(w, 0);
  head.writeUInt32BE(h, 4);
  head[8] = 8;
  head[9] = 6;
  const raw = Buffer.alloc((w * 4 + 1) * h);
  for (let y = 0; y < h; y++) raw.set(rgba.subarray(y * w * 4, (y + 1) * w * 4), y * (w * 4 + 1) + 1);
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', head),
    chunk('IDAT', deflateSync(raw, { level: 6 })),
    chunk('IEND', new Uint8Array(0)),
  ]);
}
