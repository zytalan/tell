/**
 * Transcendental functions with bit-identical results on every engine.
 *
 * ECMAScript leaves Math.sin, Math.exp, Math.pow and friends implementation-defined, and engines do
 * differ in the last bits. A chaotic simulation amplifies one such bit into a different world, so
 * simulation code uses these instead. They are ports of the fdlibm algorithms and use only + - * /,
 * Math.sqrt, Math.floor and Math.abs, which IEEE 754 and the language specify exactly.
 */

const F64 = new Float64Array(1);
const U32 = new Uint32Array(F64.buffer);
/** Index of the high word of a double in U32 (engines may run on either endianness). */
const HI = new Uint8Array(new Uint32Array([1]).buffer)[0] === 1 ? 1 : 0;
const LO = 1 - HI;

export const PI = 3.141592653589793;
export const TAU = 6.283185307179586;
export const HALF_PI = 1.5707963267948966;
export const DEG = PI / 180;

const LN2_HI = 6.93147180369123816490e-1;
const LN2_LO = 1.90821492927058770002e-10;
const INV_LN2 = 1.44269504088896338700;

/** x * 2^k for integer k within the normal range. */
function scalb(x: number, k: number): number {
  while (k > 1000) {
    x *= 1.0715086071862673e301; // 2^1000
    k -= 1000;
  }
  while (k < -1000) {
    x *= 9.332636185032189e-302; // 2^-1000
    k += 1000;
  }
  U32[HI] = ((k + 1023) << 20) >>> 0;
  U32[LO] = 0;
  return x * F64[0]!;
}

/** e^x */
export function dexp(x: number): number {
  if (x !== x) return x;
  if (x > 709.782712893384) return Infinity;
  if (x < -745.1332191019411) return 0;
  let hi = 0;
  let lo = 0;
  let k = 0;
  const ax = Math.abs(x);
  if (ax > 0.34657359027997264) {
    k = Math.floor(INV_LN2 * x + 0.5);
    hi = x - k * LN2_HI;
    lo = k * LN2_LO;
    x = hi - lo;
  } else if (ax < 3.725290298461914e-9) {
    return 1 + x;
  } else {
    hi = x;
  }
  const t = x * x;
  const c =
    x -
    t *
      (1.66666666666666019037e-1 +
        t *
          (-2.77777777770155933842e-3 +
            t * (6.61375632143793436117e-5 + t * (-1.65339022054652515390e-6 + t * 4.13813679705723846039e-8))));
  if (k === 0) return 1 - ((x * c) / (c - 2) - x);
  const y = 1 - (lo - (x * c) / (2 - c) - hi);
  return scalb(y, k);
}

/** Natural logarithm. */
export function dlog(x: number): number {
  if (x !== x || x < 0) return NaN;
  if (x === 0) return -Infinity;
  if (x === Infinity) return Infinity;
  let k = 0;
  if (x < 2.2250738585072014e-308) {
    x *= 18014398509481984; // 2^54
    k -= 54;
  }
  F64[0] = x;
  let hx = U32[HI]! | 0;
  k += (hx >> 20) - 1023;
  hx &= 0x000fffff;
  const i = (hx + 0x95f64) & 0x100000;
  U32[HI] = (hx | (i ^ 0x3ff00000)) >>> 0;
  k += i >> 20;
  const f = F64[0]! - 1;
  const s = f / (2 + f);
  const z = s * s;
  const w = z * z;
  const t1 = w * (3.999999999940941908e-1 + w * (2.222219843214978396e-1 + w * 1.531383769920937332e-1));
  const t2 =
    z *
    (6.666666666666735130e-1 +
      w * (2.857142874366239149e-1 + w * (1.818357216161805012e-1 + w * 1.479819860511658591e-1)));
  const r = t2 + t1;
  const hfsq = 0.5 * f * f;
  return k * LN2_HI - (hfsq - (s * (hfsq + r) + k * LN2_LO) - f);
}

export function dlog2(x: number): number {
  return dlog(x) * INV_LN2;
}

export function dlog10(x: number): number {
  return dlog(x) * 0.43429448190325182765;
}

/** x^y for x >= 0, or any x when y is a small integer. Integer powers use exact repeated squaring. */
export function dpow(x: number, y: number): number {
  if (y === 0) return 1;
  if (Number.isInteger(y) && Math.abs(y) <= 64) {
    let n = Math.abs(y);
    let base = x;
    let r = 1;
    while (n > 0) {
      if (n & 1) r *= base;
      base *= base;
      n >>= 1;
    }
    return y < 0 ? 1 / r : r;
  }
  if (x === 0) return y > 0 ? 0 : Infinity;
  if (y === 0.5) return Math.sqrt(x);
  return dexp(y * dlog(x));
}

function kSin(x: number): number {
  const z = x * x;
  const v = z * x;
  const r =
    8.33333333332248946124e-3 +
    z *
      (-1.98412698298579493134e-4 +
        z * (2.75573137070700676789e-6 + z * (-2.50507602534068634195e-8 + z * 1.58969099521155010221e-10)));
  return x + v * (-1.66666666666666324348e-1 + z * r);
}

function kCos(x: number): number {
  const z = x * x;
  const r =
    z *
    (4.16666666666666019037e-2 +
      z *
        (-1.38888888888741095749e-3 +
          z *
            (2.48015872894767294178e-5 +
              z * (-2.75573143513906633035e-7 + z * (2.08757232129817482790e-9 + z * -1.13596475577881948265e-11)))));
  const hz = 0.5 * z;
  const w = 1 - hz;
  return w + (1 - w - hz + z * r);
}

const PIO2_1 = 1.57079632673412561417;
const PIO2_1T = 6.07710050650619224932e-11;
const INV_PIO2 = 6.36619772367581382433e-1;

/** Quadrant count and remainder for |x| up to about 1e6 radians, ample for angles and orbital phases. */
let remainder = 0;
function reduce(x: number): number {
  const n = Math.floor(x * INV_PIO2 + 0.5);
  remainder = x - n * PIO2_1 - n * PIO2_1T;
  return n;
}

export function dsin(x: number): number {
  if (Math.abs(x) <= 0.7853981633974483) return kSin(x);
  const n = reduce(x);
  switch (((n % 4) + 4) % 4) {
    case 0:
      return kSin(remainder);
    case 1:
      return kCos(remainder);
    case 2:
      return -kSin(remainder);
    default:
      return -kCos(remainder);
  }
}

export function dcos(x: number): number {
  if (Math.abs(x) <= 0.7853981633974483) return kCos(x);
  const n = reduce(x);
  switch (((n % 4) + 4) % 4) {
    case 0:
      return kCos(remainder);
    case 1:
      return -kSin(remainder);
    case 2:
      return -kCos(remainder);
    default:
      return kSin(remainder);
  }
}

export function dtan(x: number): number {
  return dsin(x) / dcos(x);
}

const ATAN_HI = [4.63647609000806093515e-1, 7.85398163397448278999e-1, 9.82793723247329054082e-1, 1.57079632679489655800];
const ATAN_LO = [2.26987774529616870924e-17, 3.06161699786838301793e-17, 1.39033110312309984516e-17, 6.12323399573676603587e-17];

export function datan(x: number): number {
  if (x !== x) return x;
  const neg = x < 0;
  let a = Math.abs(x);
  let id = -1;
  if (a >= 1.8446744073709552e19) return neg ? -HALF_PI : HALF_PI;
  if (a >= 0.4375) {
    if (a < 1.1875) {
      if (a < 0.6875) {
        id = 0;
        a = (2 * a - 1) / (2 + a);
      } else {
        id = 1;
        a = (a - 1) / (a + 1);
      }
    } else if (a < 2.4375) {
      id = 2;
      a = (a - 1.5) / (1 + 1.5 * a);
    } else {
      id = 3;
      a = -1 / a;
    }
  }
  const z = a * a;
  const w = z * z;
  const s1 =
    z *
    (3.33333333333329318027e-1 +
      w *
        (1.42857142725034663711e-1 +
          w *
            (9.09088713343650656196e-2 +
              w * (6.66107313738753120669e-2 + w * (4.97687799461593236017e-2 + w * 1.62858201153657823623e-2)))));
  const s2 =
    w *
    (-1.99999999998764832476e-1 +
      w *
        (-1.11111104054623557880e-1 +
          w *
            (-7.69187620504482999495e-2 + w * (-5.83357013379057348645e-2 + w * -3.65315727442169155270e-2))));
  let r: number;
  if (id < 0) r = a - a * (s1 + s2);
  else r = ATAN_HI[id]! - (a * (s1 + s2) - ATAN_LO[id]! - a);
  return neg ? -r : r;
}

export function datan2(y: number, x: number): number {
  if (x > 0) return datan(y / x);
  if (x < 0) return y >= 0 ? datan(y / x) + PI : datan(y / x) - PI;
  if (y > 0) return HALF_PI;
  if (y < 0) return -HALF_PI;
  return 0;
}

export function dasin(x: number): number {
  if (x >= 1) return HALF_PI;
  if (x <= -1) return -HALF_PI;
  return datan(x / Math.sqrt((1 - x) * (1 + x)));
}

export function dacos(x: number): number {
  return HALF_PI - dasin(x);
}

export function dtanh(x: number): number {
  if (x > 20) return 1;
  if (x < -20) return -1;
  const e = dexp(2 * x);
  return (e - 1) / (e + 1);
}

/** Logistic sigmoid. */
export function dsigmoid(x: number): number {
  return 1 / (1 + dexp(-x));
}

export function dhypot(x: number, y: number, z = 0): number {
  return Math.sqrt(x * x + y * y + z * z);
}
