/**
 * The photograph on the graphics card. Formulas and numbers are those of `software.ts`, line for line where possible; a
 * change in one belongs in the other. What is added here is the view from the side and the lamp's glow at the frame.
 */
import { BOUNCE, COAT, HEIGHT_GAIN, HEIGHT_GREY, LAMP, LAMP_RADIUS, METAL_ROOM, ROOM, ROOM_LEVEL } from './shade.ts';

const num = (x: number): string => (Number.isInteger(x) ? `${x}.0` : String(x));
const rgb = (c: readonly number[]): string => `vec3(${c.map(num).join(', ')})`;

const HEAD = `#version 300 es
precision highp float;
precision highp int;
precision highp sampler2D;
`;

/** Object millimetres to the picture. */
const CAMERA = `
uniform mat3 uTurn;
uniform vec3 uEye;
uniform vec3 uHalf;
vec4 seen(vec3 at) {
  vec3 p = uTurn * (at - uEye);
  return vec4(p.x / uHalf.x, -p.y / uHalf.y, -p.z / uHalf.z, 1.0);
}
`;

/** The face: a net of heights, one instance per row, corners made from their numbers alone. */
export const FACE_VERTEX = `${HEAD}${CAMERA}
uniform sampler2D uNet;
uniform int uNetLevel;
uniform ivec4 uPatch;
uniform float uCell;
uniform vec2 uCorner;
uniform vec2 uSpan;
out vec3 vAt;
void main() {
  ivec2 size = textureSize(uNet, uNetLevel);
  ivec2 n = uPatch.xy + ivec2(gl_VertexID >> 1, gl_InstanceID + (gl_VertexID & 1));
  // One node more on each side than there are cells, pulled onto the raster's edge.
  vec2 at = clamp((vec2(n) + 0.5) * uCell, vec2(0.0), uSpan);
  if (n.x >= size.x) at.x = uSpan.x;
  if (n.y >= size.y) at.y = uSpan.y;
  float z = texelFetch(uNet, clamp(n, ivec2(0), size - 1), uNetLevel).r;
  vAt = vec3(uCorner + at, z);
  gl_Position = seen(vAt);
}
`;

/** Rows of quads down the side of the object. The wall turns in under the object as it nears the cloth. */
export const WALL_ROWS = 5;
export const WALL_VERTEX = `${HEAD}${CAMERA}
layout(location = 0) in vec3 aFrom;
layout(location = 1) in vec3 aFromOut;
layout(location = 2) in vec3 aTo;
layout(location = 3) in vec3 aToOut;
uniform float uMm;
out vec3 vAt;
out vec3 vOut;
out vec3 vRim;
out float vBroken;
void main() {
  bool far = (gl_VertexID & 1) == 1;
  vec3 rim = far ? aTo : aFrom;
  vec3 way = far ? aToOut : aFromOut;
  vec2 away = way.xy;
  float down = float(gl_VertexID >> 1) / ${num(WALL_ROWS)};
  float bend = down * 1.5707963;
  // The teeth of the rim even out on the way down.
  float in_ = way.z * smoothstep(0.0, 0.55, down) + rim.z * 0.32 * (1.0 - cos(bend));
  // It begins a little above the rim, so that no gap opens between it and the face.
  vAt = vec3(rim.xy - away * in_, rim.z * (1.0 - sin(bend)) + (down == 0.0 ? uMm : 0.0));
  vOut = vec3(away * cos(bend), 0.3 - 0.9 * sin(bend));
  vRim = vec3(rim.xy - away * way.z, sin(bend));
  // Made edges are rounded and lie lower than the face; where the side is as high as the face, something has broken off.
  vBroken = smoothstep(0.62, 0.92, rim.z / uEye.z);
  gl_Position = seen(vAt);
}
`;

/** A triangle that covers the picture. */
export const ROOM_VERTEX = `${HEAD}
void main() {
  gl_Position = vec4(float((gl_VertexID & 1) << 2) - 1.0, float((gl_VertexID & 2) << 1) - 1.0, 0.9999, 1.0);
}
`;

const FILM = `
uniform vec2 uPicture;
float node(int i, int j) {
  uint h = ((uint(i) * 0x27d4eb2du) ^ (uint(j) * 0x165667b1u)) + 77u;
  h = (h ^ (h >> 15)) * 0x85ebca6bu;
  h = (h ^ (h >> 13)) * 0xc2b2ae35u;
  return float(int(h ^ (h >> 16))) / 2147483648.0;
}
// Black of the paper and grain of the film.
float grain() {
  return (1.1 * node(int(gl_FragCoord.x), int(uPicture.y - gl_FragCoord.y)) + 5.0) / 255.0;
}
vec3 film(vec3 x) {
  vec3 v = max(x, 0.0);
  vec3 y = min((v * (2.35 * v + 0.05)) / (v * (2.3 * v + 0.72) + 0.12), 1.0);
  return mix(1.055 * pow(y, vec3(1.0 / 2.4)) - 0.055, y * 12.92, lessThanEqual(y, vec3(0.0031308)));
}
`;

/** Black velvet, and where the lamp stands: a little of its light spilling over the frame. */
export const ROOM_FRAGMENT = `${HEAD}${FILM}
uniform vec4 uSpill;
out vec4 oColour;
void main() {
  vec2 d = vec2(gl_FragCoord.x, uPicture.y - gl_FragCoord.y) - uSpill.xy;
  float r = dot(d, d) / (uSpill.z * uSpill.z);
  float glow = uSpill.w * (0.75 * exp(-r * 9.0) + 0.25 * exp(-r * 1.6));
  oColour = vec4(vec3(1.0, 0.84, 0.62) * glow + grain(), 1.0);
}
`;

export interface Build {
  /** Height samples on the way to the lamp. */
  steps: number;
  /** The card filters 32-bit textures itself. */
  filtered: boolean;
  part: 'face' | 'wall';
}

export const surfaceFragment = ({ steps, filtered, part }: Build): string => `${HEAD}
#define STEPS ${steps}
#define ${part === 'wall' ? 'WALL' : 'FACE'}
#define ${filtered ? 'FILTERED' : 'BY_HAND'}
${FILM}
in vec3 vAt;
#ifdef WALL
in vec3 vOut;
in vec3 vRim;
in float vBroken;
#endif
out vec4 oColour;

uniform sampler2D uHeight;
uniform sampler2D uSlope;
uniform sampler2D uColour;
uniform sampler2D uStuff;
uniform vec2 uSize;
uniform vec2 uCorner;
uniform float uMm;
uniform float uDetail;
uniform vec4 uBase;
uniform vec4 uAhead[STEPS];
uniform vec4 uBehind[4];
uniform vec3 uLamp;
uniform vec3 uBright;
uniform vec4 uOptics;
uniform vec3 uView;
uniform int uMode;
uniform vec4 uAround;

const vec3 LAMP = ${rgb(LAMP)};
const vec3 ROOM = ${rgb(ROOM)};
const float SOFT = ${num(LAMP_RADIUS)};

// Height at a place in raster pixels. 'how' holds the pyramid level in y and in zw what turns pixels into its coordinates.
#ifdef FILTERED
float high(vec2 q, vec4 how) {
  return textureLod(uHeight, q * how.zw, how.y).r;
}
#else
float high(vec2 q, vec4 how) {
  int n = int(how.y);
  vec2 s = vec2(textureSize(uHeight, n));
  vec2 p = clamp(q * how.zw * s - 0.5, vec2(0.0), max(s - 1.001, 0.0));
  ivec2 i = ivec2(p);
  vec2 f = p - vec2(i);
  ivec2 e = min(i + 1, ivec2(s) - 1);
  float a = texelFetch(uHeight, i, n).r;
  float b = texelFetch(uHeight, ivec2(e.x, i.y), n).r;
  float c = texelFetch(uHeight, ivec2(i.x, e.y), n).r;
  float d = texelFetch(uHeight, e, n).r;
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}
#endif

bool outside(vec2 q) {
  return q.x < 0.0 || q.y < 0.0 || q.x > uSize.x || q.y > uSize.y;
}

float lobe(float rough, float nl, float nv, float nh) {
  float a2 = rough * rough * rough * rough + 1e-4;
  float den = nh * nh * (a2 - 1.0) + 1.0;
  float k = (rough + 1.0) * (rough + 1.0) * 0.125;
  return (a2 * nl) / (4.0 * den * den * (nl * (1.0 - k) + k) * (nv * (1.0 - k) + k));
}

#ifdef WALL
float lump(vec3 p) {
  vec3 c = floor(p);
  vec3 f = p - c;
  f = f * f * (3.0 - 2.0 * f);
  ivec3 i = ivec3(c);
  #define NODE(a, b, c) node(i.x + a + 57 * (i.z + c), i.y + b)
  return mix(mix(mix(NODE(0, 0, 0), NODE(1, 0, 0), f.x), mix(NODE(0, 1, 0), NODE(1, 1, 0), f.x), f.y),
             mix(mix(NODE(0, 0, 1), NODE(1, 0, 1), f.x), mix(NODE(0, 1, 1), NODE(1, 1, 1), f.x), f.y), f.z);
}
vec3 bumps(vec3 p) {
  const float e = 0.35;
  return vec3(lump(p + vec3(e, 0, 0)) - lump(p - vec3(e, 0, 0)), lump(p + vec3(0, e, 0)) - lump(p - vec3(0, e, 0)), lump(p + vec3(0, 0, e)) - lump(p - vec3(0, 0, e)));
}
#endif

void main() {
  vec2 uv = (vAt.xy - uCorner) / uMm;
#ifdef WALL
  vec3 n = normalize(vOut);
  float uneven = 0.12 + 0.88 * vBroken;
  n = normalize(n - uneven * (0.34 * bumps(vAt / (uMm * 17.0)) + 0.26 * bumps(vAt / (uMm * 6.0)) + 0.16 * bumps(vAt / (uMm * 2.5))));
  if (dot(normalize(vOut), uView) < 0.0) discard;
  // Its colour is that of the rim, looked up here and there so that it does not run down in streaks.
  vec3 stray = vec3(lump(vAt / (uMm * 21.0)), lump(vAt.yzx / (uMm * 21.0)), lump(vAt.zxy / (uMm * 4.0)));
  uv = (vRim.xy - uCorner) / uMm;
  vec2 out_ = normalize(vOut.xy + 1e-5);
  vec2 skin = (uv - out_ * (4.0 + 1.5 * stray.y) + vec2(-out_.y, out_.x) * stray.x * 14.0) / uSize;
  float blur = uDetail + 1.0;
  vec4 coat = textureLod(uColour, skin, blur);
  if (coat.a < 0.5) coat = textureLod(uColour, skin, blur = uDetail + 3.0);
  vec4 stuff = textureLod(uStuff, skin, blur);
  if (coat.a < 0.004) discard;
  coat.rgb *= 1.0 + 0.12 * stray.z;
  float cover = 1.0;
  // The way to the lamp starts well outside: the rim above does not shade its own side.
  uv += out_ * 7.0;
#else
  vec4 coat = texture(uColour, uv / uSize);
  vec4 stuff = texture(uStuff, uv / uSize);
  if (coat.a < 0.004) discard;
  float cover = coat.a;
#endif
  vec3 base = coat.rgb / coat.a;
  float rough = stuff.r / coat.a;
  float sky = stuff.g / coat.a;
  float metal = stuff.b / coat.a;
  float f0 = uOptics.x * (1.0 - metal);
  if (uMode == 1) {
    base = vec3(${num(COAT.scatter)});
    rough = ${num(COAT.rough)};
    metal = 0.0;
    f0 = ${num(COAT.shine)};
  } else if (uMode == 3) {
    base = vec3((0.2 + 0.5 * sqrt(dot(base, vec3(0.21, 0.72, 0.07)))) * (1.0 - 0.95 * stuff.a / coat.a));
    f0 = 0.0;
  }

#ifdef WALL
  float z = vAt.z;
  sky = 0.5 * (1.0 - 0.75 * vRim.z);
#else
  vec2 slope = textureLod(uSlope, uv / uSize, uDetail).rg;
  vec3 n = normalize(vec3(-slope, 1.0));
  float z = high(uv, uBase);
#endif

  if (uMode == 2) {
    float s = 0.0;
    vec2 d = vec2(uAround.x, -uAround.x);
    vec4 how = vec4(0.0, uAround.y, 1.0 / uSize);
    s += high(uv + d.xx, how) + high(uv + d.xy, how) + high(uv + d.yx, how) + high(uv + d.yy, how);
    float m = textureLod(uColour, (uv + d.xx) / uSize, uAround.y).a + textureLod(uColour, (uv + d.xy) / uSize, uAround.y).a
            + textureLod(uColour, (uv + d.yx) / uSize, uAround.y).a + textureLod(uColour, (uv + d.yy) / uSize, uAround.y).a;
    float grey = clamp(${num(HEIGHT_GREY)} + ${num(HEIGHT_GAIN)} * (z - s / max(m, 1e-3)) / uAround.z, 0.0, 1.0);
    oColour = vec4(vec3(cover * (grey + grain())), cover);
    return;
  }

  vec3 way = uLamp - vec3(vAt.xy, z);
  float flatWay = max(1e-6, length(way.xy));
  float dist = length(way);
  float fall = (uBright.y * uBright.y) / (dist * dist);
  vec2 h = way.xy / flatWay;
  float tn = way.z / flatWay;
  vec3 l = way / dist;

  // Horizon towards the lamp.
  float horizon = -1e9;
  float soft = SOFT * (1.0 + tn * tn);
  for (int s = 0; s < STEPS; s++) {
    float t = uAhead[s].x;
    float run = t * uMm;
    if (z + run * (tn - soft) > uBright.z) break;
    vec2 q = uv + h * t;
    if (outside(q)) break;
    float g = (high(q, uAhead[s]) - z) / run;
    if (g > horizon) {
      horizon = g;
      if (horizon > tn + soft) break;
    }
  }
  float a = clamp((tn - horizon) / (2.0 * soft) + 0.5, 0.0, 1.0);
  float vis = a * a * (3.0 - 2.0 * a);

  float nl = dot(n, l);
  float nv = max(0.05, dot(n, uView));
  float E1 = uBright.x * fall * vis;
  float diff = 0.0;
  float spec = 0.0;
  float rim = 0.0;
  if (nl > 0.0 && vis > 0.0) {
    float lv = dot(l, uView);
    float s = lv - nl * nv;
    float t = s > 0.0 ? max(nl, nv) : 1.0;
    float sg = uOptics.y;
    diff = (nl * (1.0 + (0.6 * sg * s) / t)) / (1.0 + 0.29 * sg);
    vec3 half_ = normalize(l + uView);
    float nh = max(0.0, dot(n, half_));
    spec = lobe(rough, nl, nv, nh);
    if (metal > 0.0) spec = 0.55 * spec + 0.45 * lobe(min(1.0, rough + 0.32), nl, nv, nh);
    float w = 1.0 - max(0.0, dot(half_, uView));
    rim = w * w * w * w * w;
  }
  float glow = uOptics.z;
  if (glow > 0.0) diff += glow * (max(0.0, nl + 0.45) * 0.55 * (0.35 + 0.65 * vis) - diff * vis * 0.6);

  // Light thrown back by a wall that faces the lamp, onto what lies in its shadow.
  float bounce = 0.0;
#ifdef FACE
  if (vis < 1.0 || nl < 0.2) {
    float wall = 0.0;
    for (int s = 0; s < 4; s++) {
      vec2 q = uv - h * uBehind[s].x;
      if (outside(q)) break;
      wall = max(wall, (high(q, uBehind[s]) - z) / (uBehind[s].x * uMm));
    }
    float facing = 0.35 + 0.65 * max(0.0, -dot(n.xy, h));
    bounce = uBright.x * fall * ${num(BOUNCE)} * facing * (wall / sqrt(1.0 + wall * wall)) * (1.0 - diff * vis);
  }
#endif
  float amb = ${num(ROOM_LEVEL)} * sky * (0.6 + 0.4 * n.z) * sqrt(uBright.x) * (1.0 + ${num(METAL_ROOM)} * metal);
  float lit = (glow > 0.0 ? uBright.x * fall : E1) * diff * (1.0 - metal);
  vec3 f = f0 + base * metal;
  f += (1.0 - f) * rim;
  vec3 light = cover * (base * (LAMP * (lit + bounce * base) + ROOM * amb) + LAMP * E1 * spec * f);
  oColour = vec4(film(light) + cover * grain(), cover);
}
`;
