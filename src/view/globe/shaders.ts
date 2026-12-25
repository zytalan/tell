/** Programs for the graphics card. Colours arrive as sRGB and stay so: this is ink on paper, not light. */

const HEAD = `#version 300 es
precision highp float;
precision highp int;
`;

/** Turns a point of the unit sphere so that x is right, y up and z towards the reader; then pixels from the lower left. */
const EYE = `
uniform mat3 uTurn;
uniform vec2 uSize;
uniform vec2 uCentre;
uniform float uScale;
vec4 onPage(vec2 px, float z) { return vec4(px / uSize * 2.0 - 1.0, z, 1.0); }
`;

export const SPHERE_VERTEX = `${HEAD}
void main() {
  vec2 p = vec2(gl_VertexID == 1 ? 3.0 : -1.0, gl_VertexID == 2 ? 3.0 : -1.0);
  gl_Position = vec4(p, 0.0, 1.0);
}`;

/** The sea with its net of degrees, and the rim of the globe. */
export const SPHERE_FRAGMENT = `${HEAD}${EYE}
uniform vec3 uSea;
uniform vec3 uInk;
uniform float uStep;
uniform float uNet;
uniform float uDot;
out vec4 colour;
float line(float v, float width) {
  float w = fwidth(v);
  float d = abs(v - round(v)) / max(w, 1e-6);
  return w > 0.5 ? 0.0 : clamp(width * 0.5 + 0.5 - d, 0.0, 1.0);
}
void main() {
  vec2 q = (gl_FragCoord.xy - uCentre) / uScale;
  float r = length(q);
  float out_ = (r - 1.0) * uScale / uDot;
  float rim = clamp(1.05 - abs(out_ - 0.4), 0.0, 1.0);
  float outer = clamp(0.62 - abs(out_ - 4.2), 0.0, 1.0) * 0.75;
  if (r >= 1.0) {
    colour = vec4(uInk, max(rim, outer));
    return;
  }
  vec3 p = vec3(q, sqrt(max(0.0, 1.0 - r * r))) * uTurn;
  float lat = degrees(asin(clamp(p.z, -1.0, 1.0)));
  float lon = degrees(atan(p.y, p.x));
  // Meridians would run together at the poles: every second one stops at 60 degrees, most of them at 80.
  float wide = abs(lat) > 80.0 ? 90.0 : abs(lat) > 60.0 ? uStep * 2.0 : uStep;
  float net = max(line(lat / uStep, uDot), 0.0);
  // The far side of the date line is one step away; the derivative there is not.
  float lw = length(vec2(dFdx(q.x), dFdy(q.y))) / max(0.02, sqrt(max(0.0, 1.0 - p.z * p.z)));
  float m = abs(lon / wide - round(lon / wide)) * wide;
  vec3 dx = dFdx(p);
  vec3 dy = dFdy(p);
  vec3 east = normalize(vec3(-p.y, p.x, 1e-6));
  float per = degrees(length(vec2(dot(dx, east), dot(dy, east)))) / max(0.01, length(p.xy));
  net = max(net, clamp(uDot * 0.5 + 0.5 - m / max(per, 1e-6), 0.0, 1.0));
  colour = vec4(mix(uSea, uInk, max(net * uNet * smoothstep(0.0, 0.25, 1.0 - r), rim)), 1.0);
}`;

/** Land: one flat tone, which also marks where strokes may be drawn. */
export const LAND_VERTEX = `${HEAD}${EYE}
layout(location = 0) in vec3 aPoint;
uniform vec4 uCap;
uniform float uSide;
out float vIn;
void main() {
  vec3 p = uTurn * aPoint;
  vIn = min(p.z, (dot(aPoint, uCap.xyz) - uCap.w) * uSide);
  gl_Position = onPage(uCentre + p.xy * uScale, 0.0);
}`;
export const LAND_FRAGMENT = `${HEAD}
uniform vec3 uTone;
in float vIn;
out vec4 colour;
void main() {
  if (vIn < 0.0) discard;
  colour = vec4(uTone, 1.0);
}`;

/** Pieces of lines with a width at each end, in pixels of the page. */
export const LINE_VERTEX = `${HEAD}${EYE}
layout(location = 0) in vec4 aFrom;
layout(location = 1) in vec4 aTo;
uniform vec4 uCap;
uniform float uSide;
uniform float uFixed;
uniform float uTimes;
uniform float uRound;
uniform float uDot;
out float vAcross;
out float vAlong;
flat out float vLong;
out float vHalf;
out float vFront;
void main() {
  vec3 a = uTurn * aFrom.xyz;
  vec3 b = uTurn * aTo.xyz;
  vec3 mid = (aFrom.xyz + aTo.xyz) * 0.5;
  if (max(a.z, b.z) < 0.0 || (dot(mid, uCap.xyz) - uCap.w) * uSide < 0.0) {
    gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    return;
  }
  vec2 p = uCentre + a.xy * uScale;
  vec2 q = uCentre + b.xy * uScale;
  vec2 d = q - p;
  float l = length(d);
  d = l < 1e-4 ? vec2(1.0, 0.0) : d / l;
  float end = float(gl_VertexID & 1);
  float side = float(gl_VertexID >> 1) * 2.0 - 1.0;
  float ha = 0.5 * uDot * (uFixed > 0.0 ? uFixed : aFrom.w * uTimes);
  float hb = 0.5 * uDot * (uFixed > 0.0 ? uFixed : aTo.w * uTimes);
  float reach = max(ha, hb) + 1.0;
  float beyond = uRound > 0.0 ? reach : 0.0;
  vec2 at = mix(p - d * beyond, q + d * beyond, end) + vec2(-d.y, d.x) * side * reach;
  vAcross = side * reach;
  vAlong = mix(-beyond, l + beyond, end);
  vLong = l;
  vHalf = mix(ha, hb, end);
  vFront = mix(a.z, b.z, end);
  gl_Position = onPage(at, 0.0);
}`;
export const LINE_FRAGMENT = `${HEAD}
uniform vec4 uColour;
uniform float uFade;
in float vAcross;
in float vAlong;
flat in float vLong;
in float vHalf;
in float vFront;
out vec4 colour;
void main() {
  float past = max(0.0, max(-vAlong, vAlong - vLong));
  float d = length(vec2(vAcross, past));
  // Lines thinner than a pixel become paler instead.
  float h = max(vHalf, 0.5);
  float a = clamp(h + 0.5 - d, 0.0, 1.0) * min(1.0, vHalf * 2.0);
  // Towards the rim the ground is seen from the side, and strokes would run into each other.
  a *= smoothstep(0.0, uFade, vFront + 0.004);
  if (a < 0.004) discard;
  colour = vec4(uColour.rgb, uColour.a * a);
}`;

/** The triangles between the cells: colour washes and borders, from numbers that stand in textures cell by cell. */
export const WASH_VERTEX = `${HEAD}${EYE}
layout(location = 0) in vec3 aPoint;
layout(location = 1) in uvec3 aCells;
flat out uvec3 vCells;
out vec3 vShare;
out vec3 vPoint;
out float vFront;
void main() {
  vec3 p = uTurn * aPoint;
  int k = gl_VertexID % 3;
  vShare = vec3(k == 0, k == 1, k == 2);
  vCells = aCells;
  vPoint = aPoint;
  vFront = p.z;
  gl_Position = onPage(uCentre + p.xy * uScale, 0.0);
}`;
export const WASH_FRAGMENT = `${HEAD}
uniform highp isampler2D uLabels;
uniform sampler2D uTints;
uniform highp isampler2D uGroups;
uniform float uDot;
uniform float uScale;
uniform float uPass;
uniform float uWash;
uniform float uBand;
uniform float uLine;
uniform float uGroupLine;
uniform float uStates;
uniform int uChosen;
uniform vec3 uInk;
uniform vec3 uPaper;
uniform vec3 uAccent;
flat in uvec3 vCells;
in vec3 vShare;
in vec3 vPoint;
in float vFront;
out vec4 colour;

ivec4 about(uint cell) { return texelFetch(uLabels, ivec2(int(cell & 255u), int(cell >> 8)), 0); }

float hash(vec3 p) {
  uvec3 q = uvec3(ivec3(p) + 32768) * uvec3(1597334677u, 3812015801u, 2798796415u);
  uint n = (q.x ^ q.y ^ q.z) * 1597334677u;
  n ^= n >> 15;
  return float(n & 0xffffu) / 65535.0;
}
float noise(vec3 p) {
  vec3 i = floor(p);
  vec3 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(hash(i), hash(i + vec3(1, 0, 0)), f.x), mix(hash(i + vec3(0, 1, 0)), hash(i + vec3(1, 1, 0)), f.x), f.y),
             mix(mix(hash(i + vec3(0, 0, 1)), hash(i + vec3(1, 0, 1)), f.x), mix(hash(i + vec3(0, 1, 1)), hash(i + vec3(1, 1, 1)), f.x), f.y), f.z) * 2.0 - 1.0;
}

/** Which of the three labels holds the ground here, and how many pixels it is to the next one. */
void holder(ivec3 l, vec3 b, out int mine, out int other, out float away) {
  vec3 w = vec3(b.x + (l.y == l.x ? b.y : 0.0) + (l.z == l.x ? b.z : 0.0),
                b.y + (l.x == l.y ? b.x : 0.0) + (l.z == l.y ? b.z : 0.0),
                b.z + (l.x == l.z ? b.x : 0.0) + (l.y == l.z ? b.y : 0.0));
  int k = w.x >= w.y && w.x >= w.z ? 0 : w.y >= w.z ? 1 : 2;
  mine = l[k];
  other = mine;
  float top = w[k];
  float next = -1.0;
  vec3 same = vec3(l.x == mine, l.y == mine, l.z == mine);
  vec3 theirs = vec3(0.0);
  for (int i = 0; i < 3; i++)
    if (l[i] != mine && w[i] > next) {
      next = w[i];
      other = l[i];
      theirs = vec3(l.x == l[i], l.y == l[i], l.z == l[i]);
    }
  vec3 s = same - theirs;
  vec2 g = vec2(dot(s, dFdx(b)), dot(s, dFdy(b)));
  away = next < 0.0 ? 1e4 : (top - next) / max(length(g), 1e-6);
}

void main() {
  if (vFront < 0.0) discard;
  ivec4 a = about(vCells.x);
  ivec4 b = about(vCells.y);
  ivec4 c = about(vCells.z);
  ivec3 l = ivec3(a.x, b.x, c.x);
  ivec3 s = ivec3(a.y, b.y, c.y);
  bool plain = l.x == l.y && l.y == l.z;
  bool quiet = s.x == s.y && s.y == s.z;
  if (uPass > 0.5 && quiet) discard;
  vec3 share = vShare;
  if (!(plain && quiet)) {
    // Borders waver a little, each cell pulling with a strength of its own that depends on the place only, so that
    // neighbouring triangles agree.
    vec3 q = vPoint * 95.0;
    vec3 pull = vec3(noise(q + float(vCells.x % 97u) * 5.3), noise(q + float(vCells.y % 97u) * 5.3), noise(q + float(vCells.z % 97u) * 5.3));
    share = vShare * exp(pull * 0.85);
    share /= share.x + share.y + share.z;
  }
  float edge = smoothstep(0.0, 0.12, vFront);
  if (uPass > 0.5) {
    int mine;
    int other;
    float away;
    holder(s, share, mine, other, away);
    // Dashes: one to a triangle on the small map, more as it grows; they run along the line between its two ends.
    int odd = s.x == s.y ? 2 : s.x == s.z ? 1 : 0;
    float u = odd == 2 ? vShare.x : odd == 1 ? vShare.z : vShare.y;
    float v = odd == 2 ? vShare.y : odd == 1 ? vShare.x : vShare.z;
    float along = u / max(u + v, 1e-4);
    float many = max(1.0, exp2(floor(log2(uScale * 0.0105 / (7.0 * uDot)) + 0.5)));
    float dash = s.x != s.y && s.y != s.z && s.x != s.z ? 1.0 : step(abs(fract(along * many) - 0.5), 0.31);
    float w = 1.25 * uDot;
    float ink = clamp(w * 0.5 + 0.5 - away, 0.0, 1.0) * dash;
    colour = vec4(uInk, ink * uStates * edge);
    if (colour.a < 0.01) discard;
    return;
  }
  int mine;
  int other;
  float away;
  holder(l, share, mine, other, away);
  vec4 tint = mine < 0 ? vec4(0.0) : texelFetch(uTints, ivec2(mine & 255, mine >> 8), 0);
  float band = exp(-away / (3.4 * uDot)) * step(away, 1e3);
  float wash = mine < 0 ? 0.0 : tint.a * (uWash + uBand * band);
  bool chosen = uChosen >= 0 && mine == uChosen;
  if (chosen) wash = min(0.85, wash * 1.9 + 0.12);
  vec3 col = tint.rgb;
  float alpha = wash;
  float pale = clamp(0.5 * uDot * 0.9 + 0.5 - away, 0.0, 1.0);
  bool kin = mine >= 0 && other >= 0 && texelFetch(uGroups, ivec2(mine & 255, mine >> 8), 0).x == texelFetch(uGroups, ivec2(other & 255, other >> 8), 0).x;
  float rule = pale * (kin ? uLine : uGroupLine);
  vec3 pen = uInk;
  if (uChosen >= 0 && (mine == uChosen || other == uChosen)) {
    rule = clamp(0.85 * uDot + 0.5 - away, 0.0, 1.0);
    pen = uAccent;
  }
  col = mix(col, pen, rule / max(1e-4, rule + alpha * (1.0 - rule)));
  alpha = rule + alpha * (1.0 - rule);
  colour = vec4(col, alpha * edge);
  if (colour.a < 0.004) discard;
}`;
