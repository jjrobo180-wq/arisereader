// Water's ocean drawn with WebGL (three.js), loaded only when Water opens. WaterPet.tsx's Ocean decides where
// everything is (the level, the surface's waves, the pet's swimming from fishSwim.ts, the toy, your touches); this
// draws it. Jan 2, 2027, the owner: "fish looks fake, water looks fake, movement of the fish looks fake, toys look fake".
// What was fake, and what it is now:
//  - The water was a flat four-stop gradient with a caustic pattern stamped over the whole volume (caustics are only
//    ever seen on things, not in open water) and parallel sine stripes for light rays. Now: the color deepens with depth
//    the way real water absorbs light (red first, then green, so it goes aqua → blue → deep blue), light shafts fan
//    down from the sun above the surface and flicker as the waves above them move, the underside of the surface is a
//    wavy silver mirror (total internal reflection) with a thin meniscus line, the far surface behind it reflects the
//    sky, and specks drift in three layers at different depths (the near ones big and out of focus) and light up where
//    they cross a shaft. Caustics now dance on the fish and the toys instead.
//  - Bubbles were flat white rings. Now they look like air in water: a bright rim, a clear center with the light
//    refracted to the bottom, a highlight, a wobbling shape, and they speed up as they rise, grow a little, zig-zag if
//    they're big, and rise in streams as well as on their own.
//  - The fish was a low-poly game model with flat faces and a canned animation. Now the fish pets are built in code
//    (fishModel.ts) and bend along the spine with the swimming model's tail beat; the dolphin, manta and whale keep
//    their models but swim with the same turning, pitching and banking.
//  - The toys were flat-lit circles. Now they're real materials (vinyl, rubber) lit by the sun and an environment made
//    here (no downloads), floating with the part under the surface tinted and lit by caustics, a bright line where they
//    meet the water, and a soft shadow falling into the water below them.
// It draws at most at 2x, draws the soft water at half that (it has no sharp detail; the surface line is drawn sharp on
// top), stops when the page is hidden (WaterPet.tsx), holds still with Reduce Motion, and allocates nothing per frame.
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { mergeVertices } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import dolphinUrl from "@/assets/water-pets/models/dolphin.glb?url";
import mantaUrl from "@/assets/water-pets/models/manta.glb?url";
import whaleUrl from "@/assets/water-pets/models/whale.glb?url";
import { PROCEDURAL_FISH, makeFish, type Fish, type FishShared, type FishSpecies } from "./fishModel";

/** The animals that keep a 3D model (the fish are made in code, fishModel.ts). */
const MODELS: Record<string, string> = { dolphin: dolphinUrl, manta: mantaUrl, whale: whaleUrl };
/** How a model is turned to look its best from the side (the manta ray would be a thin line edge-on). */
const POSES: Record<string, { roll: number }> = { manta: { roll: -1.05 } };
const EYES: Record<string, { back: number; up: number; size: number }> = {
  dolphin: { back: 0.13, up: 0.02, size: 0.018 },
  whale: { back: 0.2, up: 0.0, size: 0.018 },
};

/** Points along the surface the Ocean sends each frame (its heights in screen points). */
export const SURF_N = 64;
const RIPS = 8;
const BUBBLES = 48;
const DROPS = 60;

export type ScenePet = {
  model: string; x: number; y: number;
  /** Its length on screen, in points. */
  length: number;
  /** From fishSwim.ts: which way it faces, nose up or down, banking, the tail beat, the body's bend, the fins. */
  yaw: number; pitch: number; roll: number; phase: number; amp: number; freq: number; bend: number; fin: number; scull: number;
  speed: number; dragging: boolean; weak: number;
};
export type SceneToy = { id: string; x: number; y: number; rot: number; tilt: number };
export type SceneFrame = {
  W: number; H: number;
  /** The surface's height at SURF_N points evenly across the screen (screen points from the top). */
  surf: Float32Array;
  /** The far swell behind the surface, the same way. */
  back: Float32Array;
  night: boolean;
  reduced: boolean;
  pet: ScenePet | null;
  toy: SceneToy | null;
};

/* ─────────────── colors ─────────────── */

const DAY = { shallow: new THREE.Color(0.36, 0.76, 0.87), deep: new THREE.Color(0.02, 0.19, 0.42) };
const NIGHT = { shallow: new THREE.Color(0.13, 0.36, 0.5), deep: new THREE.Color(0.01, 0.05, 0.13) };

/* ─────────────── shaders ─────────────── */

const COMMON = /* glsl */`
uniform vec2 uRes;
uniform float uTime;
uniform float uNight;
uniform float uSurf[${SURF_N}];
uniform float uBack[${SURF_N}];
uniform vec4 uRip[${RIPS}];

float curve(float arr[${SURF_N}], float x) {
  float f = clamp(x / uRes.x, 0.0, 1.0) * float(${SURF_N - 1});
  int i = int(floor(f));
  float t = f - float(i);
  int i0 = max(i - 1, 0), i1 = i, i2 = min(i + 1, ${SURF_N - 1}), i3 = min(i + 2, ${SURF_N - 1});
  float p0 = arr[i0], p1 = arr[i1], p2 = arr[i2], p3 = arr[i3];
  // Catmull-Rom, so the surface is smooth between the points
  return 0.5 * ((2.0 * p1) + (-p0 + p2) * t + (2.0 * p0 - 5.0 * p1 + 4.0 * p2 - p3) * t * t + (-p0 + 3.0 * p1 - 3.0 * p2 + p3) * t * t * t);
}

float hash11(float p) { p = fract(p * 0.1031); p *= p + 33.33; p *= p + p; return fract(p); }
float hash21(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
vec2 hash22(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973)); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.xx + p3.yz) * p3.zy); }
float vnoise1(float x) { float i = floor(x), f = fract(x); float u = f * f * (3.0 - 2.0 * f); return mix(hash11(i), hash11(i + 1.0), u); }
float vnoise2(vec2 p) { vec2 i = floor(p), f = fract(p); vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash21(i), hash21(i + vec2(1.0, 0.0)), u.x), mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), u.x), u.y); }

// Soft moving caustic light (after Dave Hoskins's tileable water caustic).
float caustic(vec2 uv, float time) {
  vec2 p = mod(uv * 6.28318, 6.28318) - 250.0;
  vec2 i = p;
  float c = 1.0;
  float inten = 0.005;
  for (int n = 0; n < 3; n++) {
    float t = time * (1.0 - (3.5 / float(n + 1)));
    i = p + vec2(cos(t - i.x) + sin(t + i.y), sin(t - i.y) + cos(t + i.x));
    c += 1.0 / length(vec2(p.x / (sin(i.x + t) / inten), p.y / (cos(i.y + t) / inten)));
  }
  c /= 3.0;
  c = 1.17 - pow(c, 1.4);
  return clamp(pow(abs(c), 8.0), 0.0, 1.0);
}

// The rings spreading from touches: how bright the ring is here, and how much it bends the light.
vec2 rings(vec2 p) {
  float glow = 0.0, bend = 0.0;
  for (int k = 0; k < ${RIPS}; k++) {
    vec4 r = uRip[k];
    if (r.z < 0.0) continue;
    float age = uTime - r.z;
    if (age < 0.0 || age > 1.8) continue;
    vec2 d = p - r.xy;
    d.y *= 2.4;
    float dist = length(d);
    float rad = age * 150.0 + 6.0;
    float w = 3.0 + age * 9.0;
    float fade = 1.0 - age / 1.8;
    float ring = exp(-pow((dist - rad) / w, 2.0)) + 0.5 * exp(-pow((dist - rad * 0.6) / (w * 0.9), 2.0));
    glow += ring * fade * fade * r.w;
    bend += sin((dist - rad) * 0.22) * exp(-pow((dist - rad) / (w * 2.5), 2.0)) * fade * r.w;
  }
  return vec2(glow, bend);
}
`;

const QUAD_VS = /* glsl */`
varying vec2 vUv;
void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }
`;

/** The water's volume, drawn at half resolution (it's all soft light). */
const WATER_FS = /* glsl */`
precision highp float;
${COMMON}
uniform vec3 uShallow;
uniform vec3 uDeep;
uniform vec4 uShadow;
varying vec2 vUv;

void main() {
  vec2 p = vec2(vUv.x * uRes.x, (1.0 - vUv.y) * uRes.y);
  float sy = curve(uSurf, p.x);
  float by = curve(uBack, p.x);
  float d = p.y - sy;
  vec3 skyR = mix(vec3(0.9, 0.97, 1.0), vec3(0.2, 0.33, 0.44), uNight);

  if (d < 0.0) {
    // the far surface, seen at a low angle: it mirrors the sky, with fine moving streaks
    float k = clamp((p.y - by) / max(sy - by, 1.0), 0.0, 1.0);
    float streak = vnoise2(vec2(p.x * 0.05 + uTime * 0.5, p.y * 0.8 - uTime * 0.3)) * 0.6 + vnoise2(vec2(p.x * 0.13 - uTime * 0.8, p.y * 1.7)) * 0.4;
    vec3 col = mix(skyR, uShallow * 1.08, 0.25 + 0.45 * k) + (streak - 0.5) * 0.12;
    float a = p.y < by ? 0.0 : mix(0.6, 0.96, k);
    gl_FragColor = vec4(col, a);
    return;
  }

  vec2 rg = rings(p);
  vec2 q = p + vec2(rg.y * 4.0);
  // real water: red is absorbed first, then green, so it goes aqua to blue to deep blue with depth
  vec3 col = uDeep + (uShallow - uDeep) * exp(-d * vec3(1.0 / 250.0, 1.0 / 470.0, 1.0 / 880.0));

  // the sun, up and to the left above the surface
  vec2 sun = vec2(uRes.x * 0.26, sy - uRes.y * 0.55);
  vec2 g = (p - vec2(sun.x, sy)) / vec2(uRes.x * 0.75, 420.0);
  float glow = exp(-dot(g, g));
  col += mix(vec3(0.6, 0.9, 0.95), vec3(0.35, 0.5, 0.7), uNight) * glow * mix(0.13, 0.06, uNight);

  // light shafts fanning down from it, flickering as the waves above them move
  vec2 dir = q - sun;
  float ang = atan(dir.x, dir.y);
  float n = vnoise1(ang * 24.0 + uTime * 0.07) * 0.5 + vnoise1(ang * 57.0 - uTime * 0.11 + 3.0) * 0.32 + vnoise1(ang * 9.0 + uTime * 0.03 + 7.0) * 0.18;
  float shafts = smoothstep(0.46, 0.92, n);
  shafts *= 0.7 + 0.3 * sin(uTime * 1.1 + ang * 37.0);
  float sfade = exp(-d / 340.0) * smoothstep(0.0, 24.0, d) * (0.55 + 0.45 * glow);
  col += mix(vec3(0.82, 0.97, 1.0), vec3(0.6, 0.72, 0.9), uNight) * shafts * sfade * mix(0.3, 0.12, uNight);

  // the underside of the surface: a wavy silver mirror, and a shimmer of caustic light just under it
  float sl = (curve(uSurf, p.x + 3.0) - curve(uSurf, p.x - 3.0)) / 6.0;
  float ripple = 0.5 + 0.5 * sin(p.x * 0.14 + uTime * 1.9 + sl * 9.0 + sin(p.x * 0.037 - uTime * 0.7) * 2.2);
  float mirror = exp(-d / 9.0) * (0.35 + 0.45 * ripple);
  col = mix(col, mix(vec3(0.86, 0.98, 1.0), vec3(0.45, 0.62, 0.75), uNight), mirror * 0.75);
  col += vec3(0.8, 0.95, 1.0) * exp(-d / 28.0) * (0.06 + 0.06 * ripple) * (1.0 - uNight * 0.6);
  float shim = caustic(vec2(q.x, d * 3.0) / 240.0, uTime * 0.5 + 5.0);
  col += vec3(0.85, 1.0, 1.0) * shim * exp(-d / 40.0) * 0.16 * (1.0 - uNight * 0.6);

  // specks drifting at three depths: far (tiny), middle, and near (big and out of focus); brighter in a shaft
  float lit = (0.3 + shafts * 1.4 + glow * 0.6) * exp(-d / 700.0) * (1.0 - uNight * 0.45);
  float specks = 0.0;
  {
    vec2 gg = (q + vec2(uTime * 2.0 + sin(uTime * 0.11) * 6.0, uTime * 1.2)) / 13.0;
    vec2 id = floor(gg); vec2 r = hash22(id);
    vec2 c = 0.2 + 0.6 * r + 0.12 * vec2(sin(uTime * 0.6 + r.x * 6.28), cos(uTime * 0.5 + r.y * 6.28));
    float dist = length((fract(gg) - c) * 13.0);
    specks += smoothstep(0.9, 0.2, dist) * step(0.78, hash21(id + 3.1)) * 0.45;
  }
  {
    vec2 gg = (q + vec2(uTime * 4.5 + sin(uTime * 0.09 + 1.0) * 10.0, uTime * 2.2)) / 29.0;
    vec2 id = floor(gg); vec2 r = hash22(id + 11.0);
    vec2 c = 0.2 + 0.6 * r + 0.12 * vec2(sin(uTime * 0.45 + r.y * 6.28), cos(uTime * 0.4 + r.x * 6.28));
    float dist = length((fract(gg) - c) * 29.0);
    specks += smoothstep(1.6, 0.4, dist) * step(0.8, hash21(id + 7.7)) * 0.55;
  }
  {
    vec2 gg = (q + vec2(uTime * 9.0 + sin(uTime * 0.07 + 2.0) * 18.0, uTime * 4.0)) / 70.0;
    vec2 id = floor(gg); vec2 r = hash22(id + 23.0);
    vec2 c = 0.25 + 0.5 * r + 0.1 * vec2(sin(uTime * 0.3 + r.x * 6.28), cos(uTime * 0.25 + r.y * 6.28));
    float dist = length((fract(gg) - c) * 70.0);
    float bok = smoothstep(5.5, 2.0, dist) * 0.55 + smoothstep(5.5, 4.6, dist) * smoothstep(3.8, 4.6, dist) * 0.25;
    specks += bok * step(0.86, hash21(id + 1.3)) * 0.4;
  }
  col += vec3(0.85, 0.96, 1.0) * specks * lit * 0.55;

  // the soft shadow of a floating toy, falling into the water below it
  if (uShadow.w > 0.0 && p.y > uShadow.y) {
    float below = p.y - uShadow.y;
    float w = uShadow.z * (1.0 + below / 260.0);
    float sh = exp(-pow((p.x - uShadow.x) / w, 2.0)) * smoothstep(0.0, uShadow.z, below) * exp(-below / 240.0) * uShadow.w;
    col *= 1.0 - sh * 0.32;
  }

  // the rings from touches: light bent and brightened
  col += mix(vec3(0.85, 0.97, 1.0), vec3(0.5, 0.65, 0.8), uNight) * rg.x * 0.2;
  // deeper at the sides, and a fine dither so the gradient never bands
  float vx = abs(vUv.x - 0.5) * 2.0;
  col *= 1.0 - 0.12 * vx * vx;
  col += (hash21(p + fract(uTime) * 17.0) - 0.5) / 255.0 * 2.0;
  gl_FragColor = vec4(col, 1.0);
}
`;

/** The half-resolution water, put on the screen with the surface's lines drawn sharp. */
const COMPOSE_FS = /* glsl */`
precision highp float;
${COMMON}
uniform sampler2D tWater;
varying vec2 vUv;
void main() {
  vec2 p = vec2(vUv.x * uRes.x, (1.0 - vUv.y) * uRes.y);
  vec4 w = texture2D(tWater, vUv);
  float sy = curve(uSurf, p.x);
  float by = curve(uBack, p.x);
  float d = p.y - sy;
  float a = d >= 0.0 ? 1.0 : w.a * smoothstep(by - 0.6, by + 0.9, p.y);
  vec3 col = w.rgb;
  // the far swell's crest catching the light
  col = mix(col, vec3(1.0), smoothstep(1.2, 0.0, abs(p.y - by - 0.4)) * mix(0.55, 0.3, uNight) * step(p.y, sy));
  // the meniscus: a bright line where the surface meets the glass, a thin shade just under it
  col = mix(col, mix(vec3(1.0), vec3(0.75, 0.85, 0.95), uNight), smoothstep(1.4, 0.2, abs(d - 0.2)) * 0.9);
  col *= 1.0 - smoothstep(2.6, 1.2, abs(d - 2.2)) * 0.08;
  a = max(a, smoothstep(1.4, 0.2, abs(d - 0.2)));
  gl_FragColor = vec4(col, a);
}
`;

/** Over the animal: the surface's bright edge and mirror again, so an animal near the top looks under the water. */
const VEIL_FS = /* glsl */`
precision highp float;
${COMMON}
varying vec2 vUv;
void main() {
  vec2 p = vec2(vUv.x * uRes.x, (1.0 - vUv.y) * uRes.y);
  float sy = curve(uSurf, p.x);
  float d = p.y - sy;
  if (d < -1.5) { gl_FragColor = vec4(0.0); return; }
  float edge = smoothstep(1.6, 0.0, abs(d - 0.2));
  float band = exp(-max(d, 0.0) / 7.0) * 0.3;
  float a = clamp(edge * 0.85 + band + rings(p).x * 0.12, 0.0, 1.0);
  gl_FragColor = vec4(mix(vec3(0.9, 0.98, 1.0), vec3(0.6, 0.72, 0.85), uNight), a);
}
`;

/** A bubble of air: a bright rim, a clear middle with the light bent to its bottom, a highlight, a wobbling shape. */
const BUBBLE_VS = /* glsl */`
attribute float size; attribute float alpha; attribute float wob;
varying float vA; varying float vW; uniform float uDpr;
void main() { vA = alpha; vW = wob; vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mv; gl_PointSize = size * uDpr; }
`;
const BUBBLE_FS = /* glsl */`
precision highp float;
uniform float uNight;
varying float vA; varying float vW;
void main() {
  vec2 q = gl_PointCoord - 0.5;
  q *= vec2(1.0 + vW, 1.0 - vW);
  float r = length(q) * 2.0;
  if (r > 1.0) discard;
  float aa = smoothstep(1.0, 0.9, r);
  float rim = smoothstep(0.62, 0.93, r);
  float inner = smoothstep(0.93, 0.78, r) * smoothstep(0.55, 0.8, r);
  // light from above, bent through the bubble, gathers at its bottom
  float lens = smoothstep(0.15, 0.75, r) * smoothstep(-0.05, 0.38, q.y) * smoothstep(0.98, 0.7, r);
  float hi = smoothstep(0.2, 0.0, length(q - vec2(-0.17, -0.22)));
  float hi2 = smoothstep(0.1, 0.0, length(q - vec2(0.2, 0.24)));
  vec3 col = mix(vec3(0.92, 0.99, 1.0), vec3(0.6, 0.75, 0.88), uNight);
  float a = (rim * 0.75 - inner * 0.2 + lens * 0.35 + hi * 0.95 + hi2 * 0.4 + 0.05) * aa * vA;
  gl_FragColor = vec4(col, clamp(a, 0.0, 1.0));
}
`;
const DROP_FS = /* glsl */`
precision highp float;
varying float vA; varying float vW;
void main() {
  vec2 q = gl_PointCoord - 0.5; float r = length(q) * 2.0;
  if (r > 1.0) discard;
  float a = smoothstep(1.0, 0.7, r) * (0.45 + 0.55 * smoothstep(0.4, 0.95, r)) * vA;
  vec3 c = mix(vec3(0.7, 0.9, 1.0), vec3(1.0), smoothstep(0.35, 0.0, length(q - vec2(-0.15, -0.18))));
  gl_FragColor = vec4(c, a);
}
`;

/** The toys' materials, tinted and lit by caustics where they're under the surface, with a bright waterline. */
const TOY_WATER = /* glsl */`
uniform vec3 uToySurf; uniform float uCaustT; uniform float uNight; uniform vec3 uDeepLin;
varying vec3 vWP;
float causticT(vec2 uv, float time) {
  vec2 p = mod(uv * 6.28318, 6.28318) - 250.0; vec2 i = p; float c = 1.0; float inten = 0.005;
  for (int n = 0; n < 3; n++) { float t = time * (1.0 - (3.5 / float(n + 1))); i = p + vec2(cos(t - i.x) + sin(t + i.y), sin(t - i.y) + cos(t + i.x)); c += 1.0 / length(vec2(p.x / (sin(i.x + t) / inten), p.y / (cos(i.y + t) / inten))); }
  c /= 3.0; c = 1.17 - pow(c, 1.4); return clamp(pow(abs(c), 8.0), 0.0, 1.0);
}
`;

/* ─────────────── the scene ─────────────── */

type Glb = THREE.Group & { userData: { clips: THREE.AnimationClip[] } };
type Pet = {
  model: string; root: THREE.Group; orient: THREE.Group;
  fish: Fish | null;
  mixer: THREE.AnimationMixer | null; action: THREE.AnimationAction | null;
  baseLen: number; mats: THREE.MeshPhysicalMaterial[]; colors: THREE.Color[];
};
type Bubble = { x: number; x0: number; y: number; r: number; v: number; ph: number; live: boolean };

export class WaterScene {
  readonly renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private waterScene = new THREE.Scene();
  private composeScene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(30, 1, 1, 10000);
  private quadCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private rt: THREE.WebGLRenderTarget;
  private uniforms: Record<string, THREE.IUniform>;
  private veil: THREE.Mesh;
  private loader = new GLTFLoader();
  private cache = new Map<string, Promise<Glb>>();
  private pet: Pet | null = null;
  private loadingModel = "";
  private toys = new Map<string, THREE.Group>();
  private toyNow: THREE.Group | null = null;
  private toyUniforms = { uToySurf: { value: new THREE.Vector3(0, 0, 0) }, uCaustT: { value: 0 }, uNight: { value: 0 }, uDeepLin: { value: new THREE.Color() } };
  private bubbles: THREE.Points;
  private bubbleData: Bubble[] = [];
  private streams = [{ x: 0.15, t: 0 }, { x: 0.87, t: 0.7 }];
  private drops: THREE.Points;
  private dropData: { x: number; y: number; vx: number; vy: number; life: number; s: number }[] = [];
  private rip = 0;
  private time = 0;
  private W = 390; private H = 844;
  private fishShared: FishShared = {
    uCaustT: { value: 0 }, uSurfY: { value: 0 }, uNight: { value: 0 },
    uLight: { value: new THREE.Vector3(-0.28, 1, 0.22).normalize() }, uShallow: { value: DAY.shallow.clone() }, uDeep: { value: DAY.deep.clone() },
  };
  private glbUniforms = { uCaustT: { value: 0 }, uSurfY: { value: 300 }, uHalf: { value: new THREE.Vector2(195, 422) }, uTint: { value: new THREE.Color("#3c9bcf") } };
  private sunLight: THREE.DirectionalLight;
  private hemi: THREE.HemisphereLight;
  private surfArr: number[] = new Array(SURF_N).fill(300);
  private envTex: THREE.Texture | null = null;
  private disposed = false;

  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, premultipliedAlpha: false, powerPreference: "default" });
    // at most 2x (a 3x phone draws at 2x; nobody can see the difference in moving water, and it saves the battery)
    this.renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.NeutralToneMapping;
    this.renderer.toneMappingExposure = 1.0;
    this.renderer.setClearColor(0x000000, 0);
    this.renderer.autoClear = false;

    this.uniforms = {
      uRes: { value: new THREE.Vector2(390, 844) },
      uTime: { value: 0 },
      uNight: { value: 0 },
      uSurf: { value: new Array(SURF_N).fill(300) },
      uBack: { value: new Array(SURF_N).fill(293) },
      uRip: { value: Array.from({ length: RIPS }, () => new THREE.Vector4(0, 0, -1, 0)) },
      uShallow: { value: DAY.shallow.clone() },
      uDeep: { value: DAY.deep.clone() },
      uShadow: { value: new THREE.Vector4(0, 0, 0, 0) },
      tWater: { value: null },
    };
    this.rt = new THREE.WebGLRenderTarget(4, 4, { depthBuffer: false, magFilter: THREE.LinearFilter, minFilter: THREE.LinearFilter });
    this.uniforms.tWater.value = this.rt.texture;
    const quad = new THREE.PlaneGeometry(2, 2);
    const flat = (fs: string, order: number) => {
      const m = new THREE.Mesh(quad, new THREE.ShaderMaterial({ uniforms: this.uniforms, vertexShader: QUAD_VS, fragmentShader: fs, transparent: true, depthTest: false, depthWrite: false }));
      m.frustumCulled = false; m.renderOrder = order;
      return m;
    };
    const waterMesh = flat(WATER_FS, -10);
    (waterMesh.material as THREE.ShaderMaterial).transparent = false;
    (waterMesh.material as THREE.ShaderMaterial).blending = THREE.NoBlending;
    this.waterScene.add(waterMesh);
    this.composeScene.add(flat(COMPOSE_FS, -10));
    this.veil = flat(VEIL_FS, 10);
    this.scene.add(this.veil);

    // light for the toys and the big animals: the sun from above (upper left, where the light shafts come from), the
    // bright surface above and the deep blue below, and an environment to reflect, all made here
    this.hemi = new THREE.HemisphereLight(0xe8fbff, 0x1d5a80, 1.5); this.scene.add(this.hemi);
    this.sunLight = new THREE.DirectionalLight(0xfffaf0, 2.6); this.sunLight.position.set(-260, 700, 380); this.scene.add(this.sunLight);
    const rim = new THREE.DirectionalLight(0x9fe6ff, 0.8); rim.position.set(300, 120, -400); this.scene.add(rim);
    try { this.envTex = this.makeEnvironment(); this.scene.environment = this.envTex; } catch { this.envTex = null; }

    // rising bubbles
    const bGeo = new THREE.BufferGeometry();
    bGeo.setAttribute("position", new THREE.BufferAttribute(new Float32Array(BUBBLES * 3), 3));
    bGeo.setAttribute("size", new THREE.BufferAttribute(new Float32Array(BUBBLES), 1));
    bGeo.setAttribute("alpha", new THREE.BufferAttribute(new Float32Array(BUBBLES), 1));
    bGeo.setAttribute("wob", new THREE.BufferAttribute(new Float32Array(BUBBLES), 1));
    this.bubbles = new THREE.Points(bGeo, this.spriteMaterial(BUBBLE_FS));
    this.bubbles.frustumCulled = false; this.bubbles.renderOrder = 5;
    this.scene.add(this.bubbles);
    for (let i = 0; i < BUBBLES; i++) this.bubbleData.push({ x: 0, x0: 0, y: 0, r: 0, v: 0, ph: 0, live: false });
    // splash drops
    const dGeo = new THREE.BufferGeometry();
    dGeo.setAttribute("position", new THREE.BufferAttribute(new Float32Array(DROPS * 3), 3));
    dGeo.setAttribute("size", new THREE.BufferAttribute(new Float32Array(DROPS), 1));
    dGeo.setAttribute("alpha", new THREE.BufferAttribute(new Float32Array(DROPS), 1));
    dGeo.setAttribute("wob", new THREE.BufferAttribute(new Float32Array(DROPS), 1));
    this.drops = new THREE.Points(dGeo, this.spriteMaterial(DROP_FS));
    this.drops.frustumCulled = false; this.drops.renderOrder = 11;
    this.scene.add(this.drops);
  }

  /** A soft environment to reflect (bright sky and sun above, the water's blue below), made once, here. */
  private makeEnvironment() {
    const env = new THREE.Scene();
    const mat = new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false,
      vertexShader: `varying vec3 vD; void main(){ vD = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: `varying vec3 vD; void main(){
        float y = vD.y;
        vec3 top = vec3(1.0, 1.0, 0.98) * 1.6, sky = vec3(0.75, 0.93, 1.0), hor = vec3(0.55, 0.85, 0.95), low = vec3(0.04, 0.22, 0.42);
        vec3 c = y > 0.0 ? mix(hor, mix(sky, top, smoothstep(0.55, 1.0, y)), smoothstep(0.0, 0.5, y)) : mix(hor, low, smoothstep(0.0, -0.4, y));
        c += vec3(3.0) * smoothstep(0.985, 0.998, dot(vD, normalize(vec3(-0.35, 0.85, 0.4))));
        gl_FragColor = vec4(c, 1.0); }`,
    });
    env.add(new THREE.Mesh(new THREE.SphereGeometry(10, 32, 16), mat));
    const pm = new THREE.PMREMGenerator(this.renderer);
    const tex = pm.fromScene(env, 0.02).texture;
    pm.dispose(); mat.dispose();
    return tex;
  }

  private spriteMaterial(fs: string) {
    return new THREE.ShaderMaterial({
      transparent: true, depthTest: false, depthWrite: false,
      uniforms: { uDpr: { value: this.renderer.getPixelRatio() }, uNight: this.uniforms.uNight },
      vertexShader: BUBBLE_VS, fragmentShader: fs,
    });
  }

  /** A ring spreading from (x, y), strength about 0.3–1.2. */
  ripple(x: number, y: number, strength = 1) {
    const v = (this.uniforms.uRip.value as THREE.Vector4[])[this.rip++ % RIPS];
    v.set(x, y, this.time, Math.max(0.1, Math.min(1.5, strength)));
  }

  /** Drops thrown up where water lands on the surface at x, and air carried down with it. */
  splash(x: number, strength = 1) {
    const sy = this.surfAt(x);
    const n = Math.round(10 + strength * 12);
    for (let i = 0; i < n; i++) {
      const a = -Math.PI / 2 + (Math.random() - 0.5) * 1.9;
      const sp = (140 + Math.random() * 260) * (0.6 + strength * 0.5);
      this.dropData.push({ x: x + (Math.random() - 0.5) * 30, y: sy - 2, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 1, s: 3 + Math.random() * 5 });
    }
    if (this.dropData.length > DROPS) this.dropData.splice(0, this.dropData.length - DROPS);
    for (let i = 0; i < 10; i++) this.spawnBubble(x + (Math.random() - 0.5) * 50, sy + 20 + Math.random() * 90, 1 + Math.random() * 3.5, -20);
    this.ripple(x, sy + 6, 1.1);
  }

  /** The pet was petted. (The shimmy itself comes from fishSwim.ts.) */
  wiggle() { /* the swimming model shimmies */ }

  private surfAt(x: number) {
    const f = Math.max(0, Math.min(1, x / this.W)) * (SURF_N - 1), i = Math.floor(f), t = f - i;
    return this.surfArr[i] * (1 - t) + this.surfArr[Math.min(SURF_N - 1, i + 1)] * t;
  }

  private loadModel(name: string) {
    let p = this.cache.get(name);
    if (!p) {
      p = new Promise((resolve, reject) => {
        this.loader.load(MODELS[name] ?? MODELS.dolphin, (g) => {
          const root = g.scene as Glb;
          root.userData.clips = g.animations;
          resolve(root);
        }, undefined, reject);
      });
      this.cache.set(name, p);
    }
    return p;
  }

  private async makePet(name: string): Promise<Pet> {
    const orient = new THREE.Group();
    orient.rotation.order = "YZX";
    const root = new THREE.Group(); root.add(orient);
    if (PROCEDURAL_FISH.includes(name)) {
      const fish = makeFish(name as FishSpecies, this.fishShared);
      orient.add(fish.group);
      return { model: name, root, orient, fish, mixer: null, action: null, baseLen: 1, mats: [], colors: [] };
    }
    const src = await this.loadModel(name);
    const { clone } = await import("three/examples/jsm/utils/SkeletonUtils.js");
    const model = clone(src) as THREE.Group;
    const mats: THREE.MeshPhysicalMaterial[] = [];
    const colors: THREE.Color[] = [];
    model.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      const g = m.geometry.clone();
      g.deleteAttribute("normal");
      if (g.getAttribute("uv")) g.deleteAttribute("uv");
      const merged = mergeVertices(g, 1e-4);
      merged.computeVertexNormals();
      m.geometry = merged;
      const old = m.material as THREE.MeshStandardMaterial;
      const mat = new THREE.MeshPhysicalMaterial({
        color: old.color.clone(), roughness: 0.32, metalness: 0.0, clearcoat: 0.7, clearcoatRoughness: 0.25, sheen: 0.3, sheenColor: new THREE.Color("#cdefff"), envMapIntensity: 0.6,
      });
      this.lightByWater(mat);
      m.material = mat;
      mats.push(mat); colors.push(old.color.clone());
      m.frustumCulled = false;
    });
    model.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(model, true);
    const size = box.getSize(new THREE.Vector3());
    const center = box.getCenter(new THREE.Vector3());
    model.position.sub(center);
    this.addEyes(model, box, name);
    const pose = POSES[name];
    if (pose) model.rotation.z = pose.roll;
    // the models face +z; turn them to face +x like the fish
    const turn = new THREE.Group(); turn.rotation.y = Math.PI / 2; turn.add(model);
    orient.add(turn);
    const clips = src.userData.clips ?? [];
    const mixer = clips.length ? new THREE.AnimationMixer(model) : null;
    const action = mixer && clips[0] ? mixer.clipAction(clips[0]) : null;
    action?.play();
    if (action) action.time = Math.random() * clips[0].duration;
    return { model: name, root, orient, fish: null, mixer, action, baseLen: Math.max(size.z, 0.001), mats, colors };
  }

  /** Dark glossy eyes with a white catch-light, for the models that have none, riding the head's bone. */
  private addEyes(model: THREE.Object3D, box: THREE.Box3, name: string) {
    const e = EYES[name]; if (!e) return;
    const size = box.getSize(new THREE.Vector3());
    const len = size.z, r = Math.max(0.0001, len * e.size);
    const z = box.max.z - len * e.back, y = (box.min.y + box.max.y) / 2 + size.y * e.up;
    const meshes: THREE.Object3D[] = []; model.traverse((o) => { if ((o as THREE.Mesh).isMesh) meshes.push(o); });
    const bones: THREE.Bone[] = []; model.traverse((o) => { if ((o as THREE.Bone).isBone) bones.push(o as THREE.Bone); });
    const ray = new THREE.Raycaster();
    const eyeMat = new THREE.MeshPhysicalMaterial({ color: "#0b0f14", roughness: 0.1, clearcoat: 1, clearcoatRoughness: 0.04 });
    ray.set(new THREE.Vector3(Math.abs(box.max.x) + Math.abs(box.min.x) + 10, y, z), new THREE.Vector3(-1, 0, 0));
    const hit = ray.intersectObjects(meshes, false)[0];
    if (!hit) return;
    for (const side of [1, -1]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(r, 20, 14), eyeMat); eye.scale.set(0.6, 1, 1);
      eye.position.set(side * Math.abs(hit.point.x) + side * r * 0.1, hit.point.y, hit.point.z);
      model.add(eye);
      let best: THREE.Bone | null = null, bestD = Infinity;
      const wp = eye.getWorldPosition(new THREE.Vector3());
      for (const b of bones) { const d = b.getWorldPosition(new THREE.Vector3()).distanceTo(wp); if (d < bestD) { bestD = d; best = b; } }
      if (best) best.attach(eye);
    }
  }

  /** The water's caustic light and a bluer tint with depth, for the big animals' models. */
  private lightByWater(mat: THREE.MeshPhysicalMaterial) {
    const u = this.glbUniforms;
    mat.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, u);
      shader.vertexShader = shader.vertexShader
        .replace("#include <common>", "#include <common>\nvarying vec3 vWaterPos;")
        .replace("#include <project_vertex>", "#include <project_vertex>\nvWaterPos = (modelMatrix * vec4(transformed, 1.0)).xyz;");
      shader.fragmentShader = shader.fragmentShader
        .replace("#include <common>", `#include <common>
varying vec3 vWaterPos;
uniform float uCaustT; uniform float uSurfY; uniform vec2 uHalf; uniform vec3 uTint;
float fcaust(vec2 uv, float time) {
  vec2 p = mod(uv * 6.28318, 6.28318) - 250.0; vec2 i = p; float c = 1.0; float inten = 0.005;
  for (int n = 0; n < 3; n++) { float t = time * (1.0 - (3.5 / float(n + 1))); i = p + vec2(cos(t - i.x) + sin(t + i.y), sin(t - i.y) + cos(t + i.x)); c += 1.0 / length(vec2(p.x / (sin(i.x + t) / inten), p.y / (cos(i.y + t) / inten))); }
  c /= 3.0; c = 1.17 - pow(c, 1.4); return clamp(pow(abs(c), 8.0), 0.0, 1.0);
}`)
        .replace("#include <color_fragment>", `#include <color_fragment>
float wy = uHalf.y - vWaterPos.y;
float wdepth = clamp((wy - uSurfY) / 900.0, 0.0, 1.0);
diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * uTint * 1.6, wdepth * 0.55);`)
        .replace("#include <emissivemap_fragment>", `#include <emissivemap_fragment>
float wc = fcaust(vec2(vWaterPos.x, vWaterPos.z * 0.6 + vWaterPos.y * 0.35) / 220.0, uCaustT * 0.55 + 23.0);
totalEmissiveRadiance += vec3(0.75, 0.95, 1.0) * wc * 0.3 * (0.4 + 0.6 * exp(-max(wy - uSurfY, 0.0) / 420.0)) * max(normal.y * 0.6 + 0.5, 0.0);`);
    };
  }

  /** A physical material for a toy, tinted where it's under the water. `paint` sets its colors from the object's own
   *  position (vObj) when given. */
  private toyMaterial(opts: THREE.MeshPhysicalMaterialParameters, paint?: string) {
    const mat = new THREE.MeshPhysicalMaterial(opts);
    const u = this.toyUniforms;
    mat.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, u);
      shader.vertexShader = shader.vertexShader
        .replace("#include <common>", "#include <common>\nvarying vec3 vWP; varying vec3 vObj;")
        .replace("#include <project_vertex>", "#include <project_vertex>\nvWP = (modelMatrix * vec4(transformed, 1.0)).xyz; vObj = position;");
      shader.fragmentShader = shader.fragmentShader
        .replace("#include <common>", `#include <common>\n${TOY_WATER}\nvarying vec3 vObj;`)
        .replace("#include <color_fragment>", `#include <color_fragment>\n${paint ?? ""}`)
        .replace("#include <opaque_fragment>", `#include <opaque_fragment>
{
  float wd = (uToySurf.y + uToySurf.z * (vWP.x - uToySurf.x)) - vWP.y;
  if (wd > 0.0) {
    // seen through the water: bluer at once (the surface in front of it), more so the deeper it goes, with caustics
    vec3 ab = exp(-wd * vec3(0.012, 0.004, 0.002));
    float ca = causticT(vec2(vWP.x, vWP.z * 0.6 + vWP.y * 0.4) / 60.0, uCaustT * 0.6 + 3.0);
    vec3 under = gl_FragColor.rgb * ab * vec3(0.55, 0.78, 0.92) + vec3(0.55, 0.85, 0.9) * ca * 0.3 * (1.0 - uNight * 0.6);
    gl_FragColor.rgb = mix(under, uDeepLin * 2.2, 0.22 * smoothstep(0.0, 6.0, wd));
  }
  gl_FragColor.rgb = mix(gl_FragColor.rgb, vec3(0.95, 1.0, 1.0), smoothstep(1.6, 0.0, abs(wd)) * 0.55);
}`);
    };
    return mat;
  }

  /** A toy made in 3D, about 50 points across. */
  private toyObject(id: string): THREE.Group {
    const have = this.toys.get(id);
    if (have) return have;
    const g = new THREE.Group();
    if (id === "ball") {
      // a beach ball: six vinyl panels around white caps, with welded seams
      const mat = this.toyMaterial({ color: 0xffffff, roughness: 0.34, clearcoat: 0.9, clearcoatRoughness: 0.18, sheen: 0.2, envMapIntensity: 0.9 }, /* glsl */`
        {
          vec3 pn = normalize(vObj);
          float a = atan(pn.z, pn.x);
          float seg = floor((a + 3.14159265) / 6.2831853 * 6.0);
          vec3 cs[6];
          cs[0] = vec3(0.86, 0.06, 0.05); cs[1] = vec3(0.98, 0.97, 0.94); cs[2] = vec3(0.04, 0.3, 0.84);
          cs[3] = vec3(1.0, 0.74, 0.03); cs[4] = vec3(0.98, 0.97, 0.94); cs[5] = vec3(0.05, 0.62, 0.3);
          vec3 c = cs[int(clamp(seg, 0.0, 5.0))];
          float cap = smoothstep(0.86, 0.88, abs(pn.y));
          c = mix(c, vec3(0.98, 0.97, 0.94), cap);
          float sa = fract((a + 3.14159265) / 6.2831853 * 6.0);
          float seam = (smoothstep(0.012, 0.0, sa) + smoothstep(0.988, 1.0, sa)) * (1.0 - cap) + smoothstep(0.006, 0.0, abs(abs(pn.y) - 0.87));
          c *= 1.0 - seam * 0.25;
          diffuseColor.rgb = c * c;
        }`);
      const ball = new THREE.Mesh(new THREE.SphereGeometry(24, 64, 40), mat);
      ball.name = "spin";
      const roller = new THREE.Group(); roller.name = "roll"; roller.add(ball);
      ball.rotation.x = 0.42; ball.rotation.y = 2.3;
      g.add(roller);
    } else if (id === "ring") {
      // a swim ring in red and white, glossy vinyl
      const mat = this.toyMaterial({ color: 0xffffff, roughness: 0.3, clearcoat: 0.9, clearcoatRoughness: 0.15, envMapIntensity: 0.9 }, /* glsl */`
        { float a = atan(vObj.y, vObj.x); float s = step(0.0, sin(a * 4.0)); vec3 c = mix(vec3(0.98, 0.97, 0.95), vec3(0.86, 0.08, 0.07), s); diffuseColor.rgb = c * c; }`);
      const m = new THREE.Mesh(new THREE.TorusGeometry(18, 7.5, 32, 64), mat); m.rotation.x = -0.55;
      const roller = new THREE.Group(); roller.name = "roll"; roller.add(m);
      g.add(roller);
    } else if (id === "duck") {
      // a rubber duck
      const yellow = this.toyMaterial({ color: new THREE.Color("#ffc61a"), roughness: 0.42, clearcoat: 0.55, clearcoatRoughness: 0.3, sheen: 0.4, sheenColor: new THREE.Color("#fff2b0"), envMapIntensity: 0.7 });
      const orange = this.toyMaterial({ color: new THREE.Color("#ff7a12"), roughness: 0.38, clearcoat: 0.6, envMapIntensity: 0.7 });
      const dark = this.toyMaterial({ color: new THREE.Color("#0d1218"), roughness: 0.12, clearcoat: 1, envMapIntensity: 1 });
      const body = new THREE.Mesh(new THREE.SphereGeometry(19, 40, 28), yellow); body.scale.set(1.3, 0.82, 1); g.add(body);
      const tail = new THREE.Mesh(new THREE.SphereGeometry(9, 24, 16), yellow); tail.scale.set(1.1, 0.7, 0.8); tail.position.set(-21, 8, 0); tail.rotation.z = 0.7; g.add(tail);
      const head = new THREE.Mesh(new THREE.SphereGeometry(12.5, 40, 28), yellow); head.position.set(11, 19, 0); g.add(head);
      const beak = new THREE.Mesh(new THREE.SphereGeometry(6.2, 24, 16), orange); beak.scale.set(1.45, 0.5, 1.05); beak.position.set(23, 16.5, 0); g.add(beak);
      for (const z of [-6.6, 6.6]) {
        const eye = new THREE.Mesh(new THREE.SphereGeometry(2.3, 16, 12), dark); eye.position.set(18.5, 23, z); g.add(eye);
      }
    } else {
      // bubbles: clear spheres of air
      const mat = new THREE.ShaderMaterial({
        transparent: true, depthWrite: false, uniforms: { uNight: this.uniforms.uNight },
        vertexShader: `varying vec3 vN; varying vec3 vV; void main(){ vec4 mv = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }`,
        fragmentShader: `uniform float uNight; varying vec3 vN; varying vec3 vV; void main(){
          float f = 1.0 - max(dot(normalize(vN), normalize(vV)), 0.0);
          float rim = smoothstep(0.35, 0.95, f);
          vec3 N = normalize(vN);
          float hi = pow(max(dot(reflect(-normalize(vV), N), normalize(vec3(-0.35, 0.85, 0.4))), 0.0), 60.0);
          float lens = smoothstep(0.0, -0.6, N.y) * (1.0 - f) * 0.25;
          vec3 film = 0.5 + 0.5 * cos(6.2832 * (vec3(0.0, 0.33, 0.67) + f * 1.4));
          vec3 c = mix(vec3(0.92, 0.99, 1.0), film, 0.25 * rim);
          gl_FragColor = vec4(mix(c, c * vec3(0.7, 0.8, 0.9), uNight), clamp(rim * 0.8 + hi * 1.5 + lens + 0.04, 0.0, 1.0)); }`,
      });
      for (const [x, y, r] of [[0, -4, 13], [15, 11, 8.5], [-4, 19, 6.5], [10, 27, 4.5]] as const) { const s = new THREE.Mesh(new THREE.SphereGeometry(r, 32, 20), mat); s.position.set(x, y, 0); s.userData.x = x; g.add(s); }
    }
    g.visible = false;
    this.scene.add(g);
    this.toys.set(id, g);
    return g;
  }

  private resize(W: number, H: number) {
    if (W === this.W && H === this.H && this.renderer.domElement.width > 0 && this.rt.width > 4) return;
    this.W = W; this.H = H;
    this.renderer.setSize(W, H, false);
    // the soft water at half the drawing size
    const pr = this.renderer.getPixelRatio();
    this.rt.setSize(Math.max(4, Math.round(W * pr * 0.5)), Math.max(4, Math.round(H * pr * 0.5)));
    this.camera.aspect = W / H;
    // at z = 0 one unit is one screen point
    const dist = (H / 2) / Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2));
    this.camera.position.set(0, 0, dist);
    this.camera.near = dist * 0.2; this.camera.far = dist * 4;
    this.camera.updateProjectionMatrix();
    (this.uniforms.uRes.value as THREE.Vector2).set(W, H);
    this.glbUniforms.uHalf.value.set(W / 2, H / 2);
  }

  /** Draws one frame. */
  frame(f: SceneFrame, dt: number) {
    if (this.disposed) return;
    this.resize(Math.max(1, Math.round(f.W)), Math.max(1, Math.round(f.H)));
    const still = f.reduced;
    this.time += still ? 0 : dt;
    this.uniforms.uTime.value = this.time;
    const night = this.uniforms.uNight.value += ((f.night ? 1 : 0) - this.uniforms.uNight.value) * Math.min(1, dt * 4);
    const sh = this.uniforms.uShallow.value as THREE.Color, de = this.uniforms.uDeep.value as THREE.Color;
    sh.copy(DAY.shallow).lerp(NIGHT.shallow, night); de.copy(DAY.deep).lerp(NIGHT.deep, night);
    this.fishShared.uShallow.value.copy(sh); this.fishShared.uDeep.value.copy(de);
    this.fishShared.uNight.value = night;
    this.toyUniforms.uNight.value = night;
    this.toyUniforms.uDeepLin.value.copy(de).convertSRGBToLinear();
    this.hemi.intensity = 1.5 - night * 0.9; this.sunLight.intensity = 2.6 - night * 1.9;
    const su = this.uniforms.uSurf.value as number[], bu = this.uniforms.uBack.value as number[];
    let mean = 0;
    for (let i = 0; i < SURF_N; i++) { su[i] = f.surf[i]; bu[i] = f.back[i]; this.surfArr[i] = f.surf[i]; mean += f.surf[i]; }
    mean /= SURF_N;
    this.fishShared.uCaustT.value = this.time;
    this.fishShared.uSurfY.value = this.H / 2 - mean;
    this.glbUniforms.uCaustT.value = this.time;
    this.glbUniforms.uSurfY.value = mean;
    this.glbUniforms.uTint.value.setRGB(0.24 - night * 0.13, 0.61 - night * 0.25, 0.81 - night * 0.3);
    this.toyUniforms.uCaustT.value = this.time;

    this.drawPet(f, dt);
    this.drawToy(f, dt);
    this.drawBubbles(f, dt, still);
    this.drawDrops(dt);

    const r = this.renderer;
    r.setRenderTarget(this.rt);
    r.setClearColor(0x000000, 0); r.clear();
    r.render(this.waterScene, this.quadCam);
    r.setRenderTarget(null);
    r.clear();
    r.render(this.composeScene, this.quadCam);
    r.clearDepth();
    r.render(this.scene, this.camera);
  }

  private drawPet(f: SceneFrame, dt: number) {
    const want = f.pet?.model ?? "";
    if (want && (!this.pet || this.pet.model !== want) && this.loadingModel !== want) {
      this.loadingModel = want;
      this.makePet(want).then((p) => {
        if (this.disposed || this.loadingModel !== want) { p.fish?.dispose(); return; }
        if (this.pet) { this.scene.remove(this.pet.root); this.pet.fish?.dispose(); }
        this.pet = p; this.scene.add(p.root); this.loadingModel = "";
      }).catch(() => { this.loadingModel = ""; });
    }
    if (!f.pet || !this.pet || this.pet.model !== want) { if (this.pet) this.pet.root.visible = !!f.pet && this.pet.model === want; return; }
    const P = f.pet, pet = this.pet;
    pet.root.visible = true;
    pet.root.position.set(P.x - this.W / 2, this.H / 2 - P.y, 0);
    pet.root.scale.setScalar(P.length / pet.baseLen);
    // yaw outermost (which way it faces, through facing you), then pitch about its own side, then bank
    pet.orient.rotation.set(P.roll, P.yaw - Math.PI / 2, P.pitch, "YZX");
    if (pet.fish) {
      const u = pet.fish.uniforms;
      u.uAmp.value = P.amp; u.uPhase.value = P.phase; u.uBend.value = P.bend; u.uFin.value = P.fin; u.uScull.value = P.scull;
      u.uTime.value = this.time; u.uWeak.value = P.weak;
    } else {
      if (pet.mixer && pet.action) {
        const pace = f.reduced ? 0.25 : (0.35 + P.freq * 0.42) * (1 - P.weak * 0.45);
        pet.action.timeScale += (pace - pet.action.timeScale) * Math.min(1, dt * 3);
        pet.mixer.update(dt);
      }
      const k = P.weak * 0.6;
      for (let i = 0; i < pet.mats.length; i++) {
        const c = pet.colors[i], gray = (c.r + c.g + c.b) / 3;
        pet.mats[i].color.setRGB(c.r + (gray - c.r) * k, c.g + (gray - c.g) * k, c.b + (gray - c.b) * k);
      }
    }
  }

  private drawToy(f: SceneFrame, dt: number) {
    const id = f.toy?.id ?? "";
    const shadow = this.uniforms.uShadow.value as THREE.Vector4;
    if (this.toyNow && (!id || this.toyNow !== this.toys.get(id))) { this.toyNow.visible = false; this.toyNow = null; }
    if (!f.toy) { shadow.w = 0; return; }
    const o = this.toyObject(id);
    this.toyNow = o; o.visible = true;
    const T = f.toy;
    o.position.set(T.x - this.W / 2, this.H / 2 - T.y, 0);
    // where the surface crosses it (the water's tint below that line), in scene units
    const sy = this.surfAt(T.x), slope = (this.surfAt(T.x + 12) - this.surfAt(T.x - 12)) / 24;
    this.toyUniforms.uToySurf.value.set(T.x - this.W / 2, this.H / 2 - sy, -slope);
    const roll = o.getObjectByName("roll");
    if (id === "ball") {
      o.rotation.z = -T.tilt * 0.6;
      if (roll) roll.rotation.z = -T.rot;
      const spin = o.getObjectByName("spin");
      if (spin && !f.reduced) spin.rotation.y += dt * 0.25;
    } else if (id === "ring") {
      o.rotation.z = 0;
      if (roll) { roll.rotation.z = -T.rot; roll.rotation.y = Math.sin(this.time * 0.6) * 0.3; }
    } else if (id === "duck") {
      o.rotation.z = -T.tilt * 0.8;
      o.rotation.y = -0.55 + Math.sin(this.time * 0.7) * 0.2;
    } else {
      for (let i = 0; i < o.children.length; i++) { const c = o.children[i]; c.position.x = (c.userData.x as number) + Math.sin(this.time * 3 + i) * 1.5; c.scale.set(1 + Math.sin(this.time * 7 + i) * 0.04, 1 - Math.sin(this.time * 7 + i) * 0.04, 1); }
    }
    // floating toys shade the water under them
    const floating = id === "ball" || id === "duck";
    const near = Math.abs(T.y - sy) < 60;
    shadow.set(T.x, T.y + 10, id === "duck" ? 30 : 24, floating && near ? 1 : 0);
  }

  private spawnBubble(x: number, y: number, r: number, v: number) {
    for (let i = 0; i < BUBBLES; i++) {
      const b = this.bubbleData[i];
      if (b.live) continue;
      b.live = true; b.x = x; b.x0 = x; b.y = y; b.r = r; b.v = v; b.ph = Math.random() * 6.28;
      return;
    }
  }

  private drawBubbles(f: SceneFrame, dt: number, still: boolean) {
    const W = f.W, H = f.H;
    if (!still) {
      // two streams rising from below, in uneven trains, and now and then one on its own
      for (let k = 0; k < this.streams.length; k++) {
        const s = this.streams[k];
        s.t -= dt;
        if (s.t <= 0) {
          this.spawnBubble(W * s.x + (Math.random() - 0.5) * 6, H + 8, 1.2 + Math.random() * 2.8, -30);
          s.t = Math.random() < 0.15 ? 0.9 + Math.random() * 1.6 : 0.12 + Math.random() * 0.35;
        }
      }
      if (Math.random() < dt * 0.9) this.spawnBubble(Math.random() * W, H + 8, 0.8 + Math.random() * 1.6, -20);
    }
    const pos = this.bubbles.geometry.getAttribute("position") as THREE.BufferAttribute;
    const size = this.bubbles.geometry.getAttribute("size") as THREE.BufferAttribute;
    const alpha = this.bubbles.geometry.getAttribute("alpha") as THREE.BufferAttribute;
    const wob = this.bubbles.geometry.getAttribute("wob") as THREE.BufferAttribute;
    for (let i = 0; i < BUBBLES; i++) {
      const b = this.bubbleData[i];
      if (!b.live) { alpha.setX(i, 0); size.setX(i, 0); continue; }
      if (!still) {
        // buoyancy: they speed up toward a top speed that's higher for bigger bubbles, and grow as they rise
        const top = 38 + b.r * 24;
        b.v += (-top - b.v) * Math.min(1, dt * 1.4);
        b.y += b.v * dt;
        b.r *= 1 + dt * 0.012;
        b.ph += dt * (5 + b.r * 1.5);
        // big ones zig-zag
        b.x = b.x0 + Math.sin(b.ph * 0.5) * Math.max(0, b.r - 2.2) * 1.6 + Math.sin(b.ph * 0.13) * 3;
      }
      const sy = this.surfAt(b.x);
      if (b.y < sy + b.r) {
        if (!still && b.r > 2.6) this.ripple(b.x, sy + 3, 0.15);
        b.live = false; alpha.setX(i, 0); size.setX(i, 0); continue;
      }
      pos.setXYZ(i, b.x - this.W / 2, this.H / 2 - b.y, 5);
      size.setX(i, b.r * 2 + 1.5);
      alpha.setX(i, Math.min(1, (b.y - sy) / 30) * Math.min(1, (H + 8 - b.y) / 30 + 0.2) * 0.9);
      wob.setX(i, Math.sin(b.ph * 1.3) * Math.min(0.12, b.r * 0.025));
    }
    pos.needsUpdate = true; size.needsUpdate = true; alpha.needsUpdate = true; wob.needsUpdate = true;
  }

  private drawDrops(dt: number) {
    const D = this.dropData;
    const pos = this.drops.geometry.getAttribute("position") as THREE.BufferAttribute;
    const size = this.drops.geometry.getAttribute("size") as THREE.BufferAttribute;
    const alpha = this.drops.geometry.getAttribute("alpha") as THREE.BufferAttribute;
    for (let k = D.length - 1; k >= 0; k--) {
      const d = D[k];
      d.vy += 900 * dt; d.x += d.vx * dt; d.y += d.vy * dt; d.life -= dt * 0.9;
      if (d.life <= 0 || (d.vy > 0 && d.y > this.surfAt(d.x) + 4)) { D.splice(k, 1); }
    }
    for (let i = 0; i < DROPS; i++) {
      const d = D[i];
      if (!d) { alpha.setX(i, 0); continue; }
      pos.setXYZ(i, d.x - this.W / 2, this.H / 2 - d.y, 20); size.setX(i, d.s); alpha.setX(i, Math.min(1, d.life * 1.5) * 0.95);
    }
    pos.needsUpdate = true; size.needsUpdate = true; alpha.needsUpdate = true;
  }

  /** Draws one fish or toy alone on a clear background, lit as in the water, `px` pixels square (the pictures of them
   *  in the buttons and the pet sheet are made with this, so they match what swims: client/src/pages/fit/waterArt). */
  async renderStill(kind: "pet" | "toy", id: string, px: number): Promise<void> {
    this.renderer.setPixelRatio(1);
    this.resize(px, px);
    this.veil.visible = false; this.bubbles.visible = false; this.drops.visible = false;
    this.fishShared.uSurfY.value = -1e5; this.toyUniforms.uToySurf.value.set(0, -1e5, 0);
    this.fishShared.uCaustT.value = 4.2; this.toyUniforms.uCaustT.value = 4.2;
    this.toyUniforms.uDeepLin.value.copy(DAY.deep).convertSRGBToLinear();
    if (kind === "pet") {
      const p = await this.makePet(id);
      this.scene.add(p.root);
      p.root.scale.setScalar(px * 0.82 / p.baseLen);
      p.orient.rotation.set(0.05, -Math.PI / 2 + 0.38 - Math.PI / 2, 0.04, "YZX");
      if (p.fish) { const u = p.fish.uniforms; u.uAmp.value = 0.06; u.uPhase.value = 1.2; u.uBend.value = 0.08; u.uFin.value = 1; u.uScull.value = 0.7; }
    } else {
      const o = this.toyObject(id); o.visible = true;
      o.scale.setScalar(px / 64);
      if (id === "duck") o.rotation.y = -0.6;
    }
    this.renderer.setClearColor(0x000000, 0);
    this.renderer.setRenderTarget(null);
    this.renderer.clear();
    this.renderer.render(this.scene, this.camera);
  }

  dispose() {
    this.disposed = true;
    this.pet?.fish?.dispose();
    this.scene.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh || (o as THREE.Points).isPoints) { m.geometry?.dispose(); const mat = m.material as THREE.Material | THREE.Material[]; (Array.isArray(mat) ? mat : [mat]).forEach((x) => x?.dispose()); } });
    this.waterScene.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) (m.material as THREE.Material).dispose(); });
    this.composeScene.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) (m.material as THREE.Material).dispose(); });
    this.rt.dispose();
    this.envTex?.dispose();
    this.renderer.dispose();
  }
}

/** Whether this phone can draw the WebGL water (else the Ocean draws the flat one). */
export function canUseWebGL(): boolean {
  try {
    const c = document.createElement("canvas");
    return !!c.getContext("webgl2");
  } catch { return false; }
}
