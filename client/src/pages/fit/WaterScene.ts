// Water's ocean drawn with WebGL (three.js), loaded only when Water opens (the owner, Jan 2, 2027: "the graphics and
// animations of the FISH AND WATER IS HORRIBLE ... I NEED A MAJOR UPDATE"). WaterPet.tsx's Ocean still decides where
// everything is (the level, the surface's waves, the pet's swimming, the toy, your touches); this draws it:
//  - the water: light aqua at the surface to deep blue below, a moving surface with a bright edge and the far swell
//    behind it, soft caustic light that plays over everything, light rays from the surface, specks drifting in the
//    water, rising bubbles, and rings that spread out from each touch;
//  - the pet: a 3D animal (Quaternius's Animated Fish Pack, CC0) playing its own swimming motion, faster when it swims
//    fast, turning to face where it goes, banking into turns, pitching up and down, wiggling when petted, lit by the
//    same caustics and tinted bluer the deeper it is;
//  - the toys, made here in 3D (a beach ball, a ring, a duck, a cluster of bubbles);
//  - splashes of drops when a pour lands.
// Screen points map one to one onto the scene (the camera sees exactly the screen at z = 0), so the Ocean's numbers are
// used as they are. It draws at most at 2x, stops when the page is hidden, and holds still with Reduce Motion.
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { mergeVertices } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import clownfishUrl from "@/assets/water-pets/models/clownfish.glb?url";
import bluetangUrl from "@/assets/water-pets/models/bluetang.glb?url";
import snapperUrl from "@/assets/water-pets/models/snapper.glb?url";
import dolphinUrl from "@/assets/water-pets/models/dolphin.glb?url";
import mantaUrl from "@/assets/water-pets/models/manta.glb?url";
import sharkUrl from "@/assets/water-pets/models/shark.glb?url";
import whaleUrl from "@/assets/water-pets/models/whale.glb?url";

const MODELS: Record<string, string> = {
  clownfish: clownfishUrl, bluetang: bluetangUrl, snapper: snapperUrl, dolphin: dolphinUrl, manta: mantaUrl, shark: sharkUrl, whale: whaleUrl,
};

/** How a model is turned to look its best from the side (the manta ray would be a thin line edge-on). */
const POSES: Record<string, { roll: number }> = { manta: { roll: -1.05 } };
/** Where each animal's eyes go (the models have none): how far back from the nose and up from the middle, as shares
 *  of its length and height, and their size as a share of its length. */
const EYES: Record<string, { back: number; up: number; size: number }> = {
  clownfish: { back: 0.13, up: 0.08, size: 0.05 },
  bluetang: { back: 0.1, up: 0.1, size: 0.042 },
  snapper: { back: 0.13, up: 0.04, size: 0.034 },
  dolphin: { back: 0.13, up: 0.02, size: 0.018 },
  shark: { back: 0.16, up: -0.04, size: 0.02 },
  whale: { back: 0.2, up: 0.0, size: 0.018 },
};

/** Points along the surface the Ocean sends each frame (its heights in screen points). */
export const SURF_N = 64;
const RIPS = 8;

export type SceneFrame = {
  W: number; H: number;
  /** The surface's height at SURF_N points evenly across the screen (screen points from the top). */
  surf: Float32Array;
  /** The far swell behind the surface, the same way. */
  back: Float32Array;
  night: boolean;
  reduced: boolean;
  pet: null | {
    model: string; x: number; y: number; face: -1 | 1; tilt: number; speed: number; top: number;
    /** Its length on screen, in points. */
    length: number; dragging: boolean; resting: boolean; weak: number;
  };
  toy: null | { id: string; x: number; y: number; angle: number };
};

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

// Soft moving caustic light (after Dave Hoskins's tileable water caustic).
float caustic(vec2 uv, float time) {
  vec2 p = mod(uv * 6.28318, 6.28318) - 250.0;
  vec2 i = p;
  float c = 1.0;
  float inten = 0.005;
  for (int n = 0; n < 4; n++) {
    float t = time * (1.0 - (3.5 / float(n + 1)));
    i = p + vec2(cos(t - i.x) + sin(t + i.y), sin(t - i.y) + cos(t + i.x));
    c += 1.0 / length(vec2(p.x / (sin(i.x + t) / inten), p.y / (cos(i.y + t) / inten)));
  }
  c /= 4.0;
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
    if (age < 0.0 || age > 1.6) continue;
    vec2 d = p - r.xy;
    d.y *= 2.1;
    float dist = length(d);
    float rad = age * 170.0 + 6.0;
    float w = 2.5 + age * 7.0;
    float fade = (1.0 - age / 1.6);
    float ring = exp(-pow((dist - rad) / w, 2.0)) + 0.55 * exp(-pow((dist - rad * 0.62) / (w * 0.9), 2.0));
    glow += ring * fade * fade * r.w;
    bend += sin((dist - rad) * 0.25) * exp(-pow((dist - rad) / (w * 2.5), 2.0)) * fade * r.w;
  }
  return vec2(glow, bend);
}
`;

const WATER_VS = /* glsl */`
varying vec2 vUv;
void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }
`;

/** The water behind everything. */
const WATER_FS = /* glsl */`
precision highp float;
${COMMON}
varying vec2 vUv;

float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }

void main() {
  vec2 p = vec2(vUv.x * uRes.x, (1.0 - vUv.y) * uRes.y);
  float sy = curve(uSurf, p.x);
  float by = curve(uBack, p.x);
  float d = p.y - sy;

  vec3 skyTop = mix(vec3(0.78, 0.92, 0.97), vec3(0.30, 0.55, 0.70), uNight);
  // the far swell, between it and the surface: lighter, as water seen from a little above
  if (d < 0.0) {
    if (p.y < by) { gl_FragColor = vec4(0.0); return; }
    vec3 far = mix(vec3(0.62, 0.86, 0.95), vec3(0.25, 0.55, 0.72), uNight);
    float shimmer = 0.5 + 0.5 * sin(p.x * 0.09 + uTime * 1.3 + p.y * 0.6);
    far += 0.05 * shimmer;
    float edge = smoothstep(1.6, 0.0, abs(p.y - by));
    far = mix(far, vec3(1.0), edge * 0.55);
    gl_FragColor = vec4(far, 0.92);
    return;
  }

  float H = uRes.y;
  float depth = clamp(d / (H * 0.95), 0.0, 1.0);
  vec3 c0 = mix(vec3(0.55, 0.85, 0.94), vec3(0.20, 0.50, 0.68), uNight);
  vec3 c1 = mix(vec3(0.27, 0.66, 0.86), vec3(0.11, 0.37, 0.56), uNight);
  vec3 c2 = mix(vec3(0.10, 0.44, 0.69), vec3(0.05, 0.23, 0.40), uNight);
  vec3 c3 = mix(vec3(0.04, 0.27, 0.49), vec3(0.02, 0.12, 0.24), uNight);
  vec3 col = depth < 0.18 ? mix(c0, c1, depth / 0.18) : depth < 0.55 ? mix(c1, c2, (depth - 0.18) / 0.37) : mix(c2, c3, (depth - 0.55) / 0.45);

  vec2 rg = rings(p);
  // light rays slanting down from the surface
  float slant = p.x + d * 0.32;
  float rays = 0.0;
  rays += smoothstep(0.55, 1.0, sin(slant * 0.021 + uTime * 0.23) * 0.5 + 0.5) * 0.55;
  rays += smoothstep(0.6, 1.0, sin(slant * 0.047 - uTime * 0.31 + 1.7) * 0.5 + 0.5) * 0.35;
  rays += smoothstep(0.7, 1.0, sin(slant * 0.013 + uTime * 0.11 + 4.0) * 0.5 + 0.5) * 0.4;
  col += vec3(0.85, 0.97, 1.0) * rays * exp(-d / 330.0) * smoothstep(0.0, 40.0, d) * 0.16;

  // caustics: strongest just under the surface, softer with depth
  vec2 cuv = vec2(p.x, p.y * 1.35) / 330.0 + vec2(rg.y * 0.012);
  float ca = caustic(cuv, uTime * 0.45 + 23.0);
  float cb = caustic(cuv * 1.7 + 3.1, uTime * 0.36 + 7.0);
  float caust = (ca * 0.6 + cb * 0.4);
  caust = pow(caust, 1.35) * (0.55 + 0.45 * sin(p.x * 0.0045 + uTime * 0.1) * sin(p.y * 0.006 - uTime * 0.08 + 1.3));
  float cfade = smoothstep(4.0, 70.0, d) * (0.1 + 0.9 * exp(-d / 240.0));
  col += vec3(0.9, 1.0, 1.0) * caust * cfade * 0.2;

  // the underside of the surface: a bright band that shimmers, then the bright edge itself
  float band = exp(-d / 9.0) * (0.55 + 0.45 * sin(p.x * 0.11 - uTime * 2.2 + sin(p.x * 0.031 + uTime) * 2.0));
  col = mix(col, vec3(0.93, 0.99, 1.0), band * 0.42);
  col = mix(col, vec3(1.0), smoothstep(1.7, 0.0, d) * 0.95);

  // drifting specks in the water
  vec2 g = p / 22.0 + vec2(uTime * 0.05, -uTime * 0.11);
  vec2 cell = floor(g);
  vec2 off = vec2(hash(cell), hash(cell + 7.3));
  float spk = smoothstep(0.09, 0.0, length(fract(g) - off)) * step(0.82, hash(cell + 3.1));
  col += vec3(0.9, 1.0, 1.0) * spk * 0.22 * smoothstep(20.0, 80.0, d) * (0.5 + 0.5 * sin(uTime * 2.0 + hash(cell) * 6.28));

  // the rings from touches
  col += vec3(1.0) * rg.x * 0.42;
  // a soft vignette at the sides and deep down
  float vx = abs(vUv.x - 0.5) * 2.0;
  col *= 1.0 - 0.10 * vx * vx - 0.12 * depth * depth;
  gl_FragColor = vec4(col, 1.0);
}
`;

/** Over the animal: the surface's bright edge and rings again, so an animal near the top looks under the water. */
const VEIL_FS = /* glsl */`
precision highp float;
${COMMON}
varying vec2 vUv;
void main() {
  vec2 p = vec2(vUv.x * uRes.x, (1.0 - vUv.y) * uRes.y);
  float sy = curve(uSurf, p.x);
  float d = p.y - sy;
  if (d < -1.0) { gl_FragColor = vec4(0.0); return; }
  float edge = smoothstep(1.8, 0.0, abs(d));
  float band = exp(-max(d, 0.0) / 7.0) * 0.28;
  float a = clamp(edge * 0.85 + band + rings(p).x * 0.25, 0.0, 1.0);
  gl_FragColor = vec4(vec3(1.0), a);
}
`;

/* ─────────────── the scene ─────────────── */

type Pet = {
  model: string; root: THREE.Group; pitch: THREE.Group; yaw: THREE.Group; roll: THREE.Group;
  mixer: THREE.AnimationMixer | null; action: THREE.AnimationAction | null;
  baseLen: number; mats: THREE.MeshStandardMaterial[]; colors: THREE.Color[];
  yawNow: number; yawVel: number; rollNow: number; wiggle: number;
};

export class WaterScene {
  readonly renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  /** The water, drawn first in its own pass (it has see-through sky, so it can't share the animal's pass). */
  private back = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(30, 1, 1, 10000);
  private uniforms: Record<string, THREE.IUniform>;
  private water: THREE.Mesh;
  private veil: THREE.Mesh;
  private loader = new GLTFLoader();
  private cache = new Map<string, Promise<THREE.Group & { userData: { clips: THREE.AnimationClip[] } }>>();
  private pet: Pet | null = null;
  private loadingModel = "";
  private toys = new Map<string, THREE.Object3D>();
  private toyNow: THREE.Object3D | null = null;
  private bubbles: THREE.Points;
  private bubbleData: { x: number; y: number; s: number; v: number; ph: number }[] = [];
  private drops: THREE.Points;
  private dropData: { x: number; y: number; vx: number; vy: number; life: number; s: number }[] = [];
  private rip = 0;
  private time = 0;
  private W = 390; private H = 844;
  private fishUniforms = { uCaustT: { value: 0 }, uSurfY: { value: 300 }, uHalf: { value: new THREE.Vector2(195, 422) }, uTint: { value: new THREE.Color("#2a87bb") } };
  private lastSurfY = 300;
  private disposed = false;

  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, premultipliedAlpha: false, powerPreference: "high-performance" });
    this.renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    // colors stay true (ACES turned the clownfish brown)
    this.renderer.toneMapping = THREE.NeutralToneMapping;
    this.renderer.toneMappingExposure = 1.0;
    this.renderer.setClearColor(0x000000, 0);

    this.uniforms = {
      uRes: { value: new THREE.Vector2(390, 844) },
      uTime: { value: 0 },
      uNight: { value: 0 },
      uSurf: { value: new Array(SURF_N).fill(300) },
      uBack: { value: new Array(SURF_N).fill(293) },
      uRip: { value: Array.from({ length: RIPS }, () => new THREE.Vector4(0, 0, -1, 0)) },
    };
    const quad = new THREE.PlaneGeometry(2, 2);
    const waterMat = new THREE.ShaderMaterial({ uniforms: this.uniforms, vertexShader: WATER_VS, fragmentShader: WATER_FS, transparent: true, depthTest: false, depthWrite: false });
    this.water = new THREE.Mesh(quad, waterMat);
    this.water.frustumCulled = false; this.water.renderOrder = -10;
    this.back.add(this.water);
    this.renderer.autoClear = false;
    const veilMat = new THREE.ShaderMaterial({ uniforms: this.uniforms, vertexShader: WATER_VS, fragmentShader: VEIL_FS, transparent: true, depthTest: false, depthWrite: false });
    this.veil = new THREE.Mesh(quad, veilMat);
    this.veil.frustumCulled = false; this.veil.renderOrder = 10;
    this.scene.add(this.veil);

    // light: a bright sky above, deep blue below, the sun from above and a soft rim from behind
    this.scene.add(new THREE.HemisphereLight(0xf2fbff, 0x2a6688, 2.2));
    const sun = new THREE.DirectionalLight(0xffffff, 2.8); sun.position.set(120, 600, 380); this.scene.add(sun);
    const rim = new THREE.DirectionalLight(0x9fe6ff, 1.1); rim.position.set(-300, 120, -400); this.scene.add(rim);
    const fill = new THREE.DirectionalLight(0xbfe9ff, 0.5); fill.position.set(0, -300, 500); this.scene.add(fill);

    // rising bubbles
    const bGeo = new THREE.BufferGeometry();
    bGeo.setAttribute("position", new THREE.BufferAttribute(new Float32Array(40 * 3), 3));
    bGeo.setAttribute("size", new THREE.BufferAttribute(new Float32Array(40), 1));
    bGeo.setAttribute("alpha", new THREE.BufferAttribute(new Float32Array(40), 1));
    this.bubbles = new THREE.Points(bGeo, this.spriteMaterial(true));
    this.bubbles.frustumCulled = false; this.bubbles.renderOrder = 5;
    this.scene.add(this.bubbles);
    // splash drops
    const dGeo = new THREE.BufferGeometry();
    dGeo.setAttribute("position", new THREE.BufferAttribute(new Float32Array(60 * 3), 3));
    dGeo.setAttribute("size", new THREE.BufferAttribute(new Float32Array(60), 1));
    dGeo.setAttribute("alpha", new THREE.BufferAttribute(new Float32Array(60), 1));
    this.drops = new THREE.Points(dGeo, this.spriteMaterial(false));
    this.drops.frustumCulled = false; this.drops.renderOrder = 11;
    this.scene.add(this.drops);
  }

  /** Round sprites: a bubble (a thin bright ring with a highlight) or a drop of water. */
  private spriteMaterial(bubble: boolean) {
    return new THREE.ShaderMaterial({
      transparent: true, depthTest: false, depthWrite: false,
      uniforms: { uDpr: { value: this.renderer.getPixelRatio() } },
      vertexShader: /* glsl */`
        attribute float size; attribute float alpha; varying float vA; uniform float uDpr;
        void main() { vA = alpha; vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mv; gl_PointSize = size * uDpr; }`,
      fragmentShader: bubble ? /* glsl */`
        varying float vA;
        void main() {
          vec2 q = gl_PointCoord - 0.5; float r = length(q) * 2.0;
          if (r > 1.0) discard;
          float ring = smoothstep(0.62, 0.9, r) * smoothstep(1.0, 0.9, r);
          float hi = smoothstep(0.32, 0.0, length(q - vec2(-0.16, -0.18)));
          float a = (ring * 0.85 + hi * 0.9 + 0.08) * vA;
          gl_FragColor = vec4(vec3(1.0), a);
        }` : /* glsl */`
        varying float vA;
        void main() {
          vec2 q = gl_PointCoord - 0.5; float r = length(q) * 2.0;
          if (r > 1.0) discard;
          float a = smoothstep(1.0, 0.55, r) * vA;
          vec3 c = mix(vec3(0.75, 0.93, 1.0), vec3(1.0), smoothstep(0.5, 0.0, length(q - vec2(-0.12, -0.15))));
          gl_FragColor = vec4(c, a);
        }`,
    });
  }

  /** A ring spreading from (x, y), strength about 0.3–1.2. */
  ripple(x: number, y: number, strength = 1) {
    const v = (this.uniforms.uRip.value as THREE.Vector4[])[this.rip++ % RIPS];
    v.set(x, y, this.time, Math.max(0.1, Math.min(1.5, strength)));
  }

  /** Drops thrown up where water lands on the surface at x. */
  splash(x: number, strength = 1) {
    const sy = this.surfAt(x);
    const n = Math.round(10 + strength * 12);
    for (let i = 0; i < n; i++) {
      const a = -Math.PI / 2 + (Math.random() - 0.5) * 1.9;
      const sp = (140 + Math.random() * 260) * (0.6 + strength * 0.5);
      this.dropData.push({ x: x + (Math.random() - 0.5) * 30, y: sy - 2, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 1, s: 3 + Math.random() * 5 });
    }
    if (this.dropData.length > 60) this.dropData.splice(0, this.dropData.length - 60);
    this.ripple(x, sy + 6, 1.1);
  }

  /** The pet was petted: a happy wiggle. */
  wiggle() { if (this.pet) this.pet.wiggle = 1; }

  private surfArr: number[] = new Array(SURF_N).fill(300);
  private surfAt(x: number) {
    const f = Math.max(0, Math.min(1, x / this.W)) * (SURF_N - 1), i = Math.floor(f), t = f - i;
    return this.surfArr[i] * (1 - t) + this.surfArr[Math.min(SURF_N - 1, i + 1)] * t;
  }

  private loadModel(name: string) {
    let p = this.cache.get(name);
    if (!p) {
      p = new Promise((resolve, reject) => {
        const url = MODELS[name] ?? MODELS.clownfish;
        this.loader.load(url, (g) => {
          const root = g.scene as THREE.Group & { userData: { clips: THREE.AnimationClip[] } };
          root.userData.clips = g.animations;
          resolve(root);
        }, undefined, reject);
      });
      this.cache.set(name, p);
    }
    return p;
  }

  /** The pet's model, made ready: smooth, a little glossy (wet), lit by the caustics and tinted by depth. */
  private async makePet(name: string): Promise<Pet> {
    const src = await this.loadModel(name);
    // a fresh copy (skinned meshes need their own skeleton)
    const { clone } = await import("three/examples/jsm/utils/SkeletonUtils.js");
    const model = clone(src) as THREE.Group;
    const mats: THREE.MeshStandardMaterial[] = [];
    const colors: THREE.Color[] = [];
    model.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      // smooth shading: the same corners share one normal
      const g = m.geometry.clone();
      g.deleteAttribute("normal");
      if (g.getAttribute("uv")) g.deleteAttribute("uv");
      const merged = mergeVertices(g, 1e-4);
      merged.computeVertexNormals();
      m.geometry = merged;
      const old = m.material as THREE.MeshStandardMaterial;
      const mat = new THREE.MeshPhysicalMaterial({
        color: old.color.clone(), roughness: 0.38, metalness: 0.0, clearcoat: 0.55, clearcoatRoughness: 0.32, sheen: 0.25, sheenColor: new THREE.Color("#cdefff"),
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
    const roll = new THREE.Group(); roll.add(model);
    // the manta is seen from a little above, so its wings show
    const pose = POSES[name];
    if (pose) { model.rotation.z = pose.roll; }
    const yaw = new THREE.Group(); yaw.add(roll);
    const pitch = new THREE.Group(); pitch.add(yaw);
    const root = new THREE.Group(); root.add(pitch);
    const clips = src.userData.clips ?? [];
    const mixer = clips.length ? new THREE.AnimationMixer(model) : null;
    const action = mixer && clips[0] ? mixer.clipAction(clips[0]) : null;
    action?.play();
    if (action) action.time = Math.random() * clips[0].duration;
    return { model: name, root, pitch, yaw, roll, mixer, action, baseLen: Math.max(size.z, 0.001), mats, colors, yawNow: Math.PI / 2, yawVel: 0, rollNow: 0, wiggle: 0 };
  }

  /** Dark glossy eyes with a white catch-light, set into the surface on both sides and riding the head's bone. */
  private addEyes(model: THREE.Object3D, box: THREE.Box3, name: string) {
    const e = EYES[name]; if (!e) return;
    const size = box.getSize(new THREE.Vector3());
    const len = size.z, r = Math.max(0.0001, len * e.size);
    const z = box.max.z - len * e.back, y = (box.min.y + box.max.y) / 2 + size.y * e.up;
    const meshes: THREE.Object3D[] = []; model.traverse((o) => { if ((o as THREE.Mesh).isMesh) meshes.push(o); });
    const bones: THREE.Bone[] = []; model.traverse((o) => { if ((o as THREE.Bone).isBone) bones.push(o as THREE.Bone); });
    const ray = new THREE.Raycaster();
    const eyeMat = new THREE.MeshPhysicalMaterial({ color: "#0b0f14", roughness: 0.12, clearcoat: 1, clearcoatRoughness: 0.05 });
    const ringMat = new THREE.MeshStandardMaterial({ color: "#f3f6f7", roughness: 0.5 });
    const glintMat = new THREE.MeshBasicMaterial({ color: "#ffffff" });
    // find the surface on one side, and mirror it (the models are symmetric)
    ray.set(new THREE.Vector3(Math.abs(box.max.x) + Math.abs(box.min.x) + 10, y, z), new THREE.Vector3(-1, 0, 0));
    const hit = ray.intersectObjects(meshes, false)[0];
    if (!hit) return;
    for (const side of [1, -1]) {
      const point = new THREE.Vector3(side * Math.abs(hit.point.x), hit.point.y, hit.point.z);
      const eye = new THREE.Group();
      const white = new THREE.Mesh(new THREE.SphereGeometry(r * 1.32, 20, 14), ringMat); white.scale.set(0.45, 1, 1); eye.add(white);
      const ball = new THREE.Mesh(new THREE.SphereGeometry(r, 20, 14), eyeMat); ball.scale.set(0.6, 1, 1); ball.position.x = side * r * 0.2; eye.add(ball);
      const glint = new THREE.Mesh(new THREE.SphereGeometry(r * 0.3, 10, 8), glintMat); glint.position.set(side * r * 0.62, r * 0.38, r * 0.3); eye.add(glint);
      eye.position.copy(point).add(new THREE.Vector3(side * r * 0.15, 0, 0));
      model.add(eye);
      // ride the nearest bone, so the eye moves with the head
      let best: THREE.Bone | null = null, bestD = Infinity;
      const wp = eye.getWorldPosition(new THREE.Vector3());
      for (const b of bones) { const d = b.getWorldPosition(new THREE.Vector3()).distanceTo(wp); if (d < bestD) { bestD = d; best = b; } }
      if (best) best.attach(eye);
    }
  }

  /** Adds the water's moving caustic light and a bluer tint with depth to a material's shader. */
  private lightByWater(mat: THREE.MeshPhysicalMaterial) {
    const u = this.fishUniforms;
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
  for (int n = 0; n < 4; n++) { float t = time * (1.0 - (3.5 / float(n + 1))); i = p + vec2(cos(t - i.x) + sin(t + i.y), sin(t - i.y) + cos(t + i.x)); c += 1.0 / length(vec2(p.x / (sin(i.x + t) / inten), p.y / (cos(i.y + t) / inten))); }
  c /= 4.0; c = 1.17 - pow(c, 1.4); return clamp(pow(abs(c), 8.0), 0.0, 1.0);
}`)
        .replace("#include <color_fragment>", `#include <color_fragment>
float wy = uHalf.y - vWaterPos.y;
float wdepth = clamp((wy - uSurfY) / 900.0, 0.0, 1.0);
diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * uTint * 1.6, wdepth * 0.55);`)
        .replace("#include <emissivemap_fragment>", `#include <emissivemap_fragment>
vec2 wpx = vec2(vWaterPos.x + uHalf.x, wy);
float wc = fcaust(vec2(wpx.x, wpx.y * 1.15) / 250.0, uCaustT * 0.55 + 23.0);
totalEmissiveRadiance += vec3(0.75, 0.95, 1.0) * wc * 0.22 * (0.4 + 0.6 * exp(-max(wy - uSurfY, 0.0) / 420.0)) * max(normal.y * 0.6 + 0.5, 0.0);`);
    };
  }

  /** A toy made in 3D, about 56 points across. */
  private toyObject(id: string): THREE.Object3D {
    const have = this.toys.get(id);
    if (have) return have;
    const g = new THREE.Group();
    const std = (c: string, r = 0.35) => new THREE.MeshPhysicalMaterial({ color: c, roughness: r, clearcoat: 0.8, clearcoatRoughness: 0.2 });
    if (id === "ball") {
      // a beach ball: six colored panels and white caps
      const geo = new THREE.SphereGeometry(25, 48, 32);
      const mat = new THREE.ShaderMaterial({
        uniforms: {}, lights: false,
        vertexShader: `varying vec3 vN; varying vec3 vP; void main(){ vN = normalize(normalMatrix*normal); vP = position; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
        fragmentShader: `varying vec3 vN; varying vec3 vP;
          void main(){
            float a = atan(vP.z, vP.x); float seg = floor((a + 3.14159) / 6.28318 * 6.0);
            vec3 cs[6]; cs[0]=vec3(0.95,0.27,0.27); cs[1]=vec3(1.0); cs[2]=vec3(0.22,0.55,0.96); cs[3]=vec3(1.0,0.82,0.2); cs[4]=vec3(1.0); cs[5]=vec3(0.2,0.78,0.45);
            vec3 c = cs[int(seg)]; if (abs(vP.y) > 22.0) c = vec3(1.0);
            vec3 L = normalize(vec3(0.3, 0.9, 0.5)); float dif = max(dot(vN, L), 0.0); float spec = pow(max(dot(reflect(-L, vN), vec3(0,0,1)), 0.0), 40.0);
            vec3 col = c * (0.45 + 0.65 * dif) + spec * 0.7; gl_FragColor = vec4(pow(col, vec3(1.0/1.0)), 1.0);
          }`,
      });
      g.add(new THREE.Mesh(geo, mat));
    } else if (id === "ring") {
      // a swim ring in red and white
      const geo = new THREE.TorusGeometry(19, 8, 24, 48);
      const mat = new THREE.ShaderMaterial({
        vertexShader: `varying vec3 vN; varying vec3 vP; void main(){ vN = normalize(normalMatrix*normal); vP = position; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
        fragmentShader: `varying vec3 vN; varying vec3 vP;
          void main(){ float a = atan(vP.y, vP.x); float s = step(0.0, sin(a * 4.0)); vec3 c = mix(vec3(1.0), vec3(0.93,0.25,0.25), s);
            vec3 L = normalize(vec3(0.3,0.9,0.5)); float dif = max(dot(vN,L),0.0); float spec = pow(max(dot(reflect(-L,vN), vec3(0,0,1)),0.0), 30.0);
            gl_FragColor = vec4(c*(0.45+0.65*dif) + spec*0.6, 1.0); }`,
      });
      const m = new THREE.Mesh(geo, mat); m.rotation.x = -0.45; g.add(m);
    } else if (id === "duck") {
      // a rubber duck
      const yellow = std("#ffcf2e", 0.3), orange = std("#ff8a1f", 0.35), dark = std("#1d2530", 0.2);
      const body = new THREE.Mesh(new THREE.SphereGeometry(20, 32, 24), yellow); body.scale.set(1.25, 0.85, 1); g.add(body);
      const tail = new THREE.Mesh(new THREE.ConeGeometry(8, 16, 20), yellow); tail.position.set(-22, 8, 0); tail.rotation.z = 1.0; g.add(tail);
      const head = new THREE.Mesh(new THREE.SphereGeometry(12.5, 32, 24), yellow); head.position.set(12, 20, 0); g.add(head);
      const beak = new THREE.Mesh(new THREE.SphereGeometry(6, 20, 16), orange); beak.scale.set(1.5, 0.55, 1); beak.position.set(24, 18, 0); g.add(beak);
      for (const z of [-6, 6]) { const eye = new THREE.Mesh(new THREE.SphereGeometry(2.2, 12, 10), dark); eye.position.set(19, 24, z); g.add(eye); }
    } else {
      // bubbles: three clear spheres
      const mat = new THREE.MeshPhysicalMaterial({ color: "#ffffff", roughness: 0.05, transmission: 0.6, transparent: true, opacity: 0.55, clearcoat: 1, iridescence: 1, iridescenceIOR: 1.3 });
      for (const [x, y, r] of [[0, -4, 13], [15, 11, 8.5], [-4, 19, 6.5], [10, 27, 4.5]] as const) { const s = new THREE.Mesh(new THREE.SphereGeometry(r, 32, 20), mat); s.position.set(x, y, 0); g.add(s); }
    }
    g.visible = false;
    this.scene.add(g);
    this.toys.set(id, g);
    return g;
  }

  private resize(W: number, H: number) {
    if (W === this.W && H === this.H && this.renderer.domElement.width > 0) return;
    this.W = W; this.H = H;
    this.renderer.setSize(W, H, false);
    this.camera.aspect = W / H;
    // at z = 0 one unit is one screen point
    const dist = (H / 2) / Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2));
    this.camera.position.set(0, 0, dist);
    this.camera.near = dist * 0.2; this.camera.far = dist * 4;
    this.camera.updateProjectionMatrix();
    (this.uniforms.uRes.value as THREE.Vector2).set(W, H);
    this.fishUniforms.uHalf.value.set(W / 2, H / 2);
  }

  /** Screen point → scene. */
  private at(x: number, y: number) { return new THREE.Vector3(x - this.W / 2, this.H / 2 - y, 0); }

  /** Draws one frame. */
  frame(f: SceneFrame, dt: number) {
    if (this.disposed) return;
    this.resize(Math.max(1, Math.round(f.W)), Math.max(1, Math.round(f.H)));
    const still = f.reduced;
    this.time += still ? 0 : dt;
    this.uniforms.uTime.value = this.time;
    this.uniforms.uNight.value += ((f.night ? 1 : 0) - this.uniforms.uNight.value) * Math.min(1, dt * 4);
    const su = this.uniforms.uSurf.value as number[], bu = this.uniforms.uBack.value as number[];
    let mean = 0;
    for (let i = 0; i < SURF_N; i++) { su[i] = f.surf[i]; bu[i] = f.back[i]; this.surfArr[i] = f.surf[i]; mean += f.surf[i]; }
    mean /= SURF_N;
    this.lastSurfY = mean;
    this.fishUniforms.uCaustT.value = this.time;
    this.fishUniforms.uSurfY.value = mean;
    this.fishUniforms.uTint.value.set(f.night ? "#1d5b84" : "#3c9bcf");

    this.drawPet(f, dt);
    this.drawToy(f);
    this.drawBubbles(f, dt, still);
    this.drawDrops(dt);
    this.renderer.clear();
    this.renderer.render(this.back, this.camera);
    this.renderer.clearDepth();
    this.renderer.render(this.scene, this.camera);
  }

  private drawPet(f: SceneFrame, dt: number) {
    const want = f.pet?.model ?? "";
    if (want && (!this.pet || this.pet.model !== want) && this.loadingModel !== want) {
      this.loadingModel = want;
      this.makePet(want).then((p) => {
        if (this.disposed || this.loadingModel !== want) return;
        if (this.pet) this.scene.remove(this.pet.root);
        this.pet = p; this.scene.add(p.root); this.loadingModel = "";
      }).catch(() => { this.loadingModel = ""; });
    }
    if (!f.pet || !this.pet || this.pet.model !== want) { if (this.pet) this.pet.root.visible = !!f.pet && this.pet.model === want; return; }
    const P = f.pet, pet = this.pet;
    pet.root.visible = true;
    const s = P.length / pet.baseLen;
    pet.root.scale.setScalar(s);
    const pos = this.at(P.x, P.y);
    pet.root.position.copy(pos);
    // which way it faces: it turns through facing you, like a fish seen from the side
    const yawTarget = P.face === 1 ? Math.PI / 2 : -Math.PI / 2;
    const prev = pet.yawNow;
    pet.yawNow += (yawTarget - pet.yawNow) * Math.min(1, dt * (f.reduced ? 20 : 4.2));
    pet.yawVel = (pet.yawNow - prev) / Math.max(dt, 1e-3);
    // a happy wiggle when petted
    let wig = 0;
    if (pet.wiggle > 0) { pet.wiggle = Math.max(0, pet.wiggle - dt * 1.6); wig = Math.sin((1 - pet.wiggle) * 26) * pet.wiggle; }
    pet.yaw.rotation.y = pet.yawNow + wig * 0.5;
    // pitch up or down with its path (the Ocean's tilt, in screen degrees clockwise)
    pet.pitch.rotation.z = -THREE.MathUtils.degToRad(P.tilt);
    // bank into turns, and roll a little as it swims
    const bank = THREE.MathUtils.clamp(-pet.yawVel * 0.12, -0.6, 0.6) + (f.reduced ? 0 : Math.sin(this.time * 1.7) * 0.05) + wig * 0.35;
    pet.rollNow += (bank - pet.rollNow) * Math.min(1, dt * 6);
    pet.roll.rotation.z = pet.rollNow;
    const squash = 1 + wig * 0.08 + (P.dragging ? 0.06 : 0);
    pet.roll.scale.set(1, squash, 1 / squash);
    // its swimming motion: faster when it swims fast or is held, slower when it rests or is weak
    if (pet.mixer && pet.action) {
      const pace = P.dragging ? 2.4 : P.resting ? 0.55 : 0.7 + Math.min(1.9, P.speed / 60);
      pet.action.timeScale += ((f.reduced ? 0.25 : pace * (1 - P.weak * 0.45)) - pet.action.timeScale) * Math.min(1, dt * 3);
      pet.mixer.update(dt);
    }
    // weaker animals look paler
    pet.mats.forEach((m, i) => { const c = pet.colors[i]; const gray = (c.r + c.g + c.b) / 3; m.color.setRGB(c.r + (gray - c.r) * P.weak * 0.6, c.g + (gray - c.g) * P.weak * 0.6, c.b + (gray - c.b) * P.weak * 0.6); });
  }

  private drawToy(f: SceneFrame) {
    const id = f.toy?.id ?? "";
    if (this.toyNow && (!id || this.toyNow !== this.toys.get(id))) { this.toyNow.visible = false; this.toyNow = null; }
    if (!f.toy) return;
    const o = this.toyObject(id);
    this.toyNow = o; o.visible = true;
    o.position.copy(this.at(f.toy.x, f.toy.y));
    o.rotation.z = -THREE.MathUtils.degToRad(f.toy.angle);
    if (id === "ball") o.rotation.y = this.time * 0.6;
    if (id === "duck") o.rotation.y = -0.5 + Math.sin(this.time * 0.8) * 0.25;
    if (id === "bubbles") { o.children.forEach((c, i) => { c.position.x += Math.sin(this.time * 3 + i) * 0.15; }); }
  }

  private drawBubbles(f: SceneFrame, dt: number, still: boolean) {
    const B = this.bubbleData, W = f.W, H = f.H;
    while (B.length < 26) B.push({ x: Math.random() * W, y: H - Math.random() * H * 0.7, s: 3 + Math.random() * 7, v: 25 + Math.random() * 45, ph: Math.random() * 6.28 });
    const pos = this.bubbles.geometry.getAttribute("position") as THREE.BufferAttribute;
    const size = this.bubbles.geometry.getAttribute("size") as THREE.BufferAttribute;
    const alpha = this.bubbles.geometry.getAttribute("alpha") as THREE.BufferAttribute;
    for (let i = 0; i < 40; i++) {
      const b = B[i];
      if (!b) { alpha.setX(i, 0); continue; }
      if (!still) { b.y -= b.v * dt * (0.8 + b.s / 10); b.ph += dt * 2.2; }
      const x = b.x + Math.sin(b.ph) * (2 + b.s * 0.4);
      const sy = this.surfAt(x);
      if (b.y < sy + 4) {
        if (!still && b.s > 6) this.ripple(x, sy + 3, 0.18);
        b.x = Math.random() * W; b.y = H + 10; b.s = 3 + Math.random() * 7; b.v = 25 + Math.random() * 45;
      }
      const v = this.at(x, b.y);
      pos.setXYZ(i, v.x, v.y, 5);
      size.setX(i, b.s * (1 + 0.1 * Math.sin(b.ph * 1.7)));
      alpha.setX(i, Math.min(1, (b.y - sy) / 40) * 0.75);
    }
    pos.needsUpdate = true; size.needsUpdate = true; alpha.needsUpdate = true;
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
    for (let i = 0; i < 60; i++) {
      const d = D[i];
      if (!d) { alpha.setX(i, 0); continue; }
      const v = this.at(d.x, d.y);
      pos.setXYZ(i, v.x, v.y, 20); size.setX(i, d.s); alpha.setX(i, Math.min(1, d.life * 1.5) * 0.95);
    }
    pos.needsUpdate = true; size.needsUpdate = true; alpha.needsUpdate = true;
  }

  dispose() {
    this.disposed = true;
    this.scene.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh || (o as THREE.Points).isPoints) { m.geometry?.dispose(); const mat = m.material as THREE.Material | THREE.Material[]; (Array.isArray(mat) ? mat : [mat]).forEach((x) => x?.dispose()); } });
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
