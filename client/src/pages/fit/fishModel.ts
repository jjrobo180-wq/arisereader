// Water's fish, made in code (the owner, Jan 2, 2027: "fish looks fake ... movement of the fish looks fake"). The old
// pets were low-poly game models with flat faces and a canned wiggle. These are built from each species' real shape:
//  - a smooth body lofted from a side profile and cross-sections (a deep oval for the clownfish and blue tang, a
//    torpedo for the snapper and shark), with its colors and markings painted by the shader (the clownfish's three
//    white bands edged in black, the tang's black palette and yellow tail), fine scales that catch the light, a lighter
//    belly and darker back (countershading), a mouth line and gill cover, and a hint of iridescence at grazing angles;
//  - thin see-through fins with fin rays, darker margins and light shining through them: dorsal, anal, tail, and
//    pectoral and pelvic fins that scull;
//  - eyes with a black pupil, a colored iris, and a wet cornea that catches the light;
//  - all bent every frame by the same travelling wave as fishSwim.ts spineOffset (head nearly still, tail most), curved
//    into turns, the fins trailing the body and fluttering;
//  - lit from above by the sun through the water, with the water's moving caustic light on the back, a blue-green rim
//    from the water around it, and colors fading into blue with depth (red goes first, as in real water).
// No textures and no downloads: everything is geometry and shader math.
import * as THREE from "three";

export type FishSpecies = "clownfish" | "bluetang" | "snapper" | "shark";
export const PROCEDURAL_FISH: readonly string[] = ["clownfish", "bluetang", "snapper", "shark"];

type FinKind = 1 | 2 | 3 | 4 | 5; // dorsal, anal, tail, pectoral, pelvic
type Spec = {
  id: number;
  /** Body: half-height, half-width, how blunt the head is (lower = blunter), how it tapers to the tail, the peduncle's
   *  share of the height, where the body ends (x), belly vs back. */
  H: number; W: number; head: number; taper: number; ped: number; end: number; belly: number;
  eye: { t: number; y: number; r: number };
  dorsal: [number, number, number, (u: number) => number, number][];
  anal: [number, number, number, (u: number) => number, number][];
  tail: { len: number; spread: number; shape: "round" | "fork" | "lunate" | "shark" };
  pect: { t: number; y: number; len: number; wide: number };
  pelvic: { t: number; len: number } | null;
};

const rounded = (p = 0.8) => (u: number) => Math.pow(Math.sin(Math.PI * Math.min(1, Math.max(0, u))), p);
const SPECS: Record<FishSpecies, Spec> = {
  clownfish: {
    id: 0, H: 0.185, W: 0.072, head: 0.66, taper: 1.2, ped: 0.4, end: -0.25, belly: 0.04,
    eye: { t: 0.13, y: 0.042, r: 0.034 },
    dorsal: [
      [0.27, 0.52, 0.06, (u) => (0.55 + 0.45 * Math.sin(Math.PI * Math.min(1, u * 1.2))) * (1 - 0.1 * Math.pow(Math.abs(Math.sin(u * Math.PI * 5)), 4)), 0.3],
      [0.5, 0.88, 0.115, (u) => Math.pow(Math.sin(Math.PI * Math.min(1, 0.15 + u * 0.85)), 0.6), 0.35],
    ],
    anal: [[0.6, 0.88, 0.1, rounded(0.6), 0.35]],
    tail: { len: 0.25, spread: 0.17, shape: "round" },
    pect: { t: 0.3, y: -0.035, len: 0.12, wide: 0.07 },
    pelvic: { t: 0.35, len: 0.075 },
  },
  bluetang: {
    id: 1, H: 0.22, W: 0.07, head: 0.55, taper: 0.78, ped: 0.22, end: -0.26, belly: 0.0,
    eye: { t: 0.15, y: 0.08, r: 0.03 },
    dorsal: [[0.2, 0.88, 0.055, (u) => Math.pow(Math.sin(Math.PI * Math.min(1, 0.08 + u * 0.92)), 0.35), 0.3]],
    anal: [[0.44, 0.88, 0.05, (u) => Math.pow(Math.sin(Math.PI * Math.min(1, 0.08 + u * 0.92)), 0.35), 0.3]],
    tail: { len: 0.25, spread: 0.2, shape: "lunate" },
    pect: { t: 0.3, y: 0.0, len: 0.14, wide: 0.06 },
    pelvic: { t: 0.32, len: 0.07 },
  },
  snapper: {
    id: 2, H: 0.15, W: 0.075, head: 0.62, taper: 1.0, ped: 0.26, end: -0.27, belly: 0.04,
    eye: { t: 0.13, y: 0.05, r: 0.03 },
    dorsal: [
      [0.27, 0.56, 0.075, (u) => (0.5 + 0.5 * Math.sin(Math.PI * Math.min(1, u * 1.4))) * (1 - 0.1 * Math.pow(Math.abs(Math.sin(u * Math.PI * 6)), 4)), 0.35],
      [0.55, 0.8, 0.06, rounded(0.7), 0.35],
    ],
    anal: [[0.62, 0.8, 0.07, rounded(0.6), 0.4]],
    tail: { len: 0.24, spread: 0.18, shape: "fork" },
    pect: { t: 0.27, y: -0.02, len: 0.15, wide: 0.05 },
    pelvic: { t: 0.32, len: 0.08 },
  },
  shark: {
    id: 3, H: 0.085, W: 0.085, head: 0.72, taper: 1.15, ped: 0.34, end: -0.3, belly: 0.1,
    eye: { t: 0.11, y: 0.025, r: 0.013 },
    dorsal: [[0.35, 0.53, 0.14, (u) => Math.min(1, u * 1.6) * Math.pow(1 - u, 0.25), 0.9], [0.76, 0.81, 0.04, rounded(0.8), 0.6]],
    anal: [[0.74, 0.79, 0.035, rounded(0.8), 0.6]],
    tail: { len: 0.22, spread: 0.2, shape: "shark" },
    pect: { t: 0.27, y: -0.04, len: 0.2, wide: 0.07 },
    pelvic: { t: 0.6, len: 0.05 },
  },
};

/* ───────────── the body's shape ───────────── */

function profile(sp: Spec, t: number) {
  // t: 0 at the nose, 1 at the end of the body (the peduncle)
  const a = sp.head, b = sp.taper;
  const peak = a / (a + b);
  const norm = Math.pow(peak, a) * Math.pow(1 - peak, b);
  const f = (Math.pow(Math.max(t, 0), a) * Math.pow(Math.max(1 - t, 0), b)) / norm;
  const ped = sp.ped * smooth(0.4, 1, t);
  const h = sp.H * (f + ped * (1 - Math.min(1, f)));
  const w = sp.W * Math.pow(Math.max(f, 0), 0.75) * (1 - 0.35 * smooth(0.55, 1, t)) + sp.W * 0.18 * smooth(0.7, 1, t);
  return { h, w };
}
function smooth(e0: number, e1: number, x: number) { const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0))); return t * t * (3 - 2 * t); }
const xAt = (sp: Spec, t: number) => 0.5 - t * (0.5 - sp.end);
const tAt = (sp: Spec, x: number) => (0.5 - x) / (0.5 - sp.end);
function topAt(sp: Spec, t: number) { return profile(sp, t).h; }
function botAt(sp: Spec, t: number) { const { h } = profile(sp, t); return -h * (1 + sp.belly); }

type Arrays = { pos: number[]; nrm: number[]; s: number[]; pat: number[]; fin: number[]; base: number[]; idx: number[] };
const arrays = (): Arrays => ({ pos: [], nrm: [], s: [], pat: [], fin: [], base: [], idx: [] });

function geometryOf(a: Arrays, normals: boolean) {
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(a.pos, 3));
  g.setAttribute("aPat", new THREE.Float32BufferAttribute(a.pat, 2));
  g.setAttribute("aFin", new THREE.Float32BufferAttribute(a.fin, 3));
  g.setAttribute("aBase", new THREE.Float32BufferAttribute(a.base, 3));
  g.setIndex(a.idx);
  if (normals) g.computeVertexNormals(); else g.setAttribute("normal", new THREE.Float32BufferAttribute(a.nrm, 3));
  g.computeBoundingSphere();
  return g;
}

function bodyGeometry(sp: Spec) {
  const a = arrays();
  const NS = 56, NR = 36;
  for (let i = 0; i <= NS; i++) {
    const t = Math.pow(i / NS, 1.25);
    const x = xAt(sp, t);
    const { h, w } = profile(sp, t);
    for (let j = 0; j <= NR; j++) {
      // the seam runs along the top of the back, where the dorsal fin hides it
      const th = Math.PI / 2 + (j / NR) * Math.PI * 2;
      const sn = Math.sin(th), cs = Math.cos(th);
      const y = sn > 0 ? h * sn : h * (1 + sp.belly) * sn * (1 - 0.15 * cs * cs);
      const z = w * Math.sign(cs) * Math.pow(Math.abs(cs), 0.85);
      a.pos.push(x, y, z);
      a.pat.push(t, sn);
      a.fin.push(0, 0, 0);
      a.base.push(0, 0, 0);
    }
  }
  for (let i = 0; i < NS; i++) for (let j = 0; j < NR; j++) {
    const k = i * (NR + 1) + j, k2 = k + NR + 1;
    a.idx.push(k, k2, k + 1, k + 1, k2, k2 + 1);
  }
  const g = geometryOf(a, true);
  // the seam's two copies share one normal, so the back is smooth
  const n = g.getAttribute("normal") as THREE.BufferAttribute;
  for (let i = 0; i <= NS; i++) {
    const k = i * (NR + 1), k2 = k + NR;
    const x = n.getX(k) + n.getX(k2), y = n.getY(k) + n.getY(k2), z = n.getZ(k) + n.getZ(k2);
    const l = Math.hypot(x, y, z) || 1;
    n.setXYZ(k, x / l, y / l, z / l); n.setXYZ(k2, x / l, y / l, z / l);
  }
  // the very tip of the nose faces forward
  for (let j = 0; j <= NR; j++) n.setXYZ(j, 1, 0, 0);
  return g;
}

/** A fin as a grid: u along its base, v from the base (0) out to its edge (1). */
function finGrid(a: Arrays, kind: FinKind, NU: number, NV: number, at: (u: number, v: number) => [number, number, number], base: [number, number, number] | null, normal: [number, number, number]) {
  const start = a.pos.length / 3;
  for (let i = 0; i <= NU; i++) for (let j = 0; j <= NV; j++) {
    const u = i / NU, v = j / NV;
    const p = at(u, v);
    a.pos.push(p[0], p[1], p[2]);
    a.nrm.push(normal[0], normal[1], normal[2]);
    a.pat.push(u, v);
    a.fin.push(kind, v, u);
    if (base) a.base.push(base[0], base[1], base[2]); else a.base.push(0, 0, 0);
  }
  for (let i = 0; i < NU; i++) for (let j = 0; j < NV; j++) {
    const k = start + i * (NV + 1) + j, k2 = k + NV + 1;
    a.idx.push(k, k2, k + 1, k + 1, k2, k2 + 1);
  }
}

function finsGeometry(sp: Spec) {
  const a = arrays();
  // dorsal and anal fins: rooted along the back or the belly, swept back
  for (const [t0, t1, height, shape, sweep] of sp.dorsal) {
    finGrid(a, 1, 28, 6, (u, v) => {
      const t = t0 + (t1 - t0) * u, x = xAt(sp, t), y0 = topAt(sp, t) - 0.004;
      const e = height * shape(u);
      return [x - v * e * sweep, y0 + v * e, 0];
    }, null, [0, 0, 1]);
  }
  for (const [t0, t1, height, shape, sweep] of sp.anal) {
    finGrid(a, 2, 20, 6, (u, v) => {
      const t = t0 + (t1 - t0) * u, x = xAt(sp, t), y0 = botAt(sp, t) + 0.004;
      const e = height * shape(u);
      return [x - v * e * sweep, y0 - v * e, 0];
    }, null, [0, 0, 1]);
  }
  // the tail: rooted on the peduncle, fanning back
  {
    const { h } = profile(sp, 0.985);
    const x0 = xAt(sp, 0.97), L = sp.tail.len, S = sp.tail.spread, shape = sp.tail.shape;
    finGrid(a, 3, 24, 8, (u, v) => {
      const yb = (u - 0.5) * 2 * h * 0.92;
      const c = (u - 0.5) * 2; // -1 bottom … 1 top
      let ex = -L, ey = c * S;
      if (shape === "round") { ex = -L * (0.82 + 0.18 * Math.cos(c * 1.2)); ey = c * S * 0.95; }
      if (shape === "fork") { ex = -L * (0.55 + 0.45 * Math.pow(Math.abs(c), 0.8)); ey = c * S * (0.7 + 0.3 * Math.abs(c)); }
      if (shape === "lunate") { ex = -L * (0.78 + 0.22 * Math.pow(Math.abs(c), 1.5)); ey = c * S; }
      if (shape === "shark") { const up = c > 0; ex = -L * (up ? 0.55 + 0.75 * c : 0.5 + 0.2 * -c); ey = up ? c * S * 1.2 : c * S * 0.75; }
      const vv = shape === "shark" ? v : Math.pow(v, 0.95);
      return [x0 + (ex) * vv, yb + (ey - yb) * vv, 0];
    }, null, [0, 0, 1]);
  }
  // pectoral fins, one each side, rooted behind the gill cover; they scull (the shader turns them about their root)
  for (const side of [1, -1]) {
    const t = sp.pect.t, x0 = xAt(sp, t), { w } = profile(sp, t);
    const base: [number, number, number] = [x0, sp.pect.y, side * w * 0.92];
    finGrid(a, 4, 10, 6, (u, v) => {
      const c = (u - 0.5) * 2;
      const len = sp.pect.len * (0.7 + 0.3 * Math.cos(c * 1.5));
      const vv = Math.pow(v, 0.8);
      return [x0 - vv * len, sp.pect.y + c * sp.pect.wide * (0.12 + 0.88 * vv) - vv * len * 0.3, side * (w * 0.92 + vv * len * 0.25)];
    }, base, [0, 0, side]);
  }
  if (sp.pelvic) {
    for (const side of [1, -1]) {
      const t = sp.pelvic.t, x0 = xAt(sp, t), y0 = botAt(sp, t) * 0.88, { w } = profile(sp, t);
      const base: [number, number, number] = [x0, y0, side * w * 0.35];
      finGrid(a, 5, 6, 5, (u, v) => {
        const c = (u - 0.5) * 2;
        return [x0 - v * sp.pelvic!.len * (0.9 + 0.1 * c) - 0.01 * c, y0 - v * sp.pelvic!.len * 0.55 + c * 0.012 * v, side * (w * 0.35 + v * 0.02)];
      }, base, [0, 0, side]);
    }
  }
  return geometryOf(a, false);
}

function eyeGeometry(sp: Spec) {
  const a = arrays();
  const { t, y, r } = sp.eye;
  const x = xAt(sp, t);
  const { w } = profile(sp, t);
  const NU = 20, NV = 14;
  for (const side of [1, -1]) {
    const start = a.pos.length / 3;
    const cz = side * (w * 0.93 - r * 0.25);
    for (let i = 0; i <= NV; i++) for (let j = 0; j <= NU; j++) {
      const th = (i / NV) * Math.PI, ph = (j / NU) * Math.PI * 2;
      // a unit sphere with its pole pointing out of the head
      const lx = Math.sin(th) * Math.cos(ph), ly = Math.sin(th) * Math.sin(ph), lz = Math.cos(th);
      a.pos.push(x + lx * r, y + ly * r, cz + side * lz * r * 0.55);
      a.nrm.push(lx, ly, side * lz * 1.6);
      a.pat.push(th, side);
      a.fin.push(0, 0, 0);
      a.base.push(lx, ly, lz);
    }
    for (let i = 0; i < NV; i++) for (let j = 0; j < NU; j++) {
      const k = start + i * (NU + 1) + j, k2 = k + NU + 1;
      if (side > 0) a.idx.push(k, k2, k + 1, k + 1, k2, k2 + 1); else a.idx.push(k, k + 1, k2, k + 1, k2 + 1, k2);
    }
  }
  const g = geometryOf(a, false);
  const n = g.getAttribute("normal") as THREE.BufferAttribute;
  for (let i = 0; i < n.count; i++) { const v = new THREE.Vector3(n.getX(i), n.getY(i), n.getZ(i)).normalize(); n.setXYZ(i, v.x, v.y, v.z); }
  return g;
}

/* ───────────── shaders ───────────── */

/** Uniforms every fish (and the toys' water tint) share with the scene. */
export type FishShared = {
  uCaustT: THREE.IUniform<number>; uSurfY: THREE.IUniform<number>; uNight: THREE.IUniform<number>;
  uLight: THREE.IUniform<THREE.Vector3>; uShallow: THREE.IUniform<THREE.Color>; uDeep: THREE.IUniform<THREE.Color>;
};

const DEFORM = /* glsl */`
uniform float uAmp; uniform float uPhase; uniform float uBend; uniform float uFin; uniform float uScull; uniform float uTime;
attribute vec2 aPat; attribute vec3 aFin; attribute vec3 aBase;
varying vec3 vWorld; varying vec3 vN; varying vec2 vPat; varying vec3 vFin; varying vec3 vLocal; varying vec3 vBase;
vec3 deform(vec3 p, inout vec3 n) {
  float kind = aFin.x, flex = aFin.y;
  // pectoral and pelvic fins scull: they swing open and shut about their root
  if (kind > 3.5) {
    vec3 l = p - aBase;
    float side = sign(aBase.z + 1e-5);
    float open = kind > 4.5 ? 0.18 + 0.22 * uScull * sin(uFin + 1.7) : 0.25 + 0.55 * uScull * (0.5 + 0.5 * sin(uFin));
    float phi = open * side;
    float c = cos(phi), sn = sin(phi);
    vec3 r = vec3(c * l.x + sn * l.z, l.y, -sn * l.x + c * l.z);
    // a little twist along the fin, so it feathers
    r.y += sin(uFin - flex * 1.5) * 0.012 * flex * uScull;
    p = aBase + r;
    n = vec3(c * n.x + sn * n.z, n.y, -sn * n.x + c * n.z);
  }
  float s = clamp(0.5 - p.x, 0.0, 1.0);
  float env = max(0.02, 0.08 - 0.25 * s + 1.17 * s * s);
  float denv = s > 0.107 ? (-0.25 + 2.34 * s) : 0.0;
  float k = 6.2832 / 0.95;
  float ph = k * s - uPhase;
  float zo = uAmp * env * sin(ph);
  float g = uAmp * (denv * sin(ph) + env * k * cos(ph));
  float d = s - 0.25; float bw = d > 0.0 ? 1.0 : 0.2;
  zo += uBend * 0.6 * d * d * bw; g += uBend * 1.2 * d * bw;
  // the fins trail the body and flutter at their edges
  if (kind > 0.5 && kind < 3.5) {
    float lag = kind > 2.5 ? 1.0 : 0.45;
    zo += flex * flex * (uAmp * 0.9 + 0.01) * lag * sin(ph - 1.2 - flex * 1.6);
    zo += flex * 0.006 * sin(uTime * 9.0 + p.x * 30.0 + aFin.z * 12.0);
  }
  float inv = inversesqrt(1.0 + g * g);
  vec3 q = vec3(p.x + p.z * g * inv, p.y, zo + p.z * inv);
  n = vec3(n.x * inv + n.z * g * inv, n.y, -n.x * g * inv + n.z * inv);
  return q;
}
void fishVertex() {
  vec3 n = normal;
  vec3 q = deform(position, n);
  vec4 w = modelMatrix * vec4(q, 1.0);
  vWorld = w.xyz;
  vN = normalize(mat3(modelMatrix) * n);
  vPat = aPat; vFin = aFin; vLocal = position; vBase = aBase;
  gl_Position = projectionMatrix * viewMatrix * w;
}
`;

const LIGHT = /* glsl */`
uniform float uCaustT; uniform float uSurfY; uniform float uNight; uniform vec3 uLight; uniform vec3 uShallow; uniform vec3 uDeep;
uniform float uWeak; uniform float uSpecies;
varying vec3 vWorld; varying vec3 vN; varying vec2 vPat; varying vec3 vFin; varying vec3 vLocal; varying vec3 vBase;
vec3 lin(vec3 c) { return pow(c, vec3(2.2)); }
float causticF(vec2 uv, float time) {
  vec2 p = mod(uv * 6.28318, 6.28318) - 250.0; vec2 i = p; float c = 1.0; float inten = 0.005;
  for (int n = 0; n < 3; n++) { float t = time * (1.0 - (3.5 / float(n + 1))); i = p + vec2(cos(t - i.x) + sin(t + i.y), sin(t - i.y) + cos(t + i.x)); c += 1.0 / length(vec2(p.x / (sin(i.x + t) / inten), p.y / (cos(i.y + t) / inten))); }
  c /= 3.0; c = 1.17 - pow(c, 1.4); return clamp(pow(abs(c), 8.0), 0.0, 1.0);
}
/** How deep this point is, in screen points below the surface. */
float depthHere() { return max(0.0, uSurfY - vWorld.y); }
/** Water between the eye and the fish: reds fade first, then everything goes toward the water's own blue. */
vec3 throughWater(vec3 col) {
  float dd = depthHere();
  vec3 absorb = exp(-dd * vec3(0.00085, 0.00032, 0.00018));
  col *= absorb;
  vec3 water = lin(mix(uShallow, uDeep, 1.0 - exp(-dd / 420.0)));
  return mix(col, water, 0.09 + 0.2 * (1.0 - exp(-dd / 700.0)));
}
vec3 finish(vec3 col) {
  float gray = dot(col, vec3(0.3, 0.55, 0.15));
  col = mix(col, vec3(gray) * vec3(0.9, 0.95, 1.0), uWeak * 0.55);
  col = col / (1.0 + max(col.r, max(col.g, col.b)) * 0.16) * 1.1;
  return pow(max(col, 0.0), vec3(1.0 / 2.2));
}
/** Sun from above through the water, the water's glow all round, caustics on what faces up, a rim from behind. */
vec3 shade(vec3 base, vec3 N, float gloss, float spec, float irid, float thin) {
  vec3 V = normalize(cameraPosition - vWorld);
  vec3 L = normalize(uLight);
  float ndl = dot(N, L);
  float wrap = max(0.0, (ndl + 0.45) / 1.45);
  float dd = depthHere();
  float sun = mix(1.0, 0.35, uNight) * (0.55 + 0.45 * exp(-dd / 380.0));
  // a little shade underneath: the water above lights the back, the depths below are dark
  float under = smoothstep(0.2, -0.9, N.y);
  vec3 sky = lin(mix(vec3(0.75, 0.93, 1.0), vec3(0.35, 0.5, 0.65), uNight));
  vec3 ground = lin(mix(uDeep, uDeep * 0.5, uNight)) * 0.9;
  vec3 amb = mix(ground, sky, N.y * 0.5 + 0.5) * mix(0.34, 0.24, uNight);
  vec3 col = base * (amb * (1.0 - under * 0.45) + wrap * sun * vec3(1.0, 0.98, 0.93) * 1.6);
  // caustic light dancing on the back
  float ca = causticF(vec2(vWorld.x + vWorld.z * 0.5, vWorld.y * 0.8) / 85.0, uCaustT * 0.55 + 11.0);
  col += (base * 1.2 + vec3(0.12, 0.16, 0.16)) * ca * smoothstep(-0.3, 0.6, N.y) * sun * exp(-dd / 500.0);
  // wet, glossy highlight
  vec3 Hh = normalize(L + V);
  float sp = pow(max(dot(N, Hh), 0.0), gloss) * spec * sun;
  col += vec3(1.0, 0.98, 0.94) * sp;
  // grazing angles: iridescence and the water's light wrapping round the edges
  float fres = pow(1.0 - max(dot(N, V), 0.0), 3.0);
  vec3 film = 0.5 + 0.5 * cos(6.2832 * (vec3(0.0, 0.33, 0.67) + fres * 1.7 + vPat.x * 2.0));
  col += film * fres * irid * 0.35 * sun;
  col += lin(uShallow) * fres * 0.14 * mix(1.0, 0.5, uNight);
  // the body's round edges turn away from the light
  col *= 0.72 + 0.28 * max(dot(N, V), 0.0);
  // thin parts glow with light coming through
  col += base * thin * max(0.0, -ndl * 0.5 + 0.5) * 0.35 * sun;
  return col;
}
`;

const BODY_FS = /* glsl */`
precision highp float;
${LIGHT}
float band(float s, float c, float w) { return smoothstep(w + 0.007, w - 0.007, abs(s - c)); }
void main() {
  float t = vPat.x, yn = vPat.y;           // along the body 0..1, around it -1 (belly) .. 1 (back)
  vec3 N = normalize(vN);
  vec3 base; float gloss = 22.0, spec = 0.32, irid = 0.15;
  float sheen = 0.0;
  if (uSpecies < 0.5) {
    // clownfish: orange, three white bands edged in black
    base = mix(vec3(1.0, 0.44, 0.05), vec3(1.0, 0.56, 0.16), smoothstep(0.35, 0.0, t) * 0.6);
    base = mix(base, vec3(0.86, 0.3, 0.03), smoothstep(0.2, 1.0, yn) * 0.45);
    float c1 = 0.225 + 0.045 * (1.0 - yn * yn), c2 = 0.5 - 0.05 * (1.0 - yn * yn), c3 = 0.93;
    float w1 = 0.05, w2 = 0.05, w3 = 0.035;
    float white = max(band(t, c1, w1), max(band(t, c2, w2), band(t, c3, w3)));
    float black = max(band(t, c1, w1 + 0.011), max(band(t, c2, w2 + 0.011), band(t, c3, w3 + 0.01)));
    base = mix(base, vec3(0.13, 0.06, 0.03), black * 0.85);
    base = mix(base, vec3(0.97, 0.97, 0.95), white);
    sheen = white;
    base *= 1.0 + white * 0.12;
  } else if (uSpecies < 1.5) {
    // blue tang: royal blue, the black palette, a yellow tail root
    base = mix(vec3(0.12, 0.36, 0.92), vec3(0.2, 0.5, 0.98), smoothstep(0.2, -0.9, yn));
    float line = 0.62 - 1.05 * (t - 0.12);
    float pal = smoothstep(0.13, 0.08, abs(yn - line)) * smoothstep(0.08, 0.16, t) * smoothstep(0.98, 0.78, t);
    float loop = smoothstep(0.2, 0.14, length(vec2((t - 0.45) * 1.6, yn - 0.18))) - smoothstep(0.11, 0.06, length(vec2((t - 0.45) * 1.6, yn - 0.18)));
    base = mix(base, vec3(0.02, 0.03, 0.08), clamp(pal + loop + smoothstep(0.8, 0.95, yn) * smoothstep(0.15, 0.3, t), 0.0, 1.0));
    base = mix(base, vec3(1.0, 0.82, 0.1), smoothstep(0.9, 0.97, t));
    irid = 0.25;
  } else if (uSpecies < 2.5) {
    // snapper: rosy red above, silver-pink below, a faint gold line
    base = mix(vec3(0.95, 0.8, 0.74), vec3(0.88, 0.22, 0.2), smoothstep(-0.55, 0.45, yn));
    base = mix(base, vec3(1.0, 0.78, 0.35), smoothstep(0.06, 0.0, abs(yn - 0.05)) * 0.35);
    irid = 0.55; spec = 0.75;
  } else {
    // shark: slate back, white belly, gill slits
    base = mix(vec3(0.93, 0.94, 0.93), vec3(0.4, 0.47, 0.54), smoothstep(-0.35, -0.05, yn));
    float gills = 0.0;
    for (int i = 0; i < 5; i++) { float gx = 0.2 + float(i) * 0.022; gills += smoothstep(0.004, 0.0, abs(t - gx)) * smoothstep(0.45, 0.2, abs(yn + 0.05)); }
    base *= 1.0 - gills * 0.45;
    gloss = 30.0; spec = 0.25; irid = 0.05;
  }
  // a lighter belly and darker back, as on every fish
  float bellyK = smoothstep(0.1, -0.9, yn);
  base = mix(base, base * vec3(0.78, 0.86, 1.0), bellyK * 0.45);
  // scales: overlapping rows that catch the light differently
  float sc = 1.0;
  if (uSpecies < 2.5) {
    vec2 g = vec2(t * 70.0, yn * 16.0);
    g.y += mod(floor(g.x), 2.0) * 0.5;
    vec2 f = fract(g) - vec2(0.35, 0.5);
    float rim = smoothstep(0.2, 0.5, length(f * vec2(1.2, 1.0)));
    sc = (1.0 - rim * 0.22) * (0.88 + 0.24 * fract(sin(dot(floor(g), vec2(12.9898, 78.233))) * 43758.5453));
  }
  // the gill cover and the mouth
  float oper = smoothstep(0.012, 0.0, abs(t - (0.205 + 0.03 * yn * yn))) * smoothstep(0.85, 0.5, abs(yn));
  base *= 1.0 - oper * (uSpecies > 2.5 ? 0.0 : 0.28);
  float mouth = smoothstep(0.015, 0.0, t) * smoothstep(0.35, 0.05, abs(yn + 0.2));
  base *= 1.0 - mouth * 0.6;
  vec3 col = shade(lin(base), N, gloss, spec * sc + sheen * 0.15, irid + sheen * 0.3, 0.15);
  // the white bands are bright, nacreous skin: they scatter light rather than soak it up
  col += lin(base) * sheen * 0.18;
  gl_FragColor = vec4(finish(throughWater(col)), 1.0);
}
`;

const FIN_FS = /* glsl */`
precision highp float;
${LIGHT}
void main() {
  float kind = vFin.x, flex = vFin.y, u = vFin.z;
  vec3 N = normalize(vN);
  if (!gl_FrontFacing) N = -N;
  vec3 base; float edge = 0.0; float alpha = 0.55;
  if (uSpecies < 0.5) {
    base = vec3(1.0, 0.48, 0.08);
    // a thin, soft dark margin, then a clear edge
    edge = kind > 3.5 ? 0.0 : smoothstep(0.7, 0.84, flex) * smoothstep(0.98, 0.9, flex);
    base = mix(base, vec3(0.2, 0.08, 0.03), edge * 0.7);
    alpha = kind > 3.5 ? 0.45 : 0.78;
  } else if (uSpecies < 1.5) {
    base = kind > 2.5 && kind < 3.5 ? vec3(1.0, 0.82, 0.12) : vec3(0.1, 0.32, 0.9);
    if (kind < 2.5) { base = mix(base, vec3(0.02, 0.03, 0.08), smoothstep(0.55, 0.75, flex)); base = mix(base, vec3(0.3, 0.75, 1.0), smoothstep(0.9, 0.97, flex)); }
    if (kind > 3.5) base = mix(base, vec3(1.0, 0.85, 0.2), smoothstep(0.5, 0.9, flex));
    if (kind > 2.5 && kind < 3.5) base = mix(base, vec3(0.02, 0.03, 0.08), smoothstep(0.86, 0.94, flex) * smoothstep(0.1, 0.0, abs(u - 0.5) - 0.38));
    alpha = 0.72;
  } else if (uSpecies < 2.5) {
    base = mix(vec3(0.95, 0.35, 0.3), vec3(1.0, 0.6, 0.5), flex);
    alpha = 0.5;
  } else {
    base = vec3(0.42, 0.49, 0.56);
    if (kind > 3.5) base = mix(base, vec3(0.85, 0.87, 0.88), 0.35);
    alpha = 1.0;
  }
  // fin rays: darker, firmer lines from the root to the edge, with thin membrane between
  float rays = uSpecies > 2.5 ? 0.0 : smoothstep(0.2, 0.0, abs(fract(u * (kind > 3.5 ? 9.0 : 13.0)) - 0.5)) * smoothstep(0.98, 0.4, flex);
  base *= 1.0 - rays * 0.08;
  float a = alpha * (0.88 + 0.12 * rays);
  // fleshy at the root, see-through toward the edge, feathered at the edge
  a = mix(min(1.0, a + 0.25), a, smoothstep(0.0, 0.35, flex));
  a *= smoothstep(1.0, 0.74 - 0.025 * sin(u * 19.0), flex);
  a = uSpecies > 2.5 ? smoothstep(1.0, 0.96, flex) : a;
  vec3 col = shade(lin(base), N, 40.0, 0.25, 0.05, 1.0);
  // light passing through the thin membrane makes it glow its own color
  col += lin(base) * 0.45 * mix(1.0, 0.4, uNight);
  gl_FragColor = vec4(finish(throughWater(col)), a);
}
`;

const EYE_FS = /* glsl */`
precision highp float;
${LIGHT}
void main() {
  vec3 N = normalize(vN);
  float a = vPat.x;               // angle from the eye's outward pole
  vec3 iris = uSpecies < 0.5 ? vec3(0.95, 0.5, 0.08) : uSpecies < 1.5 ? vec3(0.15, 0.25, 0.5) : uSpecies < 2.5 ? vec3(0.95, 0.75, 0.3) : vec3(0.35, 0.33, 0.28);
  float pupilR = uSpecies > 2.5 ? 0.9 : 0.64;
  vec3 base = iris;
  // streaks in the iris
  float ang = atan(vBase.y, vBase.x);
  base *= 0.75 + 0.25 * sin(ang * 22.0) * smoothstep(pupilR, 1.0, a);
  base = mix(base, vec3(0.01), smoothstep(pupilR + 0.05, pupilR - 0.03, a));
  vec3 rimC = uSpecies < 0.5 ? vec3(1.0, 0.5, 0.1) : uSpecies < 1.5 ? vec3(0.1, 0.3, 0.85) : uSpecies < 2.5 ? vec3(0.9, 0.35, 0.3) : vec3(0.4, 0.46, 0.52);
  base = mix(base, rimC, smoothstep(0.9, 1.1, a));
  vec3 col = lin(base) * 0.6;
  // the wet cornea: the sun's highlight and the bright surface reflected
  vec3 V = normalize(cameraPosition - vWorld);
  vec3 L = normalize(uLight);
  vec3 R = reflect(-V, N);
  float hi = pow(max(dot(R, L), 0.0), 90.0) * 2.2;
  float win = smoothstep(0.55, 0.9, R.y) * 0.25;
  col += vec3(1.0) * (hi + win) * mix(1.0, 0.6, uNight);
  col += vec3(1.0) * smoothstep(0.2, 0.08, length(vec2(vBase.x + 0.28, vBase.y - 0.3))) * step(0.0, vBase.z) * 1.4;
  col += vec3(1.0) * smoothstep(0.09, 0.03, length(vec2(vBase.x - 0.22, vBase.y + 0.25))) * step(0.0, vBase.z) * 0.5;
  gl_FragColor = vec4(finish(throughWater(col)), 1.0);
}
`;

const VS = /* glsl */`
${DEFORM}
void main() { fishVertex(); }
`;

export type Fish = {
  group: THREE.Group;
  uniforms: { uAmp: THREE.IUniform<number>; uPhase: THREE.IUniform<number>; uBend: THREE.IUniform<number>; uFin: THREE.IUniform<number>; uScull: THREE.IUniform<number>; uTime: THREE.IUniform<number>; uWeak: THREE.IUniform<number>; uSpecies: THREE.IUniform<number> };
  dispose: () => void;
};

/** A fish one unit long (nose at x = 0.5, tail tip near -0.5), facing +x, back up +y. */
export function makeFish(species: FishSpecies, shared: FishShared): Fish {
  const sp = SPECS[species] ?? SPECS.clownfish;
  const own = {
    uAmp: { value: 0.05 }, uPhase: { value: 0 }, uBend: { value: 0 }, uFin: { value: 0 }, uScull: { value: 1 }, uTime: { value: 0 },
    uWeak: { value: 0 }, uSpecies: { value: sp.id },
  };
  const uniforms = { ...shared, ...own };
  const mat = (fs: string, transparent: boolean) => new THREE.ShaderMaterial({
    uniforms, vertexShader: VS, fragmentShader: fs, transparent, side: transparent ? THREE.DoubleSide : THREE.FrontSide, depthWrite: !transparent,
  });
  const body = new THREE.Mesh(bodyGeometry(sp), mat(BODY_FS, false));
  const eyes = new THREE.Mesh(eyeGeometry(sp), mat(EYE_FS, false));
  const fins = new THREE.Mesh(finsGeometry(sp), mat(FIN_FS, sp.id !== 3));
  body.renderOrder = 1; eyes.renderOrder = 1; fins.renderOrder = 2;
  for (const m of [body, eyes, fins]) m.frustumCulled = false;
  const group = new THREE.Group();
  group.add(body, eyes, fins);
  return {
    group, uniforms: own,
    dispose: () => { for (const m of [body, eyes, fins]) { m.geometry.dispose(); (m.material as THREE.Material).dispose(); } },
  };
}

export const __test = { profile: (s: FishSpecies, t: number) => profile(SPECS[s], t), tAt: (s: FishSpecies, x: number) => tAt(SPECS[s], x) };
