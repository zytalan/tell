/**
 * Where the eye and the lamp are. Plain arithmetic for the view, its overlay and the tests; nothing is drawn here.
 *
 * The picture is a parallel projection, like a photograph taken with a very long lens: measures can be read off it. The
 * lamp belongs to the object, so turning the object shows its other side in the same light.
 */
import { clamp, DEG } from '../../kernel/index.ts';

export interface Eye {
  /** Object coordinates (mm) in the middle of the picture. */
  x: number;
  y: number;
  /** Millimetres per picture pixel. */
  scale: number;
  /** Degrees by which the object is tipped: `pitch` turns its lower edge away, `yaw` its right edge. */
  pitch: number;
  yaw: number;
}

/** Left, top, width and height in millimetres. */
export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Size of the picture in the pixels that `Eye.scale` counts, and the height in mm about which the object turns. */
export interface Stage {
  width: number;
  height: number;
  level: number;
}

/** A height field has no underside: beyond this many degrees one would see that. */
export const TIP = 40;
/** The lamp is not moved lower than this by hand, in degrees. */
export const LOWEST = 4;
/** Share of the picture that a piece fills when it is shown whole. */
const FILL = 0.96;

/** Rows of the turn from object axes to picture axes: right, down, towards the eye. */
export function turn(eye: Eye): [number, number, number, number, number, number, number, number, number] {
  const cy = Math.cos(eye.yaw * DEG);
  const sy = Math.sin(eye.yaw * DEG);
  const cp = Math.cos(eye.pitch * DEG);
  const sp = Math.sin(eye.pitch * DEG);
  return [cy, 0, sy, -sy * sp, cp, cy * sp, -sy * cp, -sp, cy * cp];
}

export function project(eye: Eye, stage: Stage, x: number, y: number, z: number): [number, number] {
  const m = turn(eye);
  const dx = x - eye.x;
  const dy = y - eye.y;
  const dz = z - stage.level;
  return [
    stage.width / 2 + (m[0] * dx + m[2] * dz) / eye.scale,
    stage.height / 2 + (m[3] * dx + m[4] * dy + m[5] * dz) / eye.scale,
  ];
}

/** The point of the level plane at height `z` that is seen at a pixel. */
export function unproject(eye: Eye, stage: Stage, px: number, py: number, z: number): [number, number] {
  const m = turn(eye);
  const dz = z - stage.level;
  const dx = ((px - stage.width / 2) * eye.scale - m[2] * dz) / m[0];
  const dy = ((py - stage.height / 2) * eye.scale - m[5] * dz - m[3] * dx) / m[4];
  return [eye.x + dx, eye.y + dy];
}

/** The point of a surface seen at a pixel: walk down the line of sight until it meets the height found there. */
export function unprojectOnto(eye: Eye, stage: Stage, px: number, py: number, height: (x: number, y: number) => number): [number, number] {
  let at = unproject(eye, stage, px, py, stage.level);
  if (eye.pitch === 0 && eye.yaw === 0) return at;
  for (let k = 0; k < 6; k++) at = unproject(eye, stage, px, py, height(at[0], at[1]));
  return at;
}

/** Look straight down on a rectangle so that it fills the picture up to a margin. */
export function fit(r: Rect, width: number, height: number, fill = FILL): Eye {
  return { x: r.x + r.w / 2, y: r.y + r.h / 2, scale: Math.max(r.w / (width * fill), r.h / (height * fill), 1e-4), pitch: 0, yaw: 0 };
}

/** The rectangle with a strip under it that will be `foot` pixels high once the whole is fitted: room for the scale. */
export function withFoot(r: Rect, width: number, height: number, foot: number): Rect {
  const scale = Math.max(r.w / (width * FILL), r.h / Math.max(1, height * FILL - foot));
  return { ...r, h: r.h + foot * scale };
}

/** Come closer or step back by `factor` while whatever is seen at (px, py) stays there. */
export function zoomAbout(eye: Eye, stage: Stage, px: number, py: number, factor: number): Eye {
  const [ax, ay] = unproject(eye, stage, px, py, stage.level);
  const next = { ...eye, scale: eye.scale * factor };
  const [bx, by] = unproject(next, stage, px, py, stage.level);
  return { ...next, x: next.x + ax - bx, y: next.y + ay - by };
}

/** Keep the eye on the object: neither lost beside it, nor so near or far that there is nothing to see, nor under it. */
export function restrain(eye: Eye, whole: Rect, stage: Stage, finest: number): Eye {
  const widest = fit(whole, stage.width, stage.height).scale;
  const tip = Math.sqrt(eye.pitch * eye.pitch + eye.yaw * eye.yaw);
  const k = tip > TIP ? TIP / tip : 1;
  const scale = clamp(eye.scale, Math.min(finest, widest), widest * 1.6);
  // The more of the object is in the picture anyway, the less there is to go and look for; the whole piece stands in the middle.
  const close = clamp((widest / scale - 1) * 5, 0, 1);
  const room = (span: number, seen: number): number => close * (Math.max(0, (span * 1.1 - seen) / 2) + span * 0.12);
  const rx = room(whole.w, stage.width * scale);
  const ry = room(whole.h, stage.height * scale);
  const cx = whole.x + whole.w / 2;
  const cy = whole.y + whole.h / 2;
  return { x: clamp(eye.x, cx - rx, cx + rx), y: clamp(eye.y, cy - ry, cy + ry), scale, pitch: eye.pitch * k, yaw: eye.yaw * k };
}

/** Between two views, `t` from 0 to 1: scale changes evenly to the eye, and one point of the picture stands still. */
export function between(a: Eye, b: Eye, t: number): Eye {
  if (t <= 0) return a;
  if (t >= 1) return b;
  const scale = Math.exp(Math.log(a.scale) * (1 - t) + Math.log(b.scale) * t);
  const same = Math.abs(a.scale - b.scale) < 1e-6 * b.scale;
  const left = same ? 1 - t : (scale - b.scale) / (a.scale - b.scale);
  return {
    x: b.x + (a.x - b.x) * left,
    y: b.y + (a.y - b.y) * left,
    scale,
    pitch: a.pitch + (b.pitch - a.pitch) * t,
    yaw: a.yaw + (b.yaw - a.yaw) * t,
  };
}

// ---------------------------------------------------------------------------------------------------------------
// The lamp
// ---------------------------------------------------------------------------------------------------------------

/**
 * The lamp's place as seen from above: a point in a disc. In the middle it hangs straight over the object, at the rim it
 * nearly touches the table. Distance from the middle goes with the angle, so that low light has room to be aimed.
 */
export type Place = [number, number];

export function placeOf(azimuth: number, elevation: number): Place {
  const r = (90 - clamp(elevation, 2, 90)) / (90 - LOWEST);
  return [r * Math.sin(azimuth * DEG), -r * Math.cos(azimuth * DEG)];
}

/** Azimuth in degrees clockwise from the top, 0..360, and elevation in degrees. */
export function lampAt([x, y]: Place): { azimuth: number; elevation: number } {
  const r = Math.sqrt(x * x + y * y);
  const azimuth = r < 1e-6 ? 0 : (Math.atan2(x, -y) / DEG + 360) % 360;
  return { azimuth, elevation: Math.max(2, 90 - r * (90 - LOWEST)) };
}

/** The lamp held over a pixel of the picture. Outside the largest circle that fits, it stays at the rim. */
export function placeUnder(px: number, py: number, width: number, height: number): Place {
  const reach = Math.max(1, 0.47 * Math.min(width, height));
  const x = (px - width / 2) / reach;
  const y = (py - height / 2) / reach;
  const r = Math.sqrt(x * x + y * y);
  return r > 1 ? [x / r, y / r] : [x, y];
}

/** Where a line from the middle of the picture towards the lamp meets the frame, `inset` pixels inside it. */
export function rimSpot(azimuth: number, width: number, height: number, inset: number): [number, number] {
  const x = Math.sin(azimuth * DEG);
  const y = -Math.cos(azimuth * DEG);
  const w = Math.max(1, width / 2 - inset);
  const h = Math.max(1, height / 2 - inset);
  const t = Math.min(w / Math.max(1e-6, Math.abs(x)), h / Math.max(1e-6, Math.abs(y)));
  return [width / 2 + x * t, height / 2 + y * t];
}
