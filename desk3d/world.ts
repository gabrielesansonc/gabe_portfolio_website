// The 3D desk: a small, stylized game level built in code with Three.js.
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";
import { ShaderPass } from "three/examples/jsm/postprocessing/ShaderPass.js";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";
import { focusPass } from "./focus";
import { createIntro, makeMug } from "./intro";
import { INTRO_LEN } from "../src/desk/timing";
import type { Painted } from "../src/desk/paint";
import { ballTex, canvasTex, floorTex, glowTex, neonTex, plaster, rnd, woodTop } from "./textures";
import {
  codeColumn,
  diplomaTex,
  makeCanvas,
  paintAboutCard,
  paintDocHeader,
  paintEditor,
  paintPhone,
  paintProjectCard,
  paintXpDoc,
  paintXpList,
  texFrom,
} from "./screens";
import type { About, Buttons, Degree, Job, PhoneItem, XpDoc } from "./screens";

export type Region = { x: number; y: number; w: number; h: number };
export interface WorldContent {
  titles: Record<string, string>;
  about: About;
  experience: Job[];
  ball: PhoneItem[];
  phone: PhoneItem[];
  education: Degree[];
}
export interface WorldOptions {
  lowPower: boolean;
  goatSrc: string;
  content: WorldContent;
  onProgress?: (p: number) => void;
}
export interface Frame {
  ia: number;
  ib: number;
  t: number;
  /** How far through the current stop's rest the scroll is (0 to 1). */
  hold: number;
  time: number;
  px: number;
  py: number;
  reduced: boolean;
  scrolling: boolean;
  /** Seconds into the opening coffee shot; missing or >= INTRO_LEN when it's over. */
  intro?: number;
  /** How far down the cork board the visitor has scrolled, in CSS pixels. */
  boardScroll: number;
  /** A direct flight from the pose saved by takeOff() to this frame's own pose (0 to 1). */
  flight?: number;
}
/** The cork board as the page laid it out, in CSS pixels. */
export interface BoardLayout {
  w: number;
  h: number;
  papers: Painted[];
}
type Shot = {
  focus: THREE.Vector3;
  dir: THREE.Vector3;
  halfW: number;
  halfH: number;
  via?: THREE.Vector3[];
  orbit?: number;
  accent: string;
};
type Pickable = { id: string; root: THREE.Object3D; hop: number };

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const TOP = 0.75;
const BRAND = { blue: "#2B6AF5", yellow: "#FFE600", orange: "#FF7400", lime: "#9FD800" };

function std(color: THREE.ColorRepresentation, roughness = 0.7, metalness = 0, extra: THREE.MeshStandardMaterialParameters = {}) {
  return new THREE.MeshStandardMaterial({ color, roughness, metalness, ...extra });
}
function mesh(geo: THREE.BufferGeometry, mat: THREE.Material | THREE.Material[], shadow = true) {
  const m = new THREE.Mesh(geo, mat);
  m.castShadow = shadow;
  m.receiveShadow = true;
  return m;
}
function box(w: number, h: number, d: number, mat: THREE.Material | THREE.Material[], at?: THREE.Vector3) {
  const r = Math.min(0.012, Math.min(w, h, d) * 0.3);
  const geo = Array.isArray(mat) || r < 0.0015 ? new THREE.BoxGeometry(w, h, d) : new RoundedBoxGeometry(w, h, d, 3, r);
  const m = mesh(geo, mat);
  if (at) m.position.copy(at);
  return m;
}
// A rounded slab lying on the XZ plane, bottom at y = 0.
function slab(w: number, d: number, h: number, r: number, mat: THREE.Material) {
  const s = new THREE.Shape();
  const x = -w / 2;
  const y = -d / 2;
  s.moveTo(x + r, y);
  s.lineTo(x + w - r, y);
  s.quadraticCurveTo(x + w, y, x + w, y + r);
  s.lineTo(x + w, y + d - r);
  s.quadraticCurveTo(x + w, y + d, x + w - r, y + d);
  s.lineTo(x + r, y + d);
  s.quadraticCurveTo(x, y + d, x, y + d - r);
  s.lineTo(x, y + r);
  s.quadraticCurveTo(x, y, x + r, y);
  const bev = Math.min(0.004, h / 4);
  const geo = new THREE.ExtrudeGeometry(s, {
    depth: h - bev * 2,
    bevelEnabled: true,
    bevelSize: bev,
    bevelThickness: bev,
    bevelSegments: 2,
    curveSegments: 6,
  });
  geo.rotateX(-Math.PI / 2);
  geo.translate(0, bev, 0);
  return mesh(geo, mat);
}

// Monitor screens: a scrolling code column (inside uRect), optional editor
// chrome around it, and an info page that wipes in over the top (uMix).
const SCREEN_FRAG = /* glsl */ `
uniform sampler2D uCode; uniform sampler2D uInfo; uniform sampler2D uChrome;
uniform float uMix; uniform float uScroll; uniform float uRep; uniform float uFlip; uniform float uHasChrome; uniform float uTime;
uniform vec4 uRect; uniform vec3 uAccent;
uniform sampler2D uDoc; uniform float uHasDoc; uniform float uDocTop; uniform float uDocView; uniform float uDocOff;
uniform float uBlank;
varying vec2 vUv;
void main(){
  vec2 uv = vec2(mix(vUv.x, 1.0 - vUv.x, uFlip), vUv.y);
  vec2 p = vec2(uv.x, 1.0 - uv.y);
  vec3 col = vec3(0.035, 0.05, 0.1);
  if (uHasChrome > 0.5) { vec4 ch = texture2D(uChrome, uv); col = mix(col, ch.rgb, ch.a); }
  if (p.x > uRect.x && p.x < uRect.z && p.y > uRect.y && p.y < uRect.w) {
    vec2 q = (p - uRect.xy) / (uRect.zw - uRect.xy);
    col = texture2D(uCode, vec2(q.x, 1.0 - (q.y * uRep + uScroll))).rgb;
    // blinking cursor line
    float cur = step(abs(q.y - 0.62), 0.012) * step(0.0, sin(uTime * 6.0));
    col += uAccent * cur * 0.08;
  }
  vec3 info = texture2D(uInfo, uv).rgb;
  if (uHasDoc > 0.5 && p.y > uDocTop) {
    // the long experience document, scrolled by the page
    float dy = uDocOff + (p.y - uDocTop) / (1.0 - uDocTop) * uDocView;
    info = texture2D(uDoc, vec2(uv.x, 1.0 - dy)).rgb;
    // soft shadow under the header bar
    info *= 0.55 + 0.45 * smoothstep(0.0, 0.035, p.y - uDocTop);
    // scrollbar
    float th = uDocView * (1.0 - uDocTop);
    float ty = uDocTop + uDocOff * (1.0 - uDocTop);
    float onBar = step(0.986, uv.x) * step(uv.x, 0.993);
    float inThumb = step(ty + 0.01, p.y) * step(p.y, ty + th - 0.01);
    info = mix(info, vec3(0.16, 0.2, 0.3), onBar * 0.6);
    info = mix(info, uAccent, onBar * inThumb * 0.9);
  }
  float front = uMix * 1.3 - p.y;
  float m = smoothstep(0.0, 0.1, front);
  col = mix(col, info, m);
  float edge = exp(-front * front * 900.0) * step(0.001, uMix) * step(uMix, 0.999);
  col += uAccent * edge * 1.4;
  // soft vignette and a faint scanline, like a lit screen
  float vig = 1.0 - smoothstep(0.35, 1.05, length((uv - 0.5) * vec2(1.0, 1.2)));
  col *= 0.82 + 0.18 * vig;
  // The monitor itself carries the pixels, including the curved edges.
  float sheen = smoothstep(.6, 1.1, uv.x * .7 + uv.y * .4);
  col += vec3(.008, .013, .023) * sheen;
  col = mix(col, vec3(0.004, 0.006, 0.014), uBlank);
  gl_FragColor = vec4(col * 1.08, 1.0);
  #include <colorspace_fragment>
}`;
const SCREEN_VERT = /* glsl */ `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;

type BakeInfo = { rect: [number, number, number, number]; scale: number };
const BAKE_GAIN = 1;
/** Gives the given surfaces their baked light. Returns false (and
 *  changes nothing) if the baked maps can't be loaded. */
async function loadBake(targets: [THREE.Mesh, string, number][]) {
  try {
    const res = await fetch("/desk3d/bake/manifest.json");
    if (!res.ok) return false;
    const man = (await res.json()) as { version: string; maps: Record<string, BakeInfo> };
    const loader = new THREE.TextureLoader();
    const maps = await Promise.all(
      targets.map(([, name]) => {
        const info = man.maps[name];
        return info ? loader.loadAsync(`/desk3d/bake/${name}.webp?v=${man.version}`).then((t) => ({ t, info })) : null;
      }),
    );
    if (maps.some((m) => !m)) return false;
    targets.forEach(([m, , slot], i) => {
      const { t, info } = maps[i]!;
      const [u0, v0, u1, v1] = info.rect;
      t.colorSpace = THREE.SRGBColorSpace;
      t.channel = 0;
      t.anisotropy = 8;
      t.repeat.set(1 / (u1 - u0), 1 / (v1 - v0));
      t.offset.set(-u0 / (u1 - u0), -v0 / (v1 - v0));
      const list = Array.isArray(m.material) ? m.material.slice() : [m.material];
      const k = slot < 0 ? 0 : slot;
      // Diffuse light comes only from the bake; the live lights and the
      // environment still add their glossy sheen on top.
      const mat = (list[k] as THREE.MeshStandardMaterial).clone();
      mat.lightMap = t;
      mat.lightMapIntensity = Math.PI * info.scale * BAKE_GAIN;
      mat.onBeforeCompile = (sh) => {
        sh.fragmentShader = sh.fragmentShader.replace(
          "#include <lights_fragment_maps>",
          "reflectedLight.directDiffuse = vec3(0.0);\nirradiance = vec3(0.0);\n#include <lights_fragment_maps>\niblIrradiance = vec3(0.0);",
        );
      };
      mat.customProgramCacheKey = () => "baked";
      list[k] = mat;
      m.material = Array.isArray(m.material) ? list : list[0];
    });
    return true;
  } catch {
    return false;
  }
}

export async function createWorld(canvas: HTMLCanvasElement, sceneIds: string[], opts: WorldOptions) {
  const low = opts.lowPower;
  // Fetch textures concurrently with constructing the room and compiling shaders.
  const loader = new THREE.TextureLoader();
  const texture = (url: string) => loader.loadAsync(url).catch(() => null);
  const portrait = texture(opts.goatSrc);
  const cork = texture("/desk/cork.webp");
  const ballMaps = Promise.all([texture("/desk/ball-trionda.webp"), texture("/desk/ball-trionda-bump.webp")]);
  const loadImg = (src: string) =>
    new Promise<HTMLImageElement | null>((resolve) => {
      const im = new Image();
      im.onload = () => resolve(im);
      im.onerror = () => resolve(null);
      im.src = src;
    });
  const projects = (items: PhoneItem[]) => Promise.all(items.map((it) => loadImg(it.image)));
  const images = Promise.all([projects(opts.content.phone), projects(opts.content.ball)]);
  const logos = Promise.all(opts.content.education.map((d) => (d.logo ? loadImg(`/desk/logo-${d.logo}.webp`) : null)));
  // With post effects on, the composer's own buffer does the anti-aliasing, so
  // the canvas skips multisampling it would never use.
  const floatOk = !low && (() => {
    const gl = document.createElement("canvas").getContext("webgl2");
    const ok = !!gl?.getExtension("EXT_color_buffer_float");
    gl?.getExtension("WEBGL_lose_context")?.loseContext();
    return ok;
  })();
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: !floatOk, powerPreference: "high-performance" });
  // Reading shader logs stalls the GPU until each program links. Only do it when debugging.
  renderer.debug.checkShaderErrors = new URLSearchParams(location.search).has("debug");
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NeutralToneMapping;
  const baseExposure = 0.92;
  renderer.toneMappingExposure = baseExposure;
  renderer.shadowMap.enabled = !low;
  renderer.shadowMap.type = THREE.PCFShadowMap;

  const scene = new THREE.Scene();
  const bg = new THREE.Color("#1a1630");
  scene.background = bg;
  scene.fog = new THREE.Fog(bg, 4.5, 10);
  const camera = new THREE.PerspectiveCamera(36, 1, 0.02, 30);
  await Promise.all(["400", "500", "600", "700"].map((weight) => document.fonts.load(weight + ' 24px "Be Vietnam Pro"').catch(() => [])));
  await document.fonts.load('800 32px "Gabarito Variable"').catch(() => []);
  opts.onProgress?.(0.2);

  // ---------- Lights ----------
  const pmrem = new THREE.PMREMGenerator(renderer);
  const room = new RoomEnvironment();
  const env = pmrem.fromScene(room, 0.04);
  scene.environment = env.texture;
  room.dispose();
  pmrem.dispose();
  scene.environmentIntensity = 0.25;
  scene.add(new THREE.HemisphereLight("#cfe0ff", "#3b2a20", 0.55));
  const key = new THREE.DirectionalLight("#ffd2a1", 2.6);
  key.position.set(-1.8, 3.2, 2.4);
  key.target.position.set(0, TOP, -0.1);
  key.castShadow = !low;
  key.shadow.mapSize.set(2048, 2048);
  key.shadow.camera.left = -1.4;
  key.shadow.camera.right = 1.4;
  key.shadow.camera.top = 1.4;
  key.shadow.camera.bottom = -1.2;
  key.shadow.camera.near = 1;
  key.shadow.camera.far = 7;
  key.shadow.bias = -0.0004;
  key.shadow.normalBias = 0.002;
  key.shadow.radius = 3;
  scene.add(key, key.target);
  const rim = new THREE.DirectionalLight("#6fa0ff", 1.1);
  rim.position.set(1.6, 2.0, -1.2);
  scene.add(rim);
  const under = new THREE.PointLight("#fffafa", 0.98, 2.2, 1.6);
  under.position.set(0.25, 0.35, 0.9);
  scene.add(under);
  const led = new THREE.PointLight(BRAND.blue, 1.5, 2.0, 1.6);
  led.position.set(0.05, 1.1, -0.34);
  scene.add(led);
  const screenFill = new THREE.PointLight("#739bff", 0.36, 1.6, 1.8);
  screenFill.position.set(0.0, 1.05, 0.2);
  scene.add(screenFill);
  const ledBase = led.intensity;
  const fillBase = screenFill.intensity;

  // ---------- Room ----------
  const floor = mesh(new THREE.PlaneGeometry(9, 9), std("#c9a58a", 0.85, 0, { map: floorTex() }), false);
  floor.rotation.x = -Math.PI / 2;
  floor.name = "bake_floor";
  scene.add(floor);
  const wallMat = std("#eadbc8", 0.95, 0, { map: plaster() });
  const wall = mesh(new THREE.PlaneGeometry(9, 4), wallMat, false);
  wall.position.set(0, 2, -0.46);
  wall.name = "bake_wall";
  scene.add(wall);
  const side = mesh(new THREE.PlaneGeometry(6, 4), wallMat, false);
  side.position.set(-1.9, 2, 2.5);
  side.rotation.y = Math.PI / 2;
  side.name = "bake_side";
  scene.add(side);
  scene.add(box(9, 0.08, 0.015, std("#efe4d6", 0.6), V(0, 0.04, -0.452)));

  const glow = glowTex();
  const ledGlow = new THREE.Mesh(
    new THREE.PlaneGeometry(2.2, 1.1),
    new THREE.MeshBasicMaterial({
      map: glow,
      color: BRAND.blue,
      transparent: true,
      opacity: 0.35,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  ledGlow.position.set(0.02, 1.12, -0.455);
  scene.add(ledGlow);

  const neonMat = new THREE.MeshBasicMaterial({
    map: neonTex("GS"),
    color: BRAND.blue,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
  });
  const neon = new THREE.Mesh(new THREE.PlaneGeometry(0.56, 0.28), neonMat);
  neon.position.set(0.78, 1.58, -0.45);
  scene.add(neon);
  const neonHalo = new THREE.Mesh(
    new THREE.PlaneGeometry(1.0, 0.6),
    new THREE.MeshBasicMaterial({
      map: glow,
      color: BRAND.blue,
      transparent: true,
      opacity: 0.22,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  neonHalo.position.set(0.78, 1.58, -0.452);
  scene.add(neonHalo);

  // ---------- Desk ----------
  const wood = woodTop();
  const woodSide = std("#81533a", 0.51, 0, { map: wood });
  const desk = new THREE.Group();
  const topMat = std("#ffffff", 0.56, 0, { map: wood, bumpMap: wood, bumpScale: 0.0003 });
  topMat.name = "bake_desk_top";
  const deskTop = box(1.72, 0.05, 0.72, [woodSide, woodSide, topMat, woodSide, woodSide, woodSide], V(0, TOP - 0.025, -0.02));
  deskTop.name = "bake_desk";
  desk.add(deskTop);
  const edgeTrim = box(1.714, 0.003, 0.004, std("#be8556", 0.36, 0.42), V(0, TOP - 0.007, 0.341));
  desk.add(edgeTrim);
  const metal = std("#1b1c1f", 0.5, 0.4);
  for (const x of [-0.7, 0.7]) {
    desk.add(box(0.07, TOP - 0.05, 0.05, metal, V(x, (TOP - 0.05) / 2, -0.04)));
    desk.add(box(0.075, 0.03, 0.66, metal, V(x, 0.015, -0.04)));
  }
  desk.add(box(1.36, 0.05, 0.05, metal, V(0, TOP - 0.06, -0.1)));
  desk.add(box(0.11, 0.02, 0.05, metal, V(0.62, TOP - 0.045, 0.31)));
  const ctrl = box(0.035, 0.004, 0.012, new THREE.MeshBasicMaterial({ color: "#6fe3ff" }), V(0.62, TOP - 0.056, 0.335));
  desk.add(ctrl);
  scene.add(desk);

  const pickables: Pickable[] = [];
  const pick = (id: string, root: THREE.Object3D) => {
    root.traverse((o) => (o.userData.pick = id));
    pickables.push({ id, root, hop: 0 });
  };

  // ---------- Screens (code by default, experience on top) ----------
  const content = opts.content;
  const jobs = content.experience;
  const accentHex = BRAND.blue;
  const pw = 0.335;
  const ph = 0.595;
  const cw = 0.7;
  const ch = 0.33;
  const pCode = texFrom(codeColumn(1024, 22), true);
  pCode.wrapT = THREE.RepeatWrapping;
  const cCode = texFrom(codeColumn(1100, 25), true);
  cCode.wrapT = THREE.RepeatWrapping;
  const pInfoC = makeCanvas(768, Math.round((768 * ph) / pw));
  const cInfoC = makeCanvas(1536, Math.round((1536 * ch) / cw));
  const chromeC = makeCanvas(1536, cInfoC.c.height);
  const pInfo = texFrom(pInfoC.c);
  const cInfo = texFrom(cInfoC.c);
  const chromeTex = texFrom(chromeC.c);
  const blank = new THREE.DataTexture(new Uint8Array([0, 0, 0, 0]), 1, 1);
  blank.needsUpdate = true;
  const mkScreen = (code: THREE.Texture, info: THREE.Texture, rect: THREE.Vector4, rep: number, flip: number, chrome: THREE.Texture | null) =>
    new THREE.ShaderMaterial({
      uniforms: {
        uCode: { value: code },
        uInfo: { value: info },
        uChrome: { value: chrome ?? blank },
        uHasChrome: { value: chrome ? 1 : 0 },
        uMix: { value: 0 },
        uScroll: { value: 0 },
        uRep: { value: rep },
        uFlip: { value: flip },
        uTime: { value: 0 },
        uRect: { value: rect },
        uAccent: { value: new THREE.Color(accentHex) },
        uDoc: { value: blank as THREE.Texture },
        uHasDoc: { value: 0 },
        uDocTop: { value: 0.08 },
        uDocView: { value: 1 },
        uDocOff: { value: 0 },
        uBlank: { value: 0 },
      },
      vertexShader: SCREEN_VERT,
      fragmentShader: SCREEN_FRAG,
      toneMapped: false,
    });
  const pCodeH = (pCode.image as HTMLCanvasElement).height;
  const cCodeH = (cCode.image as HTMLCanvasElement).height;
  const pMat = mkScreen(pCode, pInfo, new THREE.Vector4(0, 0, 1, 1), pInfoC.c.height / pCodeH, 0, null);
  const cRect = new THREE.Vector4(0.16, 0.08, 0.68, 1);
  const cMat = mkScreen(cCode, cInfo, cRect, ((cRect.w - cRect.y) * cInfoC.c.height) / cCodeH, 1, chromeTex);
  cMat.side = THREE.BackSide;
  let xpStep = 0;
  let compactMode = false;
  let xpReady = false;
  // Experience is one long document on one monitor (scrolled by the page) and
  // the list of jobs on the other, with the job you're reading lit up.
  const maxTex = Math.min(8192, renderer.capabilities.maxTextureSize || 4096);
  const docs: Partial<Record<"wide" | "tall", { tex: THREE.Texture; doc: XpDoc; view: number; maxOff: number; top: number }>> = {};
  function docFor(kind: "wide" | "tall") {
    const have = docs[kind];
    if (have) return have;
    const c = kind === "tall" ? pInfoC : cInfoC;
    const s = kind === "tall" ? c.c.width / 22 : c.c.height / 22;
    const headerH = s * 2.2;
    const doc = paintXpDoc(jobs, c.c.width, c.c.height - headerH, kind === "tall", accentHex, maxTex);
    const tex = texFrom(doc.c);
    tex.generateMipmaps = true;
    const view = Math.min(1, (c.c.height - headerH) / doc.c.height);
    // Stop scrolling once the last job's heading reaches the top of the screen,
    // so it never scrolls off and leaves the screen half empty.
    const last = doc.starts[doc.starts.length - 1] ?? 0;
    const maxOff = Math.max(0, Math.min(1 - view, last / doc.c.height - view * 0.04));
    const made = { tex, doc, view, maxOff, top: headerH / c.c.height };
    docs[kind] = made;
    return made;
  }
  function paintXp() {
    if (!jobs.length) return;
    const [docC, docM, listC, listM, kind] = compactMode
      ? ([pInfoC, pMat, cInfoC, cMat, "tall"] as const)
      : ([cInfoC, cMat, pInfoC, pMat, "wide"] as const);
    const d = docFor(kind);
    paintDocHeader(docC.g, docC.c.width, docC.c.height, kind === "tall" ? docC.c.width / 22 : docC.c.height / 22, "experience.md");
    paintXpList(listC.g, listC.c.width, listC.c.height, jobs, xpStep, accentHex);
    docM.uniforms.uDoc.value = d.tex;
    docM.uniforms.uHasDoc.value = 1;
    docM.uniforms.uDocTop.value = d.top;
    docM.uniforms.uDocView.value = d.view;
    listM.uniforms.uHasDoc.value = 0;
    pInfo.needsUpdate = true;
    cInfo.needsUpdate = true;
  }
  let xpOff = 0;
  /** Which job is in view on the document, for the list on the other monitor. */
  function jobInView(off: number) {
    const d = docFor(compactMode ? "tall" : "wide");
    const y = (off + d.view * 0.3) * d.doc.c.height;
    let k = 0;
    d.doc.starts.forEach((st, i) => {
      if (st <= y) k = i;
    });
    return k;
  }
  paintEditor(chromeC.g, chromeC.c.width, chromeC.c.height, accentHex, 0);
  chromeTex.needsUpdate = true;

  // ---------- Portrait monitor (left) ----------
  const black = new THREE.MeshPhysicalMaterial({ color: "#1b2438", roughness: 0.45, clearcoat: 0.3, clearcoatRoughness: 0.4 });
  const silver = std("#b9bdc3", 0.32, 0.75);
  const pm = new THREE.Group();
  pm.position.set(-0.43, TOP, -0.17);
  pm.rotation.y = 0.2;
  pm.add(box(0.23, 0.012, 0.2, silver, V(0, 0.006, 0)));
  pm.add(box(0.05, 0.36, 0.028, silver, V(0, 0.19, -0.065)));
  const pmBody = new THREE.Group();
  pmBody.position.set(0, 0.13 + ph / 2 + 0.012, -0.035);
  pmBody.add(box(pw + 0.024, ph + 0.024, 0.024, black));
  const pScreen = new THREE.Mesh(new THREE.PlaneGeometry(pw, ph), pMat);
  pScreen.position.z = 0.0125;
  pScreen.name = "screen_p";
  pmBody.add(pScreen);
  pm.add(pmBody);
  scene.add(pm);
  pick("experience", pmBody);
  const portraitCorners = [V(-pw / 2, ph / 2, 0.013), V(pw / 2, ph / 2, 0.013), V(pw / 2, -ph / 2, 0.013), V(-pw / 2, -ph / 2, 0.013)];

  // ---------- Curved monitor (right of it) ----------
  const cm = new THREE.Group();
  cm.position.set(0.18, TOP, -0.22);
  const R = 1.0;
  const half = cw / 2 / R;
  const cy = 0.3;
  const cz = -0.02;
  const cScreen = new THREE.Mesh(new THREE.CylinderGeometry(R, R, ch, 48, 1, true, Math.PI - half, half * 2), cMat);
  cScreen.position.set(0, cy, cz + R);
  cScreen.name = "screen_c";
  const cBody = new THREE.Group();
  cBody.add(cScreen);
  const shell = mesh(
    new THREE.CylinderGeometry(R + 0.012, R + 0.012, ch + 0.024, 48, 1, true, Math.PI - half - 0.012, half * 2 + 0.024),
    new THREE.MeshStandardMaterial({ color: "#1b2438", roughness: 0.5, side: THREE.DoubleSide }),
  );
  shell.position.copy(cScreen.position);
  cBody.add(shell);
  cBody.add(box(0.26, 0.17, 0.06, black, V(0, cy - 0.01, cz - 0.07)));
  cBody.add(box(0.07, 0.024, 0.032, black, V(0, cy + ch / 2 + 0.024, cz - 0.02)));
  cBody.add(box(0.012, 0.004, 0.002, new THREE.MeshBasicMaterial({ color: "#2a2f3a" }), V(0, cy + ch / 2 + 0.024, cz - 0.0035)));
  cm.add(cBody);
  cm.add(box(0.04, 0.22, 0.03, black, V(0, 0.12, cz - 0.075)));
  for (const s of [-1, 1]) {
    const foot = box(0.028, 0.012, 0.3, black, V(s * 0.08, 0.006, cz - 0.02));
    foot.rotation.y = s * 0.75;
    cm.add(foot);
  }
  scene.add(cm);
  pick("experience", cBody);
  // ---------- Keyboard ----------
  const kb = new THREE.Group();
  kb.position.set(0.17, TOP, 0.13);
  kb.rotation.y = -0.03;
  kb.add(slab(0.32, 0.118, 0.022, 0.016, new THREE.MeshPhysicalMaterial({ color: "#f2c21b", roughness: 0.42, clearcoat: 0.3 })));
  kb.add(box(0.3, 0.004, 0.1, std("#24272c", 0.7), V(0, 0.02, 0)));
  const keyGeo = new RoundedBoxGeometry(0.0176, 0.012, 0.0168, 2, 0.0026);
  const keyMat = std("#ffffff", 0.55);
  const rows = [
    ["esc", "1", "2", "3", "4", "5", "6", "7", "8", "9", "0", "-", "=", "del"],
    ["tab", "Q", "W", "E", "R", "T", "Y", "U", "I", "O", "P", "[", "]", "|"],
    ["caps", "A", "S", "D", "F", "G", "H", "J", "K", "L", ";", "'", "enter"],
    ["shift", "Z", "X", "C", "V", "B", "N", "M", ",", ".", "/", "↑", "fn"],
    ["ctrl", "opt", "cmd", " ", "cmd", "opt", "←", "↓", "→"],
  ];
  const keyCount = rows.flat().length;
  const keys = new THREE.InstancedMesh(keyGeo, keyMat, keyCount);
  keys.castShadow = !low;
  const keyBase: THREE.Vector3[] = [];
  const widths: number[] = [];
  const labels = canvasTex(1800, 600, (g, w, h) => {
    g.textAlign = "center";
    g.textBaseline = "middle";
    rows.forEach((row, r) => {
      const units = row.map((key) => (key === " " ? 6 : key.length > 1 ? 1.5 : 1));
      const pitch = 0.293 / units.reduce((a, b) => a + b, 0);
      let left = -0.1465;
      row.forEach((label, i) => {
        const width = pitch * units[i];
        const x = left + width / 2;
        left += width;
        const z = -0.038 + r * 0.019;
        const accent = ["esc", "enter", "↑", "↓", "←", "→"].includes(label);
        keys.setColorAt(keyBase.length, new THREE.Color(accent ? "#ffd139" : label.length > 1 ? "#586681" : "#222d43"));
        keyBase.push(V(x, 0.027, z));
        widths.push((width - 0.002) / 0.0176);
        g.fillStyle = accent ? "#1f2f40" : "#fffaf0";
        g.font = (label.length > 1 ? "600 22px" : "600 34px") + " sans-serif";
        g.fillText(label, (0.5 + x / 0.3) * w, (0.5 + z / 0.1) * h);
      });
    });
  });
  const legends = new THREE.Mesh(
    new THREE.PlaneGeometry(0.3, 0.1),
    new THREE.MeshBasicMaterial({ map: labels, transparent: true, depthWrite: false }),
  );
  legends.rotation.x = -Math.PI / 2;
  legends.position.y = 0.0331;
  kb.add(keys, legends);
  const keyPress = new Float32Array(keyCount);
  const m4 = new THREE.Matrix4();
  const updateKeys = () => {
    for (let i = 0; i < keyCount; i++) {
      const b = keyBase[i];
      m4.makeTranslation(b.x, b.y - keyPress[i] * 0.004, b.z);
      m4.elements[0] = widths[i];
      keys.setMatrixAt(i, m4);
    }
    keys.instanceMatrix.needsUpdate = true;
  };
  updateKeys();
  scene.add(kb);
  pick("keys", kb);

  // ---------- Small things ----------
  const mouse = new THREE.Group();
  const shellM = mesh(new THREE.SphereGeometry(1, 40, 24, 0, Math.PI * 2, 0, Math.PI * 0.5), std("#434a5b", 0.39, 0.2));
  shellM.scale.set(0.034, 0.031, 0.058);
  shellM.position.y = 0.004;
  const sole = mesh(new THREE.CylinderGeometry(0.034, 0.032, 0.005, 40), metal);
  sole.scale.z = 1.68;
  sole.position.y = 0.0025;
  const wheel = mesh(new THREE.CylinderGeometry(0.009, 0.009, 0.007, 24), std("#151923", 0.45));
  wheel.rotation.z = Math.PI / 2;
  wheel.position.set(0, 0.028, -0.022);
  mouse.add(shellM, sole, wheel);
  const split = new THREE.CatmullRomCurve3(
    Array.from({ length: 15 }, (_, i) => {
      const a = (i / 14) * 1.53;
      return V(0, 0.004 + 0.031 * Math.cos(a), -0.058 * Math.sin(a));
    }),
  );
  mouse.add(mesh(new THREE.TubeGeometry(split, 20, 0.00065, 6), metal));
  mouse.position.set(0.48, TOP, 0.13);
  mouse.rotation.y = 0.15;
  scene.add(mouse);
  const pods = mesh(new THREE.CapsuleGeometry(0.02, 0.018, 6, 16), std("#1c1d20", 0.35, 0.1));
  pods.rotation.z = Math.PI / 2;
  pods.scale.set(1, 1.15, 0.72);
  pods.position.set(0.42, TOP + 0.016, -0.03);
  scene.add(pods);
  const statusLED = new THREE.Mesh(new THREE.SphereGeometry(0.0015, 10, 6), new THREE.MeshBasicMaterial({ color: "#9ff8ce" }));
  statusLED.position.set(0.42, TOP + 0.016, -0.0155);
  scene.add(statusLED);

  const notebook = new THREE.Group();
  notebook.position.set(-0.55, TOP, 0.18);
  notebook.rotation.y = 0.32;
  notebook.add(box(0.2, 0.016, 0.27, std("#efece6", 0.9), V(0, 0.008, 0)));
  notebook.add(box(0.006, 0.0172, 0.272, std("#55585e", 0.8), V(0.075, 0.008, 0)));
  const cover = std("#204165", 0.68);
  notebook.add(
    box(0.204, 0.002, 0.274, cover, V(0, 0.016, 0)),
    box(0.204, 0.002, 0.274, cover, V(0, 0.001, 0)),
    box(0.008, 0.018, 0.273, cover, V(-0.099, 0.009, 0)),
    box(0.009, 0.002, 0.275, std("#eba733"), V(0.075, 0.018, 0)),
  );
  const jotter = new THREE.Group();
  jotter.add(notebook);
  scene.add(jotter);

  const caseM = mesh(new THREE.CapsuleGeometry(0.024, 0.11, 6, 16), std("#18191b", 0.5));
  caseM.rotation.set(0, 0.08, Math.PI / 2);
  caseM.scale.set(1, 1, 0.75);
  caseM.position.set(-0.55, TOP + 0.034, 0.16);
  jotter.add(caseM);
  pick("board", jotter);

  const bottle = new THREE.Group();
  bottle.position.set(-0.72, TOP, -0.29);
  bottle.add(mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.085, 24), std("#6a2a0c", 0.18, 0.1, { transparent: true, opacity: 0.92 })));
  bottle.children[0].position.y = 0.0425;
  bottle.add(mesh(new THREE.CylinderGeometry(0.012, 0.014, 0.022, 16), std("#111", 0.5)));
  bottle.children[1].position.y = 0.096;
  bottle.add(mesh(new THREE.SphereGeometry(0.01, 12, 8), std("#222", 0.6)));
  bottle.children[2].position.y = 0.112;
  scene.add(bottle);

  const puck = new THREE.Group();
  puck.position.set(0.62, TOP, -0.0);
  puck.add(mesh(new THREE.CylinderGeometry(0.046, 0.046, 0.016, 48), black));
  puck.children[0].position.y = 0.008;
  const dome = mesh(
    new THREE.SphereGeometry(0.038, 48, 24, 0, Math.PI * 2, 0, Math.PI / 2),
    new THREE.MeshPhysicalMaterial({ color: "#c43820", roughness: 0.26, clearcoat: 0.88 }),
  );
  dome.scale.y = 0.7;
  dome.position.y = 0.016;
  puck.add(dome);
  const bellRing = mesh(new THREE.TorusGeometry(0.041, 0.003, 12, 64), std("#d5a262", 0.3, 0.72));
  bellRing.rotation.x = Math.PI / 2;
  bellRing.position.y = 0.016;
  puck.add(bellRing);
  scene.add(puck);
  pick("button", puck);

  // Laptop on a vertical stand.
  const lap = new THREE.Group();
  lap.position.set(0.8, TOP, -0.2);
  lap.add(box(0.07, 0.012, 0.18, black, V(0, 0.006, 0)));
  lap.add(box(0.017, 0.215, 0.3, std("#2a2c31", 0.35, 0.6), V(0, 0.012 + 0.1075, 0)));
  lap.add(box(0.018, 0.002, 0.294, silver, V(0, 0.223, 0)), box(0.018, 0.207, 0.002, black, V(0, 0.116, -0.049)));
  for (const y of [0.048, 0.068, 0.17]) lap.add(box(0.019, 0.011, 0.003, metal, V(0, y, -0.047)));
  scene.add(lap);

  // ---------- Framed photo ----------
  const frame = new THREE.Group();
  frame.position.set(0.64, TOP, -0.19);
  frame.rotation.y = -0.2;
  const tilt = new THREE.Group();
  tilt.rotation.x = -0.13;
  tilt.add(box(0.14, 0.19, 0.014, std("#141416", 0.4, 0.1), V(0, 0.095, 0)));
  const matP = new THREE.Mesh(new THREE.PlaneGeometry(0.122, 0.172), std("#ece7dd", 0.9));
  matP.position.set(0, 0.095, 0.0072);
  tilt.add(matP);
  const goatTex = await portrait;
  opts.onProgress?.(0.6);
  if (goatTex) goatTex.colorSpace = THREE.SRGBColorSpace;
  const photo = new THREE.Mesh(
    new THREE.PlaneGeometry(0.092, 0.13),
    new THREE.MeshStandardMaterial({ map: goatTex, roughness: 0.35, color: goatTex ? "#ffffff" : "#556" }),
  );
  photo.position.set(0, 0.097, 0.0075);
  tilt.add(photo);
  const goldFrame = std("#dca75d", 0.26, 0.63);
  for (const sign of [-1, 1]) {
    tilt.add(box(0.003, 0.175, 0.002, goldFrame, V(sign * 0.062, 0.095, 0.008)));
    tilt.add(box(0.126, 0.003, 0.002, goldFrame, V(0, 0.095 + sign * 0.087, 0.008)));
  }
  frame.add(tilt);
  scene.add(frame);
  pick("about", frame);

  // ---------- About me: a card that rises out of the photo frame ----------
  const aboutC = makeCanvas(1400, 1250);
  paintAboutCard(aboutC.g, aboutC.c.width, aboutC.c.height, content.about, BRAND.blue);
  const aboutTex = texFrom(aboutC.c);
  aboutTex.needsUpdate = true;
  const aboutW = 0.352;
  const aboutH = (aboutW * aboutC.c.height) / aboutC.c.width;
  const aboutAt = V(0.63, TOP + 0.35, -0.15);
  const aboutCard = new THREE.Group();
  aboutCard.position.copy(aboutAt);
  aboutCard.rotation.set(-0.06, -0.2, -0.026, "YXZ");
  const aboutMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(aboutW, aboutH),
    new THREE.MeshBasicMaterial({ map: aboutTex, transparent: true, toneMapped: false, depthWrite: false, opacity: 0 }),
  );
  // Brass stand joins the profile to the photograph. The note retracts
  // behind the frame on departure.
  const aboutInner = new THREE.Group();
  const paperBack = box(aboutW, aboutH, 0.004, std("#d1b17f", 0.7), V(0, 0, -0.0025));
  const clasp = box(0.062, 0.012, 0.008, goldFrame, V(0, -aboutH / 2, 0.002));
  const mount = box(0.012, 0.02, 0.012, goldFrame, V(0, -aboutH / 2 - 0.006, -0.007));
  aboutInner.add(paperBack, mount, clasp, aboutMesh);
  aboutCard.add(aboutInner);
  aboutCard.visible = false;
  aboutMesh.renderOrder = 12;

  scene.add(aboutCard);
  let aboutVis = 0;

  // ---------- Cup ----------
  const cup = makeMug();
  cup.position.set(0.79, TOP + 0.004, 0.1);
  const coaster = mesh(new THREE.CylinderGeometry(0.054, 0.052, 0.004, 72), std("#9c5832", 0.82));
  coaster.position.set(0.79, TOP + 0.002, 0.1);
  scene.add(coaster);
  const trim = mesh(new THREE.TorusGeometry(0.051, 0.0006, 8, 72), std("#e5a556", 0.34, 0.56));
  trim.rotation.x = Math.PI / 2;
  trim.position.set(0.79, TOP + 0.004, 0.1);
  scene.add(trim);
  scene.add(cup);
  pick("cup", cup);
  const intro = createIntro(scene, cup, low);

  // ---------- Plant ----------
  const plant = new THREE.Group();
  plant.position.set(-0.76, TOP, -0.06);
  const prof = [
    V(0, 0, 0),
    V(0.085, 0, 0),
    V(0.095, 0.02, 0),
    V(0.112, 0.19, 0),
    V(0.118, 0.2, 0),
    V(0.11, 0.2, 0),
    V(0.105, 0.185, 0),
    V(0, 0.16, 0),
  ].map((p) => new THREE.Vector2(p.x, p.y));
  const potGeo = new THREE.LatheGeometry(prof, 72);
  const pos = potGeo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const r = Math.hypot(x, z);
    if (r < 0.06) continue;
    const a = Math.atan2(z, x);
    const s = 1 + 0.035 * Math.abs(Math.sin(a * 18));
    pos.setXYZ(i, x * s, pos.getY(i), z * s);
  }
  potGeo.computeVertexNormals();
  plant.add(mesh(potGeo, std("#8b9297", 0.75)));
  const soil = mesh(new THREE.CircleGeometry(0.104, 32), std("#2a1d14", 1));
  soil.rotation.x = -Math.PI / 2;
  soil.position.y = 0.187;
  plant.add(soil);
  const stemMat = std("#3f5a2a", 0.6);
  const leafMat = std("#ffffff", 0.41);
  const leafGeo = new THREE.SphereGeometry(1, 16, 10);
  const lp = leafGeo.attributes.position;
  for (let i = 0; i < lp.count; i++) {
    const x = lp.getX(i),
      z = lp.getZ(i);
    lp.setXYZ(i, x, lp.getY(i) + 1.1 * Math.abs(z) - 1.3 * x * x, z * (1 - 0.36 * x));
  }
  leafGeo.computeVertexNormals();
  const stems: { g: THREE.Group; phase: number }[] = [];
  const nStems = low ? 7 : 11;
  const q = new THREE.Quaternion();
  const sc = new THREE.Vector3();
  for (let s = 0; s < nStems; s++) {
    const a = (s / nStems) * Math.PI * 2 + rnd() * 0.4;
    const lean = 0.12 + rnd() * 0.32;
    const len = 0.29 + rnd() * 0.24;
    const g = new THREE.Group();
    g.position.set(0.042 * Math.sin(a), 0.18, 0.042 * Math.cos(a));
    g.rotation.set(Math.cos(a) * lean, 0, -Math.sin(a) * lean);
    const stem = mesh(new THREE.CylinderGeometry(0.0035, 0.006, len, 6), stemMat);
    stem.position.y = len / 2;
    g.add(stem);
    const pairs = 6 + Math.floor(rnd() * 4);
    const leaves = new THREE.InstancedMesh(leafGeo, leafMat, pairs * 2 + 1);
    leaves.castShadow = !low;
    let li = 0;
    for (let p = 0; p < pairs; p++) {
      const y = len * (0.3 + (0.7 * p) / pairs);
      for (const side of [-1, 1]) {
        const e = new THREE.Euler(0.24 * side, a + (side < 0 ? Math.PI : 0), 0.36 + rnd() * 0.46, "YXZ");
        q.setFromEuler(e);
        const L = 0.036 + 0.017 * Math.sin((p / pairs) * Math.PI);
        sc.set(L, 0.004, L * 0.48);
        const off = V(L * 0.9, 0, 0).applyQuaternion(q);
        m4.compose(V(off.x, y + off.y, off.z), q, sc);
        leaves.setColorAt(li, new THREE.Color().setHSL(0.29 + rnd() * 0.07, 0.48, 0.23 + 0.13 * (p / pairs)));
        leaves.setMatrixAt(li++, m4);
      }
    }
    q.identity();
    m4.compose(V(0, len + 0.012, 0), q, V(0.012, 0.024, 0.006));
    leaves.setColorAt(li, new THREE.Color("#658540"));
    leaves.setMatrixAt(li, m4);
    g.add(leaves);
    plant.add(g);
    stems.push({ g, phase: rnd() * Math.PI * 2 });
  }
  scene.add(plant);
  pick("plant", plant);

  // ---------- Ball under the desk ----------
  const ball = mesh(
    new THREE.SphereGeometry(0.11, 64, 48),
    new THREE.MeshPhysicalMaterial({ color: "#ffffff", bumpScale: 0.0012, roughness: 0.58, clearcoat: 0.17, clearcoatRoughness: 0.38 }),
  );
  const ballHome = V(0.32, 0.11, 0.04);
  ball.position.copy(ballHome);
  {
    // The 2026 World Cup ball's look (made by desk3d/ball-trionda.py).
    const bm = ball.material as THREE.MeshPhysicalMaterial;
    const [map, bump] = await ballMaps;
    if (map) {
      map.colorSpace = THREE.SRGBColorSpace;
      map.anisotropy = 8;
      bm.map = map;
    }
    if (!map) bm.map = ballTex();
    if (bump) bm.bumpMap = bump;
    bm.needsUpdate = true;
  }
  scene.add(ball);
  pick("projects", ball);
  const ballShadow = new THREE.Mesh(
    new THREE.CircleGeometry(0.13, 32),
    new THREE.MeshBasicMaterial({ map: glow, color: "#000000", transparent: true, opacity: 0.5, depthWrite: false }),
  );
  ballShadow.rotation.x = -Math.PI / 2;
  ballShadow.position.set(ballHome.x, 0.002, ballHome.z);
  scene.add(ballShadow);
  let ballShadowBase = 0.5;

  const [phoneImgs, ballImgs] = await images;
  // ---------- Project cards that rise out of the ball ----------
  // Like collectible cards in a game: the one you're on comes to the front,
  // the others wait on either side. Buttons drawn on them open the links.
  const cardW = 0.225;
  const cardH = cardW * 1.375;
  const cardsAt = V(0.055, 0.203, 0.056);
  const cardsYaw = 0.035;
  const cards = new THREE.Group();
  cards.position.copy(cardsAt);
  cards.rotation.set(-0.12, cardsYaw, 0, "YXZ");
  const cardItems = content.ball.map((it, i) => {
    const cc = makeCanvas(1024, 1408);
    const tex = texFrom(cc.c);
    const btn = paintProjectCard(cc.g, cc.c.width, cc.c.height, it, ballImgs[i], i, content.ball.length, BRAND.orange, "Football");
    tex.needsUpdate = true;
    const m = new THREE.Mesh(
      new THREE.PlaneGeometry(cardW, cardH),
      new THREE.MeshBasicMaterial({ map: tex, transparent: true, toneMapped: false, depthWrite: false, opacity: 0 }),
    );
    const halo = new THREE.Mesh(
      new THREE.PlaneGeometry(cardW * 1.7, cardH * 1.45),
      new THREE.MeshBasicMaterial({
        map: glowTex(),
        color: BRAND.orange,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        toneMapped: false,
      }),
    );
    halo.position.z = -0.004;
    const g = new THREE.Group();
    g.add(halo, m);
    cards.add(g);
    return { g, m, halo, btn, size: [cc.c.width, cc.c.height] as const, item: it };
  });
  cards.visible = false;
  scene.add(cards);
  let cardStep = 0;
  let cardPos = 0;
  let cardsVis = 0;

  // ---------- Phone lying on the desk ----------
  const phone = new THREE.Group();
  phone.position.set(-0.27, TOP, 0.17);
  phone.rotation.y = 0.32;
  const phW = 0.076;
  const phL = 0.158;
  phone.add(slab(phW, phL, 0.008, 0.011, std("#202229", 0.32, 0.55)));
  const phoneC = makeCanvas(1000, Math.round((1000 * (phL - 0.008)) / (phW - 0.006)));
  const phoneTex = texFrom(phoneC.c);
  const phoneScreen = new THREE.Mesh(
    new THREE.PlaneGeometry(phW - 0.006, phL - 0.008),
    new THREE.MeshBasicMaterial({ map: phoneTex, alphaTest: 0.5, toneMapped: false }),
  );
  phoneScreen.rotation.x = -Math.PI / 2;
  phoneScreen.position.y = 0.0085;
  phone.add(phoneScreen);
  for (const z of [-0.04, -0.021]) phone.add(box(0.002, 0.003, 0.015, silver, V(-0.04, 0.004, z)));
  phone.add(box(0.002, 0.003, 0.021, silver, V(0.04, 0.004, -0.029)));
  phone.add(box(0.012, 0.002, 0.002, metal, V(0, 0.004, 0.081)));
  for (const sign of [-1, 1])
    for (let i = 0; i < 5; i++) {
      const vent = new THREE.Mesh(new THREE.CircleGeometry(0.00075, 10), metal);
      vent.position.set(sign * (0.012 + i * 0.003), 0.004, 0.0811);
      phone.add(vent);
    }
  scene.add(phone);
  pick("finance", phone);
  let phoneStep = 0;
  let phoneButtons: Buttons = {};
  const paintPhoneNow = () => {
    if (!content.phone.length) return;
    phoneButtons = paintPhone(phoneC.g, phoneC.c.width, phoneC.c.height, content.phone, phoneImgs, phoneStep, BRAND.yellow);
    phoneTex.needsUpdate = true;
  };
  paintPhoneNow();

  // ---------- Diplomas on the wall ----------
  const diplomas = new THREE.Group();
  const diplomaSpots: THREE.Vector3[] = [];
  const frameWood = std("#2b1d14", 0.55);
  const schoolLogos = await logos;
  content.education.forEach((d, i) => {
    const g = new THREE.Group();
    const n = content.education.length;
    g.position.set(-0.12 + (i - (n - 1) / 2) * 0.54, 1.84, -0.448);
    g.rotation.z = (i % 2 ? 1 : -1) * 0.008;
    g.add(box(0.47, 0.355, 0.022, frameWood, V(0, 0, 0.011)));
    const matD = new THREE.Mesh(new THREE.PlaneGeometry(0.44, 0.325), std("#f7f3ea", 0.9));
    matD.position.z = 0.0225;
    g.add(matD);
    for (const sign of [-1, 1]) {
      g.add(box(0.004, 0.331, 0.004, goldFrame, V(sign * 0.222, 0, 0.023)));
      g.add(box(0.448, 0.004, 0.004, goldFrame, V(0, sign * 0.164, 0.023)));
    }
    // The diploma itself is lit like a screen so its text stays sharp and readable.
    const paper = new THREE.Mesh(
      new THREE.PlaneGeometry(0.4, 0.3),
      new THREE.MeshBasicMaterial({ map: diplomaTex(d, schoolLogos[i]), color: "#f2ece0" }),
    );
    paper.position.z = 0.023;
    g.add(paper);
    diplomaSpots.push(g.position.clone().add(V(0, 0, 0.03)));
    const glass = new THREE.Mesh(
      new THREE.PlaneGeometry(0.44, 0.325),
      new THREE.MeshStandardMaterial({ color: "#ffffff", roughness: 0.05, metalness: 0, transparent: true, opacity: 0.05 }),
    );
    glass.position.z = 0.0235;
    g.add(glass);
    diplomas.add(g);
  });
  scene.add(diplomas);
  if (content.education.length) pick("education", diplomas);
  const diplomaCenter = V(-0.12, 1.84, -0.43);
  // A small picture light above them.
  const picLight = new THREE.SpotLight("#ffe2b8", low ? 0 : 0.45, 1.6, 0.8, 0.8, 1.2);
  picLight.position.set(-0.12, 2.15, -0.2);
  picLight.target.position.copy(diplomaCenter);
  scene.add(picLight, picLight.target);

  // ---------- Cork board on the side wall ----------
  // Built from the page's own cards (see src/desk/paint.ts): same places, same
  // sizes, same words. The camera lands exactly square to it, one CSS pixel to
  // one CSS pixel, so the live HTML can take over without anything moving.
  const BOARD = { x: -1.87, top: 2.72, z: 1.95, maxW: 3.6, maxH: 2.4 };
  const corkTex = await cork;
  if (corkTex) {
    corkTex.colorSpace = THREE.SRGBColorSpace;
    corkTex.wrapS = corkTex.wrapT = THREE.RepeatWrapping;
    corkTex.anisotropy = 8;
  }
  const board = new THREE.Group();
  board.position.set(BOARD.x, BOARD.top, BOARD.z);
  board.rotation.y = Math.PI / 2;
  board.visible = false;
  scene.add(board);
  // Unlit, so the colours match the page. Dimmed on the way in, like the room.
  const flat = (color: string, map: THREE.Texture | null = null) => new THREE.MeshBasicMaterial({ color, map, toneMapped: false, fog: false });
  const corkMat = flat(corkTex ? "#ffffff" : "#c49462", corkTex);
  const corkColor = corkMat.color.clone();
  const boardWood = std("#6b452a", 0.6);
  let boardScale = 0.001; // metres per CSS pixel
  let papers: { hinge: THREE.Group; mat: THREE.MeshBasicMaterial }[] = [];
  function buildBoard(l: BoardLayout) {
    board.traverse((o) => {
      const m = o as THREE.Mesh;
      m.geometry?.dispose();
    });
    for (const q of papers) {
      q.mat.map?.dispose();
      q.mat.dispose();
    }
    board.clear();
    const k = (boardScale = Math.min(BOARD.maxW / l.w, BOARD.maxH / l.h));
    const w = l.w * k;
    const h = l.h * k;
    // Near the corner whatever its width, so it's in view early in the turn.
    BOARD.z = 0.9 + w / 2;
    board.position.z = BOARD.z;
    // The page tiles its cork every 420px from the top left corner.
    if (corkTex) {
      corkTex.repeat.set(l.w / 420, l.h / 420);
      corkTex.offset.set(0, 1 - l.h / 420);
    }
    const back = new THREE.Mesh(new THREE.PlaneGeometry(w, h), corkMat);
    back.position.y = -h / 2;
    board.add(back);
    for (const sign of [-1, 1]) {
      board.add(box(w + 0.09, 0.045, 0.045, boardWood, V(0, -h / 2 + sign * (h / 2 + 0.0225), 0.01)));
      board.add(box(0.045, h, 0.045, boardWood, V(sign * (w / 2 + 0.0225), -h / 2, 0.01)));
    }
    papers = l.papers.map((c, i) => {
      const map = new THREE.CanvasTexture(c.canvas);
      map.colorSpace = THREE.SRGBColorSpace;
      map.anisotropy = 8;
      const mat = flat("#ffffff", map);
      mat.transparent = true;
      mat.depthWrite = false;
      // The tilt turns about the middle of the card, the flutter hangs from the pin.
      const turn = new THREE.Group();
      turn.position.set((c.x - l.w / 2) * k, -c.y * k, 0.0006);
      turn.rotation.z = -c.tilt;
      const hinge = new THREE.Group();
      hinge.position.y = (c.h / 2) * k;
      const m = new THREE.Mesh(new THREE.PlaneGeometry(c.w * k, c.h * k), mat);
      m.position.y = -(c.h / 2) * k;
      m.renderOrder = 1 + i;
      hinge.add(m);
      turn.add(hinge);
      board.add(turn);
      renderer.initTexture(map);
      return { hinge, mat };
    });
  }
  /** `near` is 1 when the camera is square to the board: flat paper, true colours. */
  function moveBoard(near: number, time: number) {
    const lift = 1 - near;
    const lit = 0.62 + 0.38 * near;
    corkMat.color.copy(corkColor).multiplyScalar(lit);
    papers.forEach((q, i) => {
      q.hinge.rotation.x = -lift * (0.13 + 0.08 * Math.sin(time * 2.6 + i * 1.9));
      q.mat.color.setScalar(lit);
    });
  }

  // ---------- Dust in the light ----------
  let dust: THREE.Points | null = null;
  const dustBase: number[] = [];
  if (!low) {
    const n = 145;
    const arr = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      dustBase.push(-1.1 + rnd() * 2.2, 0.8 + rnd() * 1.1, -0.4 + rnd() * 1.4, rnd() * 10);
      arr.set([dustBase[i * 4], dustBase[i * 4 + 1], dustBase[i * 4 + 2]], i * 3);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(arr, 3));
    dust = new THREE.Points(
      geo,
      new THREE.PointsMaterial({
        map: glow,
        size: 0.012,
        color: "#ffe6c4",
        transparent: true,
        opacity: 0.5,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    scene.add(dust);
  }
  // ---------- Baked light ----------
  // Soft shadows and bounced light on the room and the desk top were baked
  // offline in Blender with Cycles (see desk3d/bake). Those surfaces show
  // their own colors times the baked light: steady, soft, and free to draw,
  // so phones get the same lighting. Real-time shadows stay on the objects.
  if (import.meta.env.DEV && import.meta.env.PUBLIC_DESK_BAKE === "1") {
    await import("./bake/export-entry");
    (globalThis as Record<string, unknown>).__deskScene = scene;
  } else {
    const baked = await loadBake([
      [floor, "floor", -1],
      [wall, "wall", -1],
      [side, "side", -1],
      [deskTop, "desk", 2],
    ]);
    if (baked) ballShadowBase = 0.2;
  }
  opts.onProgress?.(0.9);

  // ---------- Post: soft bloom, vignette, anti-aliasing ----------
  let composer: EffectComposer | null = null;
  let lens: ShaderPass | null = null;
  const plain = { value: 0 };
  if (floatOk && renderer.extensions.has("EXT_color_buffer_float")) {
    composer = new EffectComposer(
      renderer,
      new THREE.WebGLRenderTarget(1, 1, {
        type: THREE.HalfFloatType,
        samples: window.devicePixelRatio >= 1.6 ? 0 : 2,
        depthTexture: new THREE.DepthTexture(1, 1),
      }),
    );
    composer.addPass(new RenderPass(scene, camera));
    lens = focusPass(camera);
    composer.addPass(lens);
    const bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.2, 0.35, 1.5);
    // The glow is soft anyway: blur it at half the usual size, a quarter of the pixels.
    composer.addPass(bloom);
    // Vignette folded into the final pass: one full-screen draw fewer per frame.
    const out = new OutputPass();
    const head = "gl_FragColor = texture2D( tDiffuse, vUv );";
    const fs = out.material.fragmentShader;
    const toned = "gl_FragColor.rgb = NeutralToneMapping( gl_FragColor.rgb );";
    if (fs.includes(head) && fs.includes(toned)) {
      // uPlain turns the grading off as the camera lands on the cork board, so
      // the picture there has exactly the page's colours.
      out.material.uniforms.uPlain = plain;
      out.material.fragmentShader = fs
        .replace("uniform sampler2D tDiffuse;", "uniform sampler2D tDiffuse;\n\t\tuniform float uPlain;")
        .replace(
          head,
          head + "\n\t\t\tvec3 asIs = gl_FragColor.rgb;\n\t\t\tvec2 vgUv = ( vUv - vec2( 0.5 ) ) * 0.81;\n\t\t\tgl_FragColor.rgb = mix( gl_FragColor.rgb, vec3( 0.0 ), dot( vgUv, vgUv ) );",
        )
        .replace(toned, toned + "\n\t\t\t\tgl_FragColor.rgb = mix( gl_FragColor.rgb, asIs, uPlain );");
    }
    composer.addPass(out);
  }

  // ---------- Camera shots ----------
  pm.updateMatrixWorld(true);
  phone.updateMatrixWorld(true);
  cm.updateMatrixWorld(true);
  frame.updateMatrixWorld(true);
  const portraitWorld = () => portraitCorners.map((c) => pmBody.localToWorld(c.clone()));
  const center = (pts: THREE.Vector3[]) => pts.reduce((a, b) => a.add(b), V(0, 0, 0)).multiplyScalar(1 / pts.length);
  const pCenter = center(portraitWorld());
  const pNormal = V(0, 0, 1).applyQuaternion(pmBody.getWorldQuaternion(new THREE.Quaternion()));
  const phonePos = phone.localToWorld(V(0, 0.01, 0));
  const frameNormal = V(0, 0, 1).applyQuaternion(frame.getWorldQuaternion(new THREE.Quaternion()));

  const shots: Record<string, Shot> = {
    top: { focus: V(0.0, 1.0, -0.12), dir: V(0, 0.3, 1).normalize(), halfW: 0.95, halfH: 0.925, accent: BRAND.blue },
    about: {
      focus: V(0.63, TOP + 0.262, -0.16),
      dir: frameNormal
        .clone()
        .add(V(-0.04, 0.12, 0.12))
        .normalize(),
      halfW: 0.186,
      halfH: 0.264,
      via: [V(0.55, 1.2, 0.95)],
      accent: BRAND.blue,
    },
    experience: {
      focus: V(-0.04, 1.125, -0.19),
      dir: V(0.08, 0.035, 1).normalize(),
      halfW: 0.6,
      halfH: 0.29,
      via: [V(0.3, 1.2, 0.9)],
      accent: BRAND.blue,
    },
    projects: {
      focus: V(0.18, 0.183, 0.05),
      dir: V(-0.08, 0.16, 1).normalize(),
      halfW: 0.285,
      halfH: 0.19,
      via: [V(0.05, 0.95, 0.75), V(0.25, 0.42, 0.95)],
      accent: BRAND.orange,
    },
    finance: { focus: phonePos, dir: V(0.057, 1, 0.24).normalize(), halfW: 0.041, halfH: 0.078, via: [V(-0.05, 0.75, 0.9)], accent: BRAND.yellow },
    // Only the path in from the desk top; from the diplomas travel() backs off
    // into the room instead. boardPose() works out where the camera lands.
    more: { focus: V(BOARD.x, 1.6, BOARD.z), dir: V(1, 0, 0), halfW: 1, halfH: 1, via: [V(0.12, 1.45, 1.35)], accent: BRAND.yellow },
    education: {
      focus: (diplomaSpots[0] ?? diplomaCenter).clone(),
      dir: V(0, 0, 1),
      halfW: 0.215,
      halfH: 0.165,
      // Up and well back from the monitors, so the way up from the phone shows the desk, not a monitor stand.
      via: [V(-0.2, 1.34, 0.9), V(-0.12, 1.6, 1.2)],
      accent: BRAND.lime,
    },
    contact: {
      focus: V(0.05, 0.95, -0.1),
      dir: V(0.32, 0.42, 1).normalize(),
      halfW: 1.05,
      halfH: 0.75,
      // From the board: a straight pull back while turning to face the desk.
      orbit: 0.12,
      accent: BRAND.blue,
    },
  };
  const xpDesk = shots.experience;
  const xpPhone: Shot = {
    focus: pCenter,
    dir: pNormal
      .clone()
      .add(V(0, 0.04, 0))
      .normalize(),
    halfW: pw * 0.53,
    halfH: ph * 0.52,
    via: [V(0.0, 1.15, 0.8)],
    accent: BRAND.blue,
  };
  const shotList = sceneIds.map((id) => shots[id] ?? shots.top);
  const xpIdx = sceneIds.indexOf("experience");
  const projIdx = sceneIds.indexOf("projects");
  const projDesk = shots.projects;
  const projPhone: Shot = { ...projDesk, focus: V(0.32, 0.287, 0.055), halfW: 0.14, halfH: 0.294 };
  const topDesk = shots.top;
  const topPhone: Shot = { ...topDesk, focus: V(0, 0.97, -0.12), halfW: 0.78, halfH: 0.7 };
  const topIdx = sceneIds.indexOf("top");
  const boardIdx = sceneIds.indexOf("more");
  const aboutIdx = sceneIds.indexOf("about");
  const aboutDesk = shots.about;
  const aboutPhone: Shot = { ...aboutDesk, focus: V(0.63, TOP + 0.25, -0.16), halfW: aboutW * 0.5, halfH: 0.266 };
  const eduIdx = sceneIds.indexOf("education");
  const eduDesk = shots.education;
  let eduStep = 0;
  const eduFocus = shots.education.focus;
  // On a phone the diploma fills most of the width; same focus point, so it follows the steps.
  const eduPhone: Shot = { ...eduDesk, halfW: 0.209, halfH: 0.16 };
  let vw = 1;
  let vh = 1;
  let regions: Region[] = sceneIds.map(() => ({ x: 0, y: 0, w: 1, h: 1 }));

  const fovFor = (w: number, h: number) => {
    const aspect = w / h;
    const base = 36;
    const minH = 44; // keep a decent horizontal field on tall phones
    const need = (2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(minH / 2)) / aspect) * 180) / Math.PI;
    return Math.min(68, Math.max(base, need));
  };

  /** `quat` overrides `target`: wide turns look steadier as one rotation. */
  type Pose = { pos: THREE.Vector3; target: THREE.Vector3; ox: number; oy: number; quat?: THREE.Quaternion };
  const UP = V(0, 1, 0);
  const lookM = new THREE.Matrix4();
  const quatOf = (p: Pose) => p.quat ?? new THREE.Quaternion().setFromRotationMatrix(lookM.lookAt(p.pos, p.target, UP));

  let boardScroll = 0;
  /** Square to the board, at the distance where one CSS pixel covers one. */
  function boardPose(): Pose {
    const y = BOARD.top - (boardScroll + vh / 2) * boardScale;
    const d = (vh * boardScale) / 2 / Math.tan(THREE.MathUtils.degToRad(baseFov / 2));
    return { pos: V(BOARD.x + d, y, BOARD.z), target: V(BOARD.x, y, BOARD.z), ox: 0, oy: 0 };
  }

  function poseFor(idx: number, time = 0): Pose {
    if (idx === boardIdx) return boardPose();
    const s = shotList[idx];
    const r = regions[idx];
    const tanY = Math.tan(THREE.MathUtils.degToRad(baseFov / 2));
    const ty = (tanY * r.h) / vh;
    const tx = (tanY * r.w) / vh;
    const d = Math.max(s.halfW / tx, s.halfH / ty) * 1.055 + (s === shotList[topIdx] || s === shots.contact ? 0.3 : 0.022);
    const dir = s.dir.clone();
    if (s.orbit) dir.applyAxisAngle(V(0, 1, 0), Math.sin(time * 0.15) * s.orbit);
    return {
      pos: s.focus.clone().addScaledVector(dir, d),
      target: s.focus.clone(),
      ox: vw / 2 - (r.x + r.w / 2),
      oy: vh / 2 - (r.y + r.h / 2),
    };
  }

  /** Coming straight from the desk top (no diplomas), look up at the board before turning, not down across the floor. */
  function turnHead(a: Pose, b: Pose, lookUp: boolean, t: number, arriving: boolean): THREE.Quaternion {
    // Arriving, the head turns a little ahead of the feet, so the board is in view for most of the move.
    if (!lookUp) return quatOf(a).slerp(quatOf(b), arriving ? 1 - Math.pow(1 - t, 2) : t);
    const mid = new THREE.Quaternion().setFromRotationMatrix(lookM.lookAt(V(0.1, 1.5, 1.2), V(BOARD.x, 1.62, BOARD.z - 0.5), UP));
    const first = quatOf(a).slerp(mid, t);
    return first.slerp(mid.slerp(quatOf(b), t), t);
  }

  // Where the camera backs off to between the diplomas and the board: the desk,
  // the diplomas and the near edge of the board are all in view from here.
  const BACK_OFF = V(0.5, 1.9, 2.45);
  const backOffQuat = new THREE.Quaternion().setFromRotationMatrix(
    lookM.lookAt(BACK_OFF, BACK_OFF.clone().add(V(-Math.sin(0.4), -0.3, -Math.cos(0.4))), UP),
  );
  const SWING = [0.42, 0.8];
  /** Curve parameter (back-off point at 1/3, in front of the board at 2/3) for the flight's progress. */
  const legs = (t: number) =>
    t < SWING[0] ? (t / SWING[0]) / 3 : t < SWING[1] ? (1 + (t - SWING[0]) / (SWING[1] - SWING[0])) / 3 : (2 + (t - SWING[1]) / (1 - SWING[1])) / 3;
  /** Turn toward the room as it backs off, swing onto the board, and be square to it before the last stretch. */
  function swingToBoard(a: Pose, b: Pose, t: number): THREE.Quaternion {
    const s = THREE.MathUtils.smoothstep;
    if (t < SWING[0]) return quatOf(a).slerp(backOffQuat, s(t, 0, SWING[0]));
    return backOffQuat.clone().slerp(quatOf(b), s(t, SWING[0], SWING[1]));
  }

  const fromDesk = (i: number) => sceneIds[i] === "finance" || sceneIds[i] === "projects";
  const curveCache = new Map<string, THREE.CatmullRomCurve3>();
  function travel(ia: number, ib: number, t: number, time: number): Pose {
    const a = poseFor(ia, time);
    if (ia === ib || t <= 0) return a;
    const b = poseFor(ib, time);
    if (t >= 1) return b;
    // From the diplomas to the board: back off into the room with the desk and
    // the diplomas in view, swing left onto the board, then come straight in.
    const intoBoard = ib === boardIdx && !fromDesk(ia);
    const via = intoBoard ? [BACK_OFF.clone(), b.pos.clone().add(V(Math.min(0.45, b.pos.x - BOARD.x), 0, 0))] : (shotList[ib].via ?? []);
    const key = `${ia}-${ib}`;
    let curve = curveCache.get(key);
    if (!curve) {
      curve = new THREE.CatmullRomCurve3([a.pos, ...via, b.pos], false, "centripetal");
      curveCache.set(key, curve);
    } else if (!curve.points[0].equals(a.pos) || !curve.points[curve.points.length - 1].equals(b.pos)) {
      // Only the orbit and diploma positions vary between layout changes.
      curve.points[0].copy(a.pos);
      curve.points[curve.points.length - 1].copy(b.pos);
      if (intoBoard) curve.points[2].copy(via[1]);
      curve.updateArcLengths();
    }
    const tt = t;
    // Into the board the legs are timed, not spread by length: the long
    // back-off is over by the time the swing starts.
    const pos = intoBoard ? curve.getPoint(legs(tt)) : curve.getPointAt(tt);
    return {
      pos,
      // Up from the phone the eyes stay on the desk until the camera is clear of the monitor stands.
      target: a.target.clone().lerp(b.target, sceneIds[ia] === "finance" ? tt * tt : tt),
      ox: THREE.MathUtils.lerp(a.ox, b.ox, tt),
      oy: THREE.MathUtils.lerp(a.oy, b.oy, tt),
      quat: intoBoard
        ? swingToBoard(a, b, tt)
        : ia === boardIdx || ib === boardIdx
          ? turnHead(a, b, ib === boardIdx && fromDesk(ia), tt, ib === boardIdx)
          : undefined,
    };
  }

  // Menu taps fly straight there instead of racing through every stop between.
  const from = { pos: V(0, 0, 0), quat: new THREE.Quaternion(), ox: 0, oy: 0, near: 0 };
  function fly(p: Pose, k: number) {
    const far = from.pos.distanceTo(p.pos);
    p.quat = from.quat.clone().slerp(quatOf(p), k);
    p.pos.lerpVectors(from.pos, p.pos, k);
    // Back off into the room halfway, clear of the monitors and the plant.
    const out = Math.sin(Math.PI * k);
    p.pos.z += out * Math.min(0.55, far * 0.4);
    p.pos.y += out * Math.min(0.12, far * 0.1);
    p.ox = THREE.MathUtils.lerp(from.ox, p.ox, k);
    p.oy = THREE.MathUtils.lerp(from.oy, p.oy, k);
  }

  let lastPose: Pose | null = null;
  function applyPose(p: Pose) {
    lastPose = p;
    camera.position.copy(p.pos);
    if (p.quat) camera.quaternion.copy(p.quat);
    else camera.lookAt(p.target);
    camera.setViewOffset(vw, vh, p.ox, p.oy, vw, vh);
    camera.updateMatrixWorld();
  }

  // ---------- Interaction ----------
  const ray = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  let hovered: Pickable | null = null;
  let typing = 0;
  let ballSpin = 0;
  let ballHop = 0;
  let rustle = 0;
  let party = 0;

  function pickAt(x: number, y: number): Pickable | null {
    ndc.set((x / vw) * 2 - 1, -(y / vh) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    const hits = ray.intersectObjects(
      pickables.map((p) => p.root),
      true,
    );
    for (const h of hits) {
      let o: THREE.Object3D | null = h.object;
      while (o && !o.userData.pick) o = o.parent;
      const id = o?.userData.pick as string | undefined;
      if (id) return pickables.find((p) => p.id === id) ?? null;
    }
    // The neon sign is a decal; test it on its own.
    if (ray.intersectObject(neon).length) return { id: "neon", root: neon, hop: 0 };
    return null;
  }

  /** Buttons drawn on the front card and on the phone. */
  type LinkHit = { kind: "open" | "source" | "card"; url?: string; step?: number };
  const inRect = (r: [number, number, number, number] | undefined, px: number, py: number) =>
    !!r && px >= r[0] && px <= r[0] + r[2] && py >= r[1] && py <= r[1] + r[3];
  function linkAt(x: number, y: number): LinkHit | null {
    ndc.set((x / vw) * 2 - 1, -(y / vh) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    if (cards.visible && cardsVis > 0.6) {
      const hit = ray.intersectObjects(
        cardItems.map((c) => c.m),
        false,
      )[0];
      if (hit?.uv) {
        const i = cardItems.findIndex((c) => c.m === hit.object);
        const c = cardItems[i];
        if (Math.abs(i - cardPos) > 0.5) return { kind: "card", step: i };
        const px = hit.uv.x * c.size[0];
        const py = (1 - hit.uv.y) * c.size[1];
        if (inRect(c.btn.open, px, py)) return { kind: "open", url: c.item.url };
        if (inRect(c.btn.source, px, py)) return { kind: "source", url: c.item.source };
        return null;
      }
    }
    const ph = ray.intersectObject(phoneScreen, false)[0];
    if (arrivedAt === "finance" && ph?.uv && content.phone.length) {
      const px = ph.uv.x * phoneC.c.width;
      const py = (1 - ph.uv.y) * phoneC.c.height;
      const it = content.phone[phoneStep];
      if (inRect(phoneButtons.open, px, py)) return { kind: "open", url: it.url };
      if (inRect(phoneButtons.source, px, py)) return { kind: "source", url: it.source };
    }
    return null;
  }

  function hover(x: number, y: number): string | null {
    const l = linkAt(x, y);
    if (l) return l.kind;
    const p = pickAt(x, y);
    if (p?.id !== hovered?.id) {
      hovered = p;
      if (p) p.hop = 1;
    }
    return p?.id ?? null;
  }
  function poke(x: number, y: number): string | null {
    const l = linkAt(x, y);
    if (l?.kind === "card") return `step:projects:${l.step}`;
    if (l?.url) return `open:${l.url}`;
    const p = pickAt(x, y);
    if (!p) return null;
    p.hop = 1;
    if (p.id === "projects") {
      ballSpin = 9;
      ballHop = 1;
    }
    if (p.id === "keys") typing = 2.5;
    if (p.id === "plant") rustle = 1;
    if (p.id === "neon" || p.id === "button") party = 4;
    return p.id;
  }

  // ---------- Frame ----------
  const accentNow = new THREE.Color(BRAND.blue);
  const accentA = new THREE.Color();
  const accentB = new THREE.Color();
  let lastTime = 0;
  let typeClock = 0;
  let mixNow = 0;
  let arrivedAt = "";
  let arriveClock = 9;
  let phoneGlow = 0.55;
  let baseFov = 36;
  let editorClock = 0;
  let lastShadow = -Infinity;
  let wasScrolling = false;

  // ---------- Resolution ----------
  // Fixed at the device's sharpness (capped for very large screens), so text
  // on the screens and cards always stays crisp.
  let baseDpr = 1;
  function applySize() {
    renderer.setPixelRatio(baseDpr);
    renderer.setSize(vw, vh, false);
    composer?.setPixelRatio(baseDpr);
    composer?.setSize(vw, vh);
  }
  const smooth01 = (a: number, b: number, v: number) => {
    const x = Math.min(1, Math.max(0, (v - a) / (b - a)));
    return x * x * (3 - 2 * x);
  };

  function draw(f: Frame) {
    const dt = Math.min(0.05, Math.max(0, f.time - lastTime));
    lastTime = f.time;
    const time = f.reduced ? 0 : f.time;
    const eduTarget = diplomaSpots[Math.min(eduStep, diplomaSpots.length - 1)];
    if (eduTarget) eduFocus.lerp(eduTarget, f.reduced ? 1 : 1 - Math.exp(-dt * 5));
    boardScroll = f.boardScroll;
    const flight = f.flight ?? 1;
    const p = travel(f.ia, f.ib, f.t, time);
    // How square the camera is to the cork board: no sway once it's there.
    const onBoard = f.ia === boardIdx ? 1 - f.t : f.ib === boardIdx ? f.t : 0;
    const near = flight < 1 ? onBoard * flight + from.near * (1 - flight) : onBoard;
    if (!f.reduced) {
      const dist = p.pos.distanceTo(p.target);
      const k2 = Math.min(1, dist / 1.6) * (1 - onBoard);
      p.pos.x += (Math.sin(time * 0.37) * 0.006 + f.px * 0.03) * k2;
      p.pos.y += (Math.sin(time * 0.51) * 0.004 - f.py * 0.018) * k2;
    }
    // Mid-move: lift a little and widen the lens, like a crane shot.
    const arc = f.ia !== f.ib && !f.reduced ? Math.sin(Math.PI * f.t) : 0;
    p.pos.y += arc * Math.min(0.12, p.pos.distanceTo(p.target) * 0.08);
    // Opening shot: coffee first, then the desk.
    const introT = f.intro ?? INTRO_LEN;
    const ir = intro.update(introT, time, f.reduced, p.pos, p.target, camera.aspect, baseFov);
    if (introT < INTRO_LEN) {
      p.pos.copy(ir.pos);
      p.target.copy(ir.target);
      p.ox *= ir.blend;
      p.oy *= ir.blend;
    }
    if (flight < 1) fly(p, flight);
    board.visible = papers.length > 0 && near > 0;
    if (board.visible) moveBoard(near, time);
    plain.value = near;
    const fovNow = baseFov + (arc + (flight < 1 ? Math.sin(Math.PI * flight) : 0)) * 5 + ir.fov;
    if (Math.abs(camera.fov - fovNow) > 0.01) {
      camera.fov = fovNow;
      camera.updateProjectionMatrix();
    }
    applyPose(p);

    // Arrival: the thing you came to see reacts once.
    const landed = flight > 0.6;
    const here = f.t === 0 && landed ? sceneIds[f.ia] : "";
    if (here !== arrivedAt) {
      arrivedAt = here;
      if (here && !f.reduced) arriveClock = 0;
    }
    arriveClock += dt;

    // Accent light follows the stop you're at.
    accentA.set(shotList[f.ia].accent);
    accentB.set(shotList[f.ib].accent);
    accentNow.copy(accentA).lerp(accentB, f.t);
    if (party > 0 && !f.reduced) {
      party -= dt;
      accentNow.setHSL((f.time * 0.6) % 1, 0.9, 0.55);
    }
    led.color.copy(accentNow);
    (ledGlow.material as THREE.MeshBasicMaterial).color.copy(accentNow);
    neonMat.color.copy(accentNow).multiplyScalar(2.2);
    (neonHalo.material as THREE.MeshBasicMaterial).color.copy(accentNow);
    neonMat.opacity = 1;
    // Screens: code scrolls; experience wipes in while you're at that stop.
    let mixT = 0;
    if (f.ia === xpIdx) mixT = f.t === 0 ? 1 : 1 - smooth01(0, 0.35, f.t);
    if (f.ib === xpIdx && f.ia !== xpIdx) mixT = smooth01(0.55, 0.95, f.t);
    if (!landed) mixT = 0;
    const k3 = f.reduced ? 1 : 1 - Math.exp(-dt * 5);
    mixNow += (mixT - mixNow) * k3;
    for (const m of [pMat, cMat]) {
      m.uniforms.uBlank.value = 1 - ir.screens;
      m.uniforms.uMix.value = mixNow;
      m.uniforms.uTime.value = time;
      m.uniforms.uAccent.value.copy(accentNow);
    }
    // The experience document scrolls with the page while you're at that stop.
    if (jobs.length && (mixT > 0 || mixNow > 0.001)) {
      const d = docFor(compactMode ? "tall" : "wide");
      let prog = 0;
      if (f.ia === xpIdx) prog = f.t === 0 ? f.hold : 1;
      const offT = smooth01(0.06, 0.94, prog) * d.maxOff;
      // Page progress is already smoothed by the camera controller.
      xpOff = offT;
      (compactMode ? pMat : cMat).uniforms.uDocOff.value = xpOff;
      const k = jobInView(xpOff);
      if (k !== xpStep) {
        xpStep = k;
        const listC = compactMode ? cInfoC : pInfoC;
        paintXpList(listC.g, listC.c.width, listC.c.height, jobs, xpStep, accentHex);
        (compactMode ? cInfo : pInfo).needsUpdate = true;
      }
    }
    pMat.uniforms.uScroll.value = (time * 0.012) % 1;
    cMat.uniforms.uScroll.value = (time * 0.009 + 0.3) % 1;
    // Not during the opening: a full-canvas repaint and upload each second shows as a hitch.
    if (introT >= INTRO_LEN && !f.scrolling && time - editorClock > 1 && mixNow < 0.99 && (f.ia === 0 || f.ib === xpIdx || f.ib === sceneIds.length - 1)) {
      editorClock = time;
      paintEditor(chromeC.g, chromeC.c.width, chromeC.c.height, BRAND.blue, time);
      chromeTex.needsUpdate = true;
    }

    // The about card rises out of the photo frame while you're at that stop.
    let avT = 0;
    // Leaving, it is gone well before the experience text wipes in on the monitors.
    if (f.ia === aboutIdx) avT = f.t === 0 ? 1 : 1 - smooth01(0, 0.12, f.t);
    if (f.ib === aboutIdx && f.ia !== aboutIdx) avT = smooth01(0.6, 0.95, f.t);
    if (!landed) avT = 0;
    aboutVis += (avT - aboutVis) * (f.reduced ? 1 : 1 - Math.exp(-dt * (avT < aboutVis ? 14 : 6)));
    aboutCard.visible = aboutVis > 0.01;
    if (aboutCard.visible) {
      const e = 1 - Math.pow(1 - Math.min(1, aboutVis * 1.2), 3);
      const over = 1 + Math.sin(e * Math.PI) * 0.06;
      aboutInner.position.set(0, -(1 - e) * 0.2 + Math.sin(time * 1.2) * 0.004, 0);
      aboutInner.scale.setScalar(Math.max(0.001, e * over));
      aboutMesh.material.opacity = e;
    }
    // Project cards rise out of the ball while you're at that stop.
    let cvT = 0;
    if (f.ia === projIdx) cvT = f.t === 0 ? 1 : 1 - smooth01(0, 0.3, f.t);
    if (f.ib === projIdx && f.ia !== projIdx) cvT = smooth01(0.6, 0.95, f.t);
    if (!landed) cvT = 0;
    cardsVis += (cvT - cardsVis) * (f.reduced ? 1 : 1 - Math.exp(-dt * 6));
    cardPos += (cardStep - cardPos) * (f.reduced ? 1 : 1 - Math.exp(-dt * 7));
    cards.visible = cardsVis > 0.01;
    if (cards.visible) {
      cardItems.forEach((c, i) => {
        const k = i - cardPos;
        const ak = Math.min(1, Math.abs(k));
        const e0 = Math.min(1, Math.max(0, cardsVis * 1.5 - i * 0.18));
        const e = 1 - Math.pow(1 - e0, 3);
        const over = 1 + Math.sin(e * Math.PI) * 0.06;
        c.g.position.set(k * cardW * 0.14, -(1 - e) * 0.12 + Math.sin(time * 1.3 + i * 1.7) * 0.002, -Math.abs(k) * 0.038);
        c.g.rotation.set(0, -k * 0.08, -k * 0.1);
        c.g.scale.setScalar(Math.max(0.001, e * over * (1 - ak * 0.04)));
        const mm = c.m.material as THREE.MeshBasicMaterial;
        mm.opacity = e;
        mm.color.setScalar(1 - ak * 0.35);
        (c.halo.material as THREE.MeshBasicMaterial).opacity = e * (1 - ak) * 0.11;
        c.g.renderOrder = c.m.renderOrder = c.halo.renderOrder = 10 - Math.round(Math.abs(k) * 2);
      });
    }

    // Little life on the desk.
    for (const s of stems) {
      const amp = 0.018 + rustle * 0.09;
      s.g.rotation.y = Math.sin(time * 0.8 + s.phase) * amp;
    }
    rustle = Math.max(0, rustle - dt * 0.8);

    typeClock -= dt;
    if (typing > 0 || (f.ia === 0 && f.t === 0 && time > 0)) {
      if (typeClock <= 0) {
        keyPress[Math.floor(rnd() * keyCount)] = 1;
        typeClock = typing > 0 ? 0.05 : 0.35 + rnd() * 0.5;
      }
    }
    typing = Math.max(0, typing - dt);
    let anyKey = false;
    for (let i = 0; i < keyCount; i++)
      if (keyPress[i] > 0) {
        keyPress[i] = Math.max(0, keyPress[i] - dt * 7);
        anyKey = true;
      }
    if (anyKey) updateKeys();

    if (f.reduced) ballSpin = ballHop = 0;
    const spinTime = time;
    ball.rotation.x = -0.3 + 0.055 * Math.sin(spinTime * 0.47) + ballSpin * 0.7;
    ball.rotation.y = -0.16 + 0.11 * Math.sin(spinTime * 0.38);
    ball.rotation.z = 0.1 * Math.cos(spinTime * 0.32);
    ballSpin = Math.max(0, ballSpin - dt * 5);
    ballHop = Math.max(0, ballHop - dt * 1.6);
    ball.position.y = ballHome.y + Math.abs(Math.sin(ballHop * Math.PI * 2)) * 0.06 * ballHop;
    if (!f.reduced && arrivedAt === "projects" && arriveClock < 0.1) ballHop = Math.max(ballHop, 0.7);
    // squash and stretch on each landing
    const land = ballHop > 0 ? Math.max(0, 1 - (ball.position.y - ballHome.y) / 0.012) * ballHop : 0;
    ball.scale.set(1 + land * 0.08, 1 - land * 0.15, 1 + land * 0.08);
    // phone screen wakes up when you arrive
    const wakeT = arrivedAt === "finance" ? Math.min(1, arriveClock * 2.5) : 0;
    phoneGlow += ((arrivedAt === "finance" ? 1 : 0.55) - phoneGlow) * (1 - Math.exp(-dt * 4));
    phoneScreen.material.color.setScalar(phoneGlow + Math.sin(wakeT * Math.PI) * 0.12);
    // frame wobbles and settles
    const fw = arrivedAt === "about" ? Math.exp(-arriveClock * 3.5) * Math.sin(arriveClock * 14) * 0.05 : 0;
    frame.rotation.z = fw;
    (ballShadow.material as THREE.MeshBasicMaterial).opacity = ballShadowBase * (1 - (ball.position.y - ballHome.y) * 6);

    for (const pk of pickables) {
      pk.hop = Math.max(0, pk.hop - dt * 2.2);
      const lift = f.reduced ? 0 : Math.sin(pk.hop * Math.PI) * 0.012;
      if (pk.id !== "projects" && pk.id !== "experience" && pk.id !== "education")
        pk.root.position.y = (pk.root.userData.baseY ??= pk.root.position.y) + lift;
    }

    if (dust) {
      dust.visible = introT >= 6 && (f.ia !== xpIdx || f.t > 0.1);
      const arr = (dust.geometry.attributes.position as THREE.BufferAttribute).array as Float32Array;
      for (let i = 0; i < arr.length / 3; i++) {
        const ph = dustBase[i * 4 + 3];
        arr[i * 3] = dustBase[i * 4] + Math.sin(time * 0.12 + ph) * 0.05;
        arr[i * 3 + 1] = dustBase[i * 4 + 1] + Math.sin(time * 0.09 + ph * 2) * 0.06;
      }
      dust.geometry.attributes.position.needsUpdate = true;
    }

    // Intro: the neon sign and the monitors power on during the reveal.
    intro.sync();
    renderer.toneMappingExposure = baseExposure * (1 - ir.dark * 0.75);
    if (ir.neon < 1) {
      neonMat.opacity = ir.neon;
      (neonHalo.material as THREE.MeshBasicMaterial).color.multiplyScalar(ir.neon);
      led.intensity = ledBase * ir.neon;
    } else led.intensity = ledBase;
    if (ir.screens < 1) {
      screenFill.intensity = fillBase * (0.25 + 0.75 * ir.screens);
    } else screenFill.intensity = fillBase;

    // The directional light is fixed in world space and the props barely move,
    // so the shadow map is redrawn a few times a second. It follows every frame
    // during the opening, on arrival and while the plant shakes.
    if (!low) {
      renderer.shadowMap.autoUpdate = false;
      const busy = introT < INTRO_LEN || arriveClock < 1.4 || rustle > 0.02 || (wasScrolling && !f.scrolling);
      if (busy || f.time - lastShadow >= 1 / 12) {
        renderer.shadowMap.needsUpdate = true;
        lastShadow = f.time;
      }
    }
    wasScrolling = f.scrolling;
    if (composer && lens) {
      lens.enabled = introT < 7.6;
      if (lens.enabled) {
        lens.uniforms.depthMap.value = composer.readBuffer.depthTexture;
        lens.uniforms.focus.value = camera.position.distanceTo(cup.position) - 0.03 + ir.focusPad;
        const strength = 0.014 * (1 - smooth01(5.85, 7.6, introT));
        lens.uniforms.blur.value.set(strength / camera.aspect, strength);
      }
      composer.render(dt);
    } else renderer.render(scene, camera);
  }

  // Build every shader and upload every texture now, including the parts that
  // start hidden (the Chemex, the about card, the project cards), so nothing
  // stalls the first time it comes into view.
  intro.showAll(true);
  const hidden: THREE.Object3D[] = [];
  scene.traverse((o) => {
    // Lights stay as they are: the shaders are built for the lights in play.
    if (!o.visible && !(o as THREE.Light).isLight) {
      hidden.push(o);
      o.visible = true;
    }
  });
  // Compile against the buffer the scene really draws into. With post effects
  // on that is the composer's, which changes the tone mapping and colour
  // variant of every shader.
  if (composer) renderer.setRenderTarget(composer.renderTarget1);
  await renderer.compileAsync(scene, camera);
  renderer.setRenderTarget(null);
  const seen = new Set<THREE.Texture>();
  scene.traverse((o) => {
    const mats = (o as THREE.Mesh).material;
    if (!mats) return;
    for (const m of Array.isArray(mats) ? mats : [mats]) {
      for (const v of Object.values(m)) {
        if (v instanceof THREE.Texture && !seen.has(v) && !(v instanceof THREE.CubeTexture)) {
          seen.add(v);
          if (v.image) renderer.initTexture(v);
        }
      }
      const u = (m as THREE.ShaderMaterial).uniforms;
      if (u) for (const k in u) {
        const v = u[k].value;
        if (v instanceof THREE.Texture && !seen.has(v) && v.image) {
          seen.add(v);
          renderer.initTexture(v);
        }
      }
    }
  });
  for (const o of hidden) o.visible = false;
  intro.showAll(false);

  return {
    resize(w: number, h: number, rs: Region[]) {
      vw = Math.max(1, w);
      vh = Math.max(1, h);
      regions = rs;
      baseDpr = Math.min(window.devicePixelRatio || 1, low ? 1.5 : 2, Math.sqrt((low ? 1800000 : 3500000) / (vw * vh)));
      applySize();
      camera.aspect = vw / vh;
      camera.fov = baseFov = fovFor(vw, vh);
      camera.updateProjectionMatrix();
      const compact = vw < 760 || vw / vh < 0.9;
      if (xpIdx >= 0) shotList[xpIdx] = compact ? xpPhone : xpDesk;
      if (projIdx >= 0) {
        const vertical = w / h < 1.1;
        shotList[projIdx] = vertical ? projPhone : projDesk;
        if (vertical) cards.position.set(0.32, 0.408, 0.052);
        else cards.position.copy(cardsAt);
      }
      if (topIdx >= 0) shotList[topIdx] = compact ? topPhone : topDesk;
      if (aboutIdx >= 0) shotList[aboutIdx] = compact ? aboutPhone : aboutDesk;
      if (eduIdx >= 0) shotList[eduIdx] = compact ? eduPhone : eduDesk;
      curveCache.clear();
      if (!xpReady || compact !== compactMode) {
        compactMode = compact;
        xpReady = true;
        paintXp();
      }
    },
    setBoard: buildBoard,
    /** Remember where the camera is, as the start of a direct flight. */
    takeOff() {
      if (!lastPose) return;
      from.pos.copy(lastPose.pos);
      from.quat.copy(quatOf(lastPose));
      from.ox = lastPose.ox;
      from.oy = lastPose.oy;
      from.near = plain.value;
    },
    /** Which sub-step a scene is on (job on the monitors, project on the phone). */
    setStep(id: string, step: number) {
      // Experience follows the scroll continuously in draw(), not by step.
      if (id === "projects") cardStep = step;
      if (id === "education") eduStep = step;
      if (id === "finance" && step !== phoneStep) {
        phoneStep = step;
        paintPhoneNow();
      }
    },
    /**
     * Draw one throwaway frame at the real canvas size with everything shown,
     * behind the loader. That builds the shadow-map and post-processing shaders
     * and allocates the full-size buffers, which compileAsync doesn't cover, so
     * none of it lands as a dropped frame during the opening.
     */
    warm() {
      const restore: [THREE.Object3D, boolean, boolean][] = [];
      scene.traverse((o) => {
        restore.push([o, o.visible, o.frustumCulled]);
        if (!(o as THREE.Light).isLight) o.visible = true;
        o.frustumCulled = false;
      });
      if (!low) renderer.shadowMap.needsUpdate = true;
      if (composer && lens) {
        lens.enabled = true;
        lens.uniforms.depthMap.value = composer.readBuffer.depthTexture;
        composer.render(0);
      } else renderer.render(scene, camera);
      for (const [o, v, c] of restore) {
        o.visible = v;
        o.frustumCulled = c;
      }
    },
    hover,
    poke,
    draw,
    dispose() {
      composer?.passes.forEach((pass) => pass.dispose());
      composer?.dispose();
      env.dispose();
      renderer.dispose();
    },
  };
}

export type World = Awaited<ReturnType<typeof createWorld>>;
