// The 3D desk: a small, stylized game level built in code with Three.js.
// Bundled into /public/desk3d/world.js (with three r187) by desk3d/build.mjs.
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";
import { ShaderPass } from "three/examples/jsm/postprocessing/ShaderPass.js";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";
import { SMAAPass } from "three/examples/jsm/postprocessing/SMAAPass.js";
import { VignetteShader } from "three/examples/jsm/shaders/VignetteShader.js";
import { createIntro, INTRO_LEN } from "./intro";
import { ballTex, cupTex, floorTex, glowTex, neonTex, plaster, rnd, woodTop } from "./textures";
import { codeColumn, diplomaTex, makeCanvas, paintAboutCard, paintDocHeader, paintEditor, paintPhone, paintProjectCard, paintXpDoc, paintXpList, texFrom } from "./screens";
import { aboutView, cardView, codeView, createTextLayer, diplomaView, fitAbout, fitDiploma, fitTitle, phoneView, setPhonePage, titleView, xpDoc, xpList } from "./dom";
import type { Panel } from "./dom";
import type { About, Buttons, Degree, Job, PhoneItem, XpDoc } from "./screens";

// True only in the build that exports the scene for the Blender light bake.
declare const __BAKE__: boolean;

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
  /** Seconds into the opening coffee shot; missing or >= INTRO_LEN when it's over. */
  intro?: number;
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
  const geo = new THREE.ExtrudeGeometry(s, { depth: h - bev * 2, bevelEnabled: true, bevelSize: bev, bevelThickness: bev, bevelSegments: 2, curveSegments: 6 });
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
  float edge = exp(-pow(front * 30.0, 2.0)) * step(0.001, uMix) * step(uMix, 0.999);
  col += uAccent * edge * 1.4;
  // soft vignette and a faint scanline, like a lit screen
  float vig = smoothstep(1.05, 0.35, length((uv - 0.5) * vec2(1.0, 1.2)));
  col *= 0.82 + 0.18 * vig;
  // While real web text sits on the screen, the glass under it stays plain.
  col = mix(col, vec3(0.05, 0.075, 0.133), uBlank);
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
        sh.fragmentShader = sh.fragmentShader
          .replace("#include <lights_fragment_maps>", "reflectedLight.directDiffuse = vec3(0.0);\nirradiance = vec3(0.0);\n#include <lights_fragment_maps>\niblIrradiance = vec3(0.0);");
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
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: !low, powerPreference: "high-performance" });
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
  // Real HTML text, placed on the objects (see dom.ts).
  const text = createTextLayer(canvas.parentElement ?? document.body);

  if (document.fonts?.ready) await document.fonts.ready;
  opts.onProgress?.(0.2);

  // ---------- Lights ----------
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.25;
  scene.add(new THREE.HemisphereLight("#cfe0ff", "#3b2a20", 0.55));
  const key = new THREE.DirectionalLight("#ffd2a1", 2.6);
  key.position.set(-1.8, 3.2, 2.4);
  key.target.position.set(0, TOP, -0.1);
  key.castShadow = !low;
  key.shadow.mapSize.set(4096, 4096);
  key.shadow.camera.left = -1.4;
  key.shadow.camera.right = 1.4;
  key.shadow.camera.top = 1.4;
  key.shadow.camera.bottom = -1.2;
  key.shadow.camera.near = 1;
  key.shadow.camera.far = 7;
  key.shadow.bias = -0.0004;
  key.shadow.normalBias = 0.02;
  key.shadow.radius = 4;
  scene.add(key, key.target);
  const rim = new THREE.DirectionalLight("#6fa0ff", 1.1);
  rim.position.set(1.6, 2.0, -1.2);
  scene.add(rim);
  const under = new THREE.PointLight("#ffc89a", 1.2, 2.2, 1.6);
  under.position.set(0.25, 0.35, 0.9);
  scene.add(under);
  const led = new THREE.PointLight(BRAND.blue, 1.5, 2.0, 1.6);
  led.position.set(0.05, 1.1, -0.34);
  scene.add(led);
  const screenFill = new THREE.PointLight("#4f8dff", 0.9, 1.6, 1.8);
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
    new THREE.MeshBasicMaterial({ map: glow, color: BRAND.blue, transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false }),
  );
  ledGlow.position.set(0.02, 1.12, -0.455);
  scene.add(ledGlow);

  const neonMat = new THREE.MeshBasicMaterial({ map: neonTex("GS"), color: BRAND.blue, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
  const neon = new THREE.Mesh(new THREE.PlaneGeometry(0.56, 0.28), neonMat);
  neon.position.set(0.78, 1.58, -0.45);
  scene.add(neon);
  const neonHalo = new THREE.Mesh(
    new THREE.PlaneGeometry(1.0, 0.6),
    new THREE.MeshBasicMaterial({ map: glow, color: BRAND.blue, transparent: true, opacity: 0.22, blending: THREE.AdditiveBlending, depthWrite: false }),
  );
  neonHalo.position.set(0.78, 1.58, -0.452);
  scene.add(neonHalo);

  // ---------- Desk ----------
  const wood = woodTop();
  const woodSide = std("#5d3a1f", 0.8);
  const desk = new THREE.Group();
  const topMat = std("#ffffff", 0.62, 0, { map: wood });
  topMat.name = "bake_desk_top";
  const deskTop = box(1.72, 0.05, 0.72, [woodSide, woodSide, topMat, woodSide, woodSide, woodSide], V(0, TOP - 0.025, -0.02));
  deskTop.name = "bake_desk";
  desk.add(deskTop);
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
  const pInfoC = makeCanvas(1024, Math.round((1024 * ph) / pw));
  const cInfoC = makeCanvas(2048, Math.round((2048 * ch) / cw));
  const chromeC = makeCanvas(2048, cInfoC.c.height);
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
  // Experience is one long document on one monitor (scrolled by the page) and
  // the list of jobs on the other, with the job you're reading lit up.
  const maxTex = Math.min(8192, renderer.capabilities.maxTextureSize || 4096);
  const docs: Partial<Record<"wide" | "tall", { tex: THREE.Texture; doc: XpDoc; view: number; top: number }>> = {};
  function docFor(kind: "wide" | "tall") {
    const have = docs[kind];
    if (have) return have;
    const c = kind === "tall" ? pInfoC : cInfoC;
    const s = kind === "tall" ? c.c.width / 22 : c.c.height / 22;
    const headerH = s * 2.2;
    const doc = paintXpDoc(jobs, c.c.width, c.c.height - headerH, kind === "tall", accentHex, maxTex);
    const tex = texFrom(doc.c);
    tex.generateMipmaps = true;
    const made = { tex, doc, view: Math.min(1, (c.c.height - headerH) / doc.c.height), top: headerH / c.c.height };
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
  paintXp();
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
  const pCodeL = codeView(false, "xg.py");
  const pListL = xpList(jobs);
  const pDocL = xpDoc(jobs);
  const pBox = document.createElement("div");
  pBox.style.background = "#0d1322";
  pBox.append(pCodeL, pListL, pDocL);
  pBox.style.setProperty("--cs", "2.5cqw");
  pBox.style.setProperty("--ls", "4.5cqw");
  pBox.style.setProperty("--ds", "4.6cqw");
  const pPanel = text.panel(pScreen, pw, ph, pBox, V(0, 0, 0.0006));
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
  const shell = mesh(new THREE.CylinderGeometry(R + 0.012, R + 0.012, ch + 0.024, 48, 1, true, Math.PI - half - 0.012, half * 2 + 0.024), new THREE.MeshStandardMaterial({ color: "#1b2438", roughness: 0.5, side: THREE.DoubleSide }));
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
  const cx = R * Math.sin(half);
  const czc = cz + R - R * Math.cos(half);
  const curvedCorners = [V(-cx, cy + ch / 2, czc), V(cx, cy + ch / 2, czc), V(cx, cy - ch / 2, czc), V(-cx, cy - ch / 2, czc)];
  // The text sits on a flat sheet across the curve, a little behind its edges.
  const cCodeL = codeView(true, "model.py");
  const cListL = xpList(jobs);
  const cDocL = xpDoc(jobs);
  const cBox = document.createElement("div");
  cBox.style.background = "#0d1322";
  cBox.append(cCodeL, cListL, cDocL);
  cBox.style.setProperty("--cs", "1.3cqw");
  cBox.style.setProperty("--ls", "2.1cqw");
  cBox.style.setProperty("--ds", "2.3cqw");
  const cPw = cx * 2 * 0.985;
  const cPanel = text.panel(cBody, cPw, ch * 0.985, cBox, V(0, cy, cz + (czc - cz) * 0.55));
  const setXpLayers = () => {
    pListL.style.display = compactMode ? "none" : "";
    pDocL.style.display = compactMode ? "" : "none";
    cListL.style.display = compactMode ? "" : "none";
    cDocL.style.display = compactMode ? "none" : "";
  };
  setXpLayers();
  let monVis = 0;
  let domOff = 0;
  let domStep = -1;
  let docMax = 0;
  let docView = 0;
  let docTops: number[] = [];

  // ---------- Keyboard ----------
  const kb = new THREE.Group();
  kb.position.set(0.17, TOP, 0.13);
  kb.rotation.y = -0.03;
  kb.add(slab(0.32, 0.118, 0.022, 0.016, new THREE.MeshPhysicalMaterial({ color: "#f2c21b", roughness: 0.42, clearcoat: 0.3 })));
  kb.add(box(0.3, 0.004, 0.1, std("#24272c", 0.7), V(0, 0.02, 0)));
  const keyGeo = new RoundedBoxGeometry(0.0168, 0.01, 0.0162, 3, 0.004);
  const keyMat = std("#ffffff", 0.55);
  const rows = [14, 14, 14, 13, 12];
  const keyCount = rows.reduce((a, b) => a + b, 0);
  const keys = new THREE.InstancedMesh(keyGeo, keyMat, keyCount);
  keys.castShadow = !low;
  const keyBase: THREE.Vector3[] = [];
  const kc = new THREE.Color();
  let k = 0;
  rows.forEach((n, r) => {
    for (let i = 0; i < n; i++) {
      const x = (i - (n - 1) / 2) * 0.0198;
      const z = -0.038 + r * 0.019;
      keyBase.push(V(x, 0.0265, z));
      const accent = (r === 0 && i === 0) || (r === 2 && i === n - 1) || (r === 4 && (i === 0 || i === n - 1));
      kc.set(accent ? "#f2c21b" : rnd() < 0.12 ? "#8d939b" : "#3a3e45");
      keys.setColorAt(k, kc);
      k++;
    }
  });
  const space = box(0.1, 0.008, 0.014, std("#3a3e45", 0.55), V(0, 0.0265, -0.038 + 5 * 0.019));
  kb.add(keys, space);
  const keyPress = new Float32Array(keyCount);
  const m4 = new THREE.Matrix4();
  const updateKeys = () => {
    for (let i = 0; i < keyCount; i++) {
      const b = keyBase[i];
      m4.makeTranslation(b.x, b.y - keyPress[i] * 0.004, b.z);
      keys.setMatrixAt(i, m4);
    }
    keys.instanceMatrix.needsUpdate = true;
  };
  updateKeys();
  scene.add(kb);
  pick("keys", kb);

  // ---------- Small things ----------
  const mouse = mesh(new THREE.SphereGeometry(1, 24, 16), std("#4a4d53", 0.45, 0.25));
  mouse.scale.set(0.034, 0.021, 0.058);
  mouse.position.set(0.48, TOP + 0.012, 0.13);
  mouse.rotation.y = 0.15;
  scene.add(mouse);
  const pods = mesh(new THREE.CapsuleGeometry(0.02, 0.018, 6, 16), std("#1c1d20", 0.35, 0.1));
  pods.rotation.z = Math.PI / 2;
  pods.scale.set(1, 1.15, 0.72);
  pods.position.set(0.42, TOP + 0.016, -0.03);
  scene.add(pods);

  const notebook = new THREE.Group();
  notebook.position.set(-0.55, TOP, 0.18);
  notebook.rotation.y = 0.32;
  notebook.add(box(0.2, 0.016, 0.27, std("#efece6", 0.9), V(0, 0.008, 0)));
  notebook.add(box(0.006, 0.0172, 0.272, std("#55585e", 0.8), V(0.075, 0.008, 0)));
  scene.add(notebook);

  const caseM = mesh(new THREE.CapsuleGeometry(0.024, 0.11, 6, 16), std("#18191b", 0.5));
  caseM.rotation.set(0, 0.08, Math.PI / 2);
  caseM.scale.set(1, 1, 0.75);
  caseM.position.set(-0.55, TOP + 0.034, 0.16);
  scene.add(caseM);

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
  puck.add(mesh(new THREE.CylinderGeometry(0.046, 0.046, 0.016, 32), std("#b8352c", 0.5)));
  puck.children[0].position.y = 0.008;
  const dome = mesh(new THREE.SphereGeometry(0.046, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2), std("#b07c4f", 0.55));
  dome.scale.y = 0.7;
  dome.position.y = 0.016;
  puck.add(dome);
  scene.add(puck);

  // Laptop on a vertical stand.
  const lap = new THREE.Group();
  lap.position.set(0.8, TOP, -0.2);
  lap.add(box(0.07, 0.012, 0.18, black, V(0, 0.006, 0)));
  lap.add(box(0.017, 0.215, 0.3, std("#2a2c31", 0.35, 0.6), V(0, 0.012 + 0.1075, 0)));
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
  const goatTex = await new THREE.TextureLoader().loadAsync(opts.goatSrc).catch(() => null);
  opts.onProgress?.(0.6);
  if (goatTex) goatTex.colorSpace = THREE.SRGBColorSpace;
  const photo = new THREE.Mesh(new THREE.PlaneGeometry(0.092, 0.13), new THREE.MeshStandardMaterial({ map: goatTex, roughness: 0.35, color: goatTex ? "#ffffff" : "#556" }));
  photo.position.set(0, 0.097, 0.0075);
  tilt.add(photo);
  frame.add(tilt);
  scene.add(frame);
  pick("about", frame);

  // ---------- About me: a card that rises out of the photo frame ----------
  const aboutC = makeCanvas(1400, 1120);
  paintAboutCard(aboutC.g, aboutC.c.width, aboutC.c.height, content.about, BRAND.blue);
  const aboutTex = texFrom(aboutC.c);
  aboutTex.needsUpdate = true;
  const aboutW = 0.3;
  const aboutH = (aboutW * aboutC.c.height) / aboutC.c.width;
  const aboutAt = V(0.63, TOP + 0.325, -0.15);
  const aboutCard = new THREE.Group();
  aboutCard.position.copy(aboutAt);
  aboutCard.rotation.set(-0.06, -0.2, 0, "YXZ");
  const aboutMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(aboutW, aboutH),
    new THREE.MeshBasicMaterial({ map: aboutTex, transparent: true, toneMapped: false, depthWrite: false, opacity: 0 }),
  );
  const aboutHalo = new THREE.Mesh(
    new THREE.PlaneGeometry(aboutW * 1.6, aboutH * 1.55),
    new THREE.MeshBasicMaterial({ map: glowTex(), color: BRAND.blue, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }),
  );
  aboutHalo.position.z = -0.004;
  const aboutInner = new THREE.Group();
  aboutInner.add(aboutHalo, aboutMesh);
  aboutCard.add(aboutInner);
  const aboutBox = aboutView(content.about);
  const aboutPanel = text.panel(aboutMesh, aboutW, aboutH, aboutBox, V(0, 0, 0.0005));
  aboutCard.visible = false;
  aboutMesh.renderOrder = 12;
  aboutHalo.renderOrder = 11;
  scene.add(aboutCard);
  const aboutBeamMat = new THREE.MeshBasicMaterial({ color: BRAND.blue, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false });
  const aboutBeamH = aboutAt.y - aboutH / 2 - (TOP + 0.17);
  const aboutBeam = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.035, aboutBeamH, 32, 1, true), aboutBeamMat);
  aboutBeam.position.set(0.64, TOP + 0.17 + aboutBeamH / 2, -0.175);
  aboutBeam.visible = false;
  scene.add(aboutBeam);
  const aboutLight = new THREE.PointLight(BRAND.blue, 0, 0.8, 1.6);
  aboutLight.position.copy(aboutAt).add(V(0, -0.1, 0.12));
  scene.add(aboutLight);
  let aboutVis = 0;

  // ---------- Cup ----------
  const cup = new THREE.Group();
  cup.position.set(0.79, TOP, 0.1);
  const cupOuter = mesh(new THREE.CylinderGeometry(0.04, 0.032, 0.07, 40, 1, true), std("#ffffff", 0.25, 0, { map: cupTex() }));
  cupOuter.position.y = 0.035;
  const cupInner = mesh(new THREE.CylinderGeometry(0.037, 0.03, 0.066, 40, 1, true), std("#e9e6df", 0.3, 0, { side: THREE.BackSide }));
  cupInner.position.y = 0.037;
  const cupBottom = mesh(new THREE.CircleGeometry(0.031, 32), std("#e9e6df", 0.3));
  cupBottom.rotation.x = -Math.PI / 2;
  cupBottom.position.y = 0.006;
  const rimM = mesh(new THREE.TorusGeometry(0.0385, 0.0018, 8, 48), std("#1f3f9a", 0.3));
  rimM.rotation.x = Math.PI / 2;
  rimM.position.y = 0.07;
  cup.add(cupOuter, cupInner, cupBottom, rimM);
  scene.add(cup);
  pick("cup", cup);
  const intro = createIntro(scene, cup, low);

  // ---------- Plant ----------
  const plant = new THREE.Group();
  plant.position.set(-0.76, TOP, -0.06);
  const prof = [V(0, 0, 0), V(0.085, 0, 0), V(0.095, 0.02, 0), V(0.112, 0.19, 0), V(0.118, 0.2, 0), V(0.11, 0.2, 0), V(0.105, 0.185, 0), V(0, 0.185, 0)].map((p) => new THREE.Vector2(p.x, p.y));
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
  soil.position.y = 0.18;
  plant.add(soil);
  const stemMat = std("#3f5a2a", 0.6);
  const leafMat = std("#2b5626", 0.32, 0.05);
  const leafGeo = new THREE.SphereGeometry(1, 12, 8);
  const stems: { g: THREE.Group; phase: number }[] = [];
  const nStems = low ? 7 : 11;
  const q = new THREE.Quaternion();
  const sc = new THREE.Vector3();
  for (let s = 0; s < nStems; s++) {
    const a = (s / nStems) * Math.PI * 2 + rnd() * 0.4;
    const lean = 0.12 + rnd() * 0.32;
    const len = 0.32 + rnd() * 0.32;
    const g = new THREE.Group();
    g.position.y = 0.18;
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
        const e = new THREE.Euler(0.15 * side, a + (side * Math.PI) / 2, side * (0.5 + rnd() * 0.3));
        q.setFromEuler(e);
        const L = 0.024 + 0.012 * Math.sin((p / pairs) * Math.PI);
        sc.set(L, 0.004, L * 0.48);
        const off = V(L * 0.9, 0, 0).applyQuaternion(q);
        m4.compose(V(off.x, y + off.y, off.z), q, sc);
        leaves.setMatrixAt(li++, m4);
      }
    }
    q.identity();
    m4.compose(V(0, len + 0.012, 0), q, V(0.012, 0.024, 0.006));
    leaves.setMatrixAt(li, m4);
    g.add(leaves);
    plant.add(g);
    stems.push({ g, phase: rnd() * Math.PI * 2 });
  }
  scene.add(plant);
  pick("plant", plant);

  // ---------- Ball under the desk ----------
  const ball = mesh(new THREE.SphereGeometry(0.11, 64, 48), new THREE.MeshPhysicalMaterial({ color: "#ffffff", map: ballTex(), bumpScale: 1.2, roughness: 0.38, clearcoat: 0.8, clearcoatRoughness: 0.2 }));
  const ballHome = V(0.32, 0.11, 0.04);
  ball.position.copy(ballHome);
  {
    // The 2026 World Cup ball's look (made by desk3d/ball-trionda.py).
    const bm = ball.material as THREE.MeshPhysicalMaterial;
    const tl = new THREE.TextureLoader();
    const [map, bump] = await Promise.all([
      tl.loadAsync("/desk/ball-trionda.webp").catch(() => null),
      tl.loadAsync("/desk/ball-trionda-bump.webp").catch(() => null),
    ]);
    if (map) {
      map.colorSpace = THREE.SRGBColorSpace;
      map.anisotropy = 8;
      bm.map = map;
    }
    if (bump) bm.bumpMap = bump;
    bm.needsUpdate = true;
  }
  scene.add(ball);
  pick("projects", ball);
  const ballShadow = new THREE.Mesh(new THREE.CircleGeometry(0.13, 32), new THREE.MeshBasicMaterial({ map: glow, color: "#000000", transparent: true, opacity: 0.5, depthWrite: false }));
  ballShadow.rotation.x = -Math.PI / 2;
  ballShadow.position.set(ballHome.x, 0.002, ballHome.z);
  scene.add(ballShadow);
  let ballShadowBase = 0.5;

  const loadImg = (src: string) =>
    new Promise<HTMLImageElement | null>((res) => {
      const im = new Image();
      im.onload = () => res(im);
      im.onerror = () => res(null);
      im.src = src;
    });
  const [phoneImgs, ballImgs] = await Promise.all([Promise.all(content.phone.map((it) => loadImg(it.image))), Promise.all(content.ball.map((it) => loadImg(it.image)))]);
  // ---------- Project cards that rise out of the ball ----------
  // Like collectible cards in a game: the one you're on comes to the front,
  // the others wait on either side. Buttons drawn on them open the links.
  const cardW = 0.17;
  const cardH = cardW * 1.375;
  const cardsAt = V(ballHome.x, 0.41, ballHome.z + 0.04);
  const cardsYaw = Math.atan2(-0.08, 1);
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
      new THREE.MeshBasicMaterial({ map: glowTex(), color: BRAND.orange, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }),
    );
    halo.position.z = -0.004;
    const g = new THREE.Group();
    g.add(halo, m);
    cards.add(g);
    const panel = text.panel(m, cardW, cardH, cardView(it, i, content.ball.length, "Football"), V(0, 0, 0.0005));
    return { g, m, halo, btn, panel, size: [cc.c.width, cc.c.height] as const, item: it };
  });
  cards.visible = false;
  scene.add(cards);
  const beamMat = new THREE.MeshBasicMaterial({ color: BRAND.orange, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false });
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.03, cardsAt.y - ballHome.y - 0.1, 32, 1, true), beamMat);
  beam.position.set(ballHome.x, (cardsAt.y + ballHome.y) / 2 - 0.08, ballHome.z);
  scene.add(beam);
  const cardLight = new THREE.PointLight(BRAND.orange, 0, 0.9, 1.6);
  cardLight.position.copy(cardsAt).add(V(0, -0.05, 0.12));
  scene.add(cardLight);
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
  const phoneScreen = new THREE.Mesh(new THREE.PlaneGeometry(phW - 0.006, phL - 0.008), new THREE.MeshBasicMaterial({ map: phoneTex, toneMapped: false }));
  phoneScreen.rotation.x = -Math.PI / 2;
  phoneScreen.position.y = 0.0085;
  phone.add(phoneScreen);
  const phoneBox = phoneView(content.phone);
  const phonePanel = text.panel(phoneScreen, phW - 0.006, phL - 0.008, phoneBox, V(0, 0, 0.0004));
  setPhonePage(phoneBox, 0);
  let phoneVis = 0;
  scene.add(phone);
  pick("finance", phone);
  let phoneStep = 0;
  let phoneButtons: Buttons = {};
  const paintPhoneNow = () => {
    if (!content.phone.length) return;
    phoneButtons = paintPhone(phoneC.g, phoneC.c.width, phoneC.c.height, content.phone, phoneImgs, phoneStep, BRAND.yellow);
    setPhonePage(phoneBox, phoneStep);
    phoneTex.needsUpdate = true;
  };
  paintPhoneNow();

  // ---------- Diplomas on the wall ----------
  const diplomas = new THREE.Group();
  const diplomaSpots: THREE.Vector3[] = [];
  const dipPanels: Panel[] = [];
  let eduVis = 0;
  const frameWood = std("#2b1d14", 0.55);
  const schoolLogos = await Promise.all(content.education.map((d) => (d.logo ? loadImg(`/desk/logo-${d.logo}.webp`) : Promise.resolve(null))));
  content.education.forEach((d, i) => {
    const g = new THREE.Group();
    const n = content.education.length;
    g.position.set(-0.12 + (i - (n - 1) / 2) * 0.54, 1.84, -0.448);
    g.rotation.z = (i % 2 ? 1 : -1) * 0.008;
    g.add(box(0.47, 0.355, 0.022, frameWood, V(0, 0, 0.011)));
    const matD = new THREE.Mesh(new THREE.PlaneGeometry(0.44, 0.325), std("#f7f3ea", 0.9));
    matD.position.z = 0.0225;
    g.add(matD);
    // The diploma itself is lit like a screen so its text stays sharp and readable.
    const paper = new THREE.Mesh(new THREE.PlaneGeometry(0.4, 0.3), new THREE.MeshBasicMaterial({ map: diplomaTex(d, schoolLogos[i]), color: "#f2ece0" }));
    paper.position.z = 0.023;
    g.add(paper);
    dipPanels.push(text.panel(paper, 0.4, 0.3, diplomaView(d), V(0, 0, 0.0004)));
    diplomaSpots.push(g.position.clone().add(V(0, 0, 0.03)));
    const glass = new THREE.Mesh(new THREE.PlaneGeometry(0.44, 0.325), new THREE.MeshStandardMaterial({ color: "#ffffff", roughness: 0.05, metalness: 0, transparent: true, opacity: 0.05 }));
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

  // ---------- Section titles that the camera flies past ----------
  // Real text in an anchor that flies with the camera, then docks top left.
  const titles = new Map<string, { mesh: THREE.Object3D; aspect: number; frac: number; panel: Panel }>();
  sceneIds.forEach((id, i) => {
    const label = content.titles[id];
    if (!label || i === 0) return;
    const accent = id === "projects" ? BRAND.orange : id === "finance" ? BRAND.yellow : id === "education" ? BRAND.lime : BRAND.blue;
    const aspect = 4;
    const m = new THREE.Group();
    m.visible = false;
    scene.add(m);
    const panel = text.panel(m, 1, 1 / aspect, titleView(label, String(i + 1).padStart(2, "0"), accent));
    titles.set(id, { mesh: m, aspect, frac: 0.6, panel });
  });

  // ---------- Dust in the light ----------
  let dust: THREE.Points | null = null;
  const dustBase: number[] = [];
  if (!low) {
    const n = 260;
    const arr = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      dustBase.push(-1.1 + rnd() * 2.2, 0.8 + rnd() * 1.1, -0.4 + rnd() * 1.4, rnd() * 10);
      arr.set([dustBase[i * 4], dustBase[i * 4 + 1], dustBase[i * 4 + 2]], i * 3);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(arr, 3));
    dust = new THREE.Points(geo, new THREE.PointsMaterial({ map: glow, size: 0.012, color: "#ffe6c4", transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false }));
    scene.add(dust);
  }
  // ---------- Baked light ----------
  // Soft shadows and bounced light on the room and the desk top were baked
  // offline in Blender with Cycles (see desk3d/bake). Those surfaces show
  // their own colors times the baked light: steady, soft, and free to draw,
  // so phones get the same lighting. Real-time shadows stay on the objects.
  if (__BAKE__) {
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
  let bloom: UnrealBloomPass | null = null;
  let smaa: SMAAPass | null = null;
  if (!low) {
    composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 }));
    composer.addPass(new RenderPass(scene, camera));
    bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.2, 0.35, 1.5);
    composer.addPass(bloom);
    const vig = new ShaderPass(VignetteShader);
    vig.uniforms.offset.value = 1.0;
    vig.uniforms.darkness.value = 1.1;
    composer.addPass(vig);
    composer.addPass(new OutputPass());
    smaa = new SMAAPass();
    composer.addPass(smaa);
  }

  // ---------- Camera shots ----------
  pm.updateMatrixWorld(true);
  phone.updateMatrixWorld(true);
  cm.updateMatrixWorld(true);
  frame.updateMatrixWorld(true);
  const portraitWorld = () => portraitCorners.map((c) => pmBody.localToWorld(c.clone()));
  const curvedWorld = () => curvedCorners.map((c) => cm.localToWorld(c.clone()));
  const center = (pts: THREE.Vector3[]) => pts.reduce((a, b) => a.add(b), V(0, 0, 0)).multiplyScalar(1 / pts.length);
  const pCenter = center(portraitWorld());
  const pNormal = V(0, 0, 1).applyQuaternion(pmBody.getWorldQuaternion(new THREE.Quaternion()));
  const phonePos = phone.localToWorld(V(0, 0.01, 0));
  const bothCenter = center([...portraitWorld(), ...curvedWorld()]);
  const frameNormal = V(0, 0, 1).applyQuaternion(frame.getWorldQuaternion(new THREE.Quaternion()));

  const shots: Record<string, Shot> = {
    top: { focus: V(0.0, 0.94, -0.12), dir: V(0, 0.3, 1).normalize(), halfW: 0.95, halfH: 0.5, accent: BRAND.blue },
    about: { focus: V(0.63, TOP + 0.262, -0.16), dir: frameNormal.clone().add(V(-0.04, 0.12, 0.12)).normalize(), halfW: 0.2, halfH: 0.205, via: [V(0.55, 1.2, 0.95)], accent: BRAND.blue },
    experience: { focus: bothCenter.clone().add(V(0, 0.05, 0)), dir: V(0.02, 0.06, 1).normalize(), halfW: 0.57, halfH: 0.32, via: [V(0.3, 1.2, 0.9)], accent: BRAND.blue },
    projects: { focus: cardsAt.clone().add(V(0, -0.06, 0)), dir: V(-0.08, 0.2, 1).normalize(), halfW: 0.25, halfH: 0.175, via: [V(0.05, 0.95, 0.75), V(0.25, 0.42, 0.95)], accent: BRAND.orange },
    finance: { focus: phonePos, dir: V(-0.05, 0.8, 0.6).normalize(), halfW: 0.047, halfH: 0.08, via: [V(-0.05, 0.75, 0.9)], accent: BRAND.yellow },
    education: { focus: (diplomaSpots[0] ?? diplomaCenter).clone(), dir: V(0, 0, 1), halfW: 0.215, halfH: 0.165, via: [V(-0.2, 1.3, 0.7)], accent: BRAND.lime },
    contact: { focus: V(0.05, 0.95, -0.1), dir: V(0.32, 0.42, 1).normalize(), halfW: 1.05, halfH: 0.75, via: [V(0.45, 1.5, 1.5)], orbit: 0.12, accent: BRAND.blue },
  };
  const xpDesk = shots.experience;
  const xpPhone: Shot = { focus: pCenter, dir: pNormal.clone().add(V(0, 0.04, 0)).normalize(), halfW: pw * 0.53, halfH: ph * 0.52, via: [V(0.0, 1.15, 0.8)], accent: BRAND.blue };
  const shotList = sceneIds.map((id) => shots[id] ?? shots.top);
  const xpIdx = sceneIds.indexOf("experience");
  const projIdx = sceneIds.indexOf("projects");
  const projDesk = shots.projects;
  const projPhone: Shot = { ...projDesk, focus: cardsAt.clone().add(V(0, -0.03, 0)), halfW: cardW * 0.58, halfH: cardH * 0.64 };
  const topDesk = shots.top;
  const topPhone: Shot = { ...topDesk, focus: V(0.0, 1.0, -0.12), halfW: 0.6, halfH: 0.62 };
  const topIdx = sceneIds.indexOf("top");
  const aboutIdx = sceneIds.indexOf("about");
  const aboutDesk = shots.about;
  const aboutPhone: Shot = { ...aboutDesk, focus: V(0.63, TOP + 0.25, -0.16), halfW: aboutW * 0.53, halfH: 0.24 };
  const eduIdx = sceneIds.indexOf("education");
  const eduDesk = shots.education;
  let eduStep = 0;
  const eduFocus = shots.education.focus;
  // On a phone the diploma fills most of the width; same focus point, so it follows the steps.
  const eduPhone: Shot = { ...eduDesk, halfW: 0.2, halfH: 0.16 };
  const finIdx = sceneIds.indexOf("finance");
  const contactIdx = sceneIds.indexOf("contact");
  const monStops = [topIdx, xpIdx, contactIdx].filter((i) => i >= 0);
  const finStops = [finIdx].filter((i) => i >= 0);
  const eduStops = [eduIdx].filter((i) => i >= 0);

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

  type Pose = { pos: THREE.Vector3; target: THREE.Vector3; ox: number; oy: number };
  function poseFor(idx: number, time = 0): Pose {
    const s = shotList[idx];
    const r = regions[idx];
    const tanY = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    const ty = (tanY * r.h) / vh;
    const tx = (tanY * r.w) / vh;
    const d = Math.max(s.halfW / tx, s.halfH / ty) * 1.06 + Math.max(s.halfW, s.halfH) * 0.4;
    const dir = s.dir.clone();
    if (s.orbit) dir.applyAxisAngle(V(0, 1, 0), Math.sin(time * 0.15) * s.orbit);
    return {
      pos: s.focus.clone().addScaledVector(dir, d),
      target: s.focus.clone(),
      ox: vw / 2 - (r.x + r.w / 2),
      oy: vh / 2 - (r.y + r.h / 2),
    };
  }

  const curveCache = new Map<string, THREE.CatmullRomCurve3>();
  function travel(ia: number, ib: number, t: number, time: number): Pose {
    const a = poseFor(ia, time);
    if (ia === ib || t <= 0) return a;
    const b = poseFor(ib, time);
    if (t >= 1) return b;
    const via = shotList[ib].via ?? [];
    const pts = [a.pos, ...via, b.pos];
    const key = `${ia}-${ib}`;
    let curve = curveCache.get(key);
    if (!curve) {
      curve = new THREE.CatmullRomCurve3(pts, false, "centripetal");
      curveCache.set(key, curve);
    } else {
      curve.points = pts;
      curve.updateArcLengths();
    }
    const tt = t;
    return {
      pos: curve.getPointAt(tt),
      target: a.target.clone().lerp(b.target, tt),
      ox: THREE.MathUtils.lerp(a.ox, b.ox, tt),
      oy: THREE.MathUtils.lerp(a.oy, b.oy, tt),
    };
  }

  function applyPose(p: Pose) {
    camera.position.copy(p.pos);
    camera.lookAt(p.target);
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
    const hits = ray.intersectObjects(pickables.map((p) => p.root), true);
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
  const inRect = (r: [number, number, number, number] | undefined, px: number, py: number) => !!r && px >= r[0] && px <= r[0] + r[2] && py >= r[1] && py <= r[1] + r[3];
  function linkAt(x: number, y: number): LinkHit | null {
    ndc.set((x / vw) * 2 - 1, -(y / vh) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    if (cards.visible && cardsVis > 0.6) {
      const hit = ray.intersectObjects(cardItems.map((c) => c.m), false)[0];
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
    if (ph?.uv && content.phone.length) {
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
    if (p.id === "neon") party = 4;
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
  let editorClock = -1;
  const smooth01 = (a: number, b: number, v: number) => {
    const x = Math.min(1, Math.max(0, (v - a) / (b - a)));
    return x * x * (3 - 2 * x);
  };

  function draw(f: Frame) {
    const dt = Math.min(0.05, Math.max(0, f.time - lastTime));
    lastTime = f.time;
    const time = f.reduced ? 0 : f.time;
    const p = travel(f.ia, f.ib, f.t, time);
    if (!f.reduced) {
      const dist = p.pos.distanceTo(p.target);
      const k2 = Math.min(1, dist / 1.6);
      p.pos.x += (Math.sin(time * 0.37) * 0.006 + f.px * 0.03) * k2;
      p.pos.y += (Math.sin(time * 0.51) * 0.004 - f.py * 0.018) * k2;
    }
    // Mid-move: lift a little and widen the lens, like a crane shot.
    const arc = f.ia !== f.ib && !f.reduced ? Math.sin(Math.PI * f.t) : 0;
    p.pos.y += arc * Math.min(0.12, p.pos.distanceTo(p.target) * 0.08);
    // Opening shot: coffee first, then the desk.
    const introT = f.intro ?? INTRO_LEN;
    const ir = intro.update(introT, dt, f.time, f.reduced, p.pos, p.target);
    if (introT < INTRO_LEN) {
      p.pos.copy(ir.pos);
      p.target.copy(ir.target);
      p.ox *= ir.blend;
      p.oy *= ir.blend;
    }
    const fovNow = baseFov + arc * 5 + ir.fov;
    if (Math.abs(camera.fov - fovNow) > 0.01) {
      camera.fov = fovNow;
      camera.updateProjectionMatrix();
    }
    applyPose(p);

    // Arrival: the thing you came to see reacts once.
    const here = f.t === 0 ? sceneIds[f.ia] : "";
    if (here !== arrivedAt) {
      arrivedAt = here;
      if (here && !f.reduced) arriveClock = 0;
    }
    arriveClock += dt;

    // Accent light follows the stop you're at.
    accentA.set(shotList[f.ia].accent);
    accentB.set(shotList[f.ib].accent);
    accentNow.copy(accentA).lerp(accentB, f.t);
    if (party > 0) {
      party -= dt;
      accentNow.setHSL((f.time * 0.6) % 1, 0.9, 0.55);
    }
    led.color.copy(accentNow);
    (ledGlow.material as THREE.MeshBasicMaterial).color.copy(accentNow);
    neonMat.color.copy(accentNow);
    (neonHalo.material as THREE.MeshBasicMaterial).color.copy(accentNow);
    neonMat.opacity = 1;
    // Screens: code scrolls; experience wipes in while you're at that stop.
    let mixT = 0;
    if (f.ia === xpIdx) mixT = f.t === 0 ? 1 : 1 - smooth01(0, 0.35, f.t);
    if (f.ib === xpIdx && f.ia !== xpIdx) mixT = smooth01(0.55, 0.95, f.t);
    const k3 = f.reduced ? 1 : 1 - Math.exp(-dt * 5);
    mixNow += (mixT - mixNow) * k3;
    for (const m of [pMat, cMat]) {
      m.uniforms.uMix.value = mixNow;
      m.uniforms.uTime.value = time;
      m.uniforms.uAccent.value.copy(accentNow);
    }
    // The experience document scrolls with the page while you're at that stop.
    if (jobs.length) {
      const d = docFor(compactMode ? "tall" : "wide");
      let prog = 0;
      if (f.ia === xpIdx) prog = f.t === 0 ? f.hold : 1;
      const offT = smooth01(0.06, 0.94, prog) * Math.max(0, 1 - d.view);
      xpOff += (offT - xpOff) * (f.reduced ? 1 : 1 - Math.exp(-dt * 9));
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
    if (time - editorClock > 0.25 && mixNow < 0.99) {
      editorClock = time;
      paintEditor(chromeC.g, chromeC.c.width, chromeC.c.height, BRAND.blue, time);
      chromeTex.needsUpdate = true;
    }

    // Real text on the monitors: code by default, experience at its stop.
    const ease = f.reduced ? 1 : 1 - Math.exp(-dt * 6);
    monVis += (stopVis(f, monStops) - monVis) * ease;
    text.show(pPanel, monVis);
    text.show(cPanel, monVis);
    pMat.uniforms.uBlank.value = cMat.uniforms.uBlank.value = Math.min(1, monVis * 1.6);
    if (monVis > 0) {
      const codeOp = String(Math.round((1 - mixNow) * 100) / 100);
      const xpOp = String(Math.round(mixNow * 100) / 100);
      pCodeL.style.opacity = cCodeL.style.opacity = codeOp;
      pListL.style.opacity = pDocL.style.opacity = cListL.style.opacity = cDocL.style.opacity = xpOp;
      // The experience document scrolls with the page; the list lights the job in view.
      let prog = 0;
      if (f.ia === xpIdx) prog = f.t === 0 ? f.hold : 1;
      const target = smooth01(0.06, 0.94, prog) * docMax;
      domOff += (target - domOff) * (f.reduced ? 1 : 1 - Math.exp(-dt * 9));
      const sc = (compactMode ? pDocL : cDocL).querySelector<HTMLElement>(".dk-scroll");
      if (sc) sc.style.transform = `translate3d(0,${(-domOff).toFixed(1)}px,0)`;
      let kk = 0;
      docTops.forEach((tp, i) => {
        if (tp <= domOff + docView * 0.3) kk = i;
      });
      if (kk !== domStep) {
        domStep = kk;
        (compactMode ? cListL : pListL).querySelectorAll("li").forEach((li, i) => li.classList.toggle("on", i === kk));
      }
    }
    phoneVis += (stopVis(f, finStops) - phoneVis) * ease;
    text.show(phonePanel, phoneVis);
    eduVis += (stopVis(f, eduStops) - eduVis) * ease;
    for (const dp of dipPanels) text.show(dp, eduVis);

    // Section titles: each one flies in on the way to its stop, then settles
    // at the top left of the view and stays there while you're in that section.
    camera.updateMatrixWorld();
    const halfH = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    const halfW = halfH * camera.aspect;
    const narrow = camera.aspect < 1;
    for (const [id, tt] of titles) {
      const idx = sceneIds.indexOf(id);
      const arriving = f.ia !== f.ib && f.ib === idx && f.t > 0;
      const here = f.ia === idx;
      const on = arriving || here;
      tt.mesh.visible = on;
      if (!on) continue;
      // Docked spot, in camera space close to the lens (DZ) so the title
      // always sorts in front of the monitors and cards.
      const DZ = 0.12;
      const w = 2 * halfW * (narrow ? 0.64 : 0.27);
      const h = w / tt.aspect;
      // Centered just under the menu, so it never covers the text below.
      const topPad = ((narrow ? 64 : 70) / vh) * 2 * halfH;
      const dockPos = V(0, (halfH - topPad - h / 2) * DZ, -DZ).applyMatrix4(camera.matrixWorld);
      if (here) {
        tt.mesh.position.copy(dockPos);
        tt.mesh.quaternion.copy(camera.quaternion);
        tt.mesh.scale.setScalar(w * DZ);
        const o = f.t > 0 && f.ib !== idx ? 1 - smooth01(0, 0.25, f.t) : 1;
        text.show(tt.panel, o, false);
        setPlate(tt.panel, 1);
        continue;
      }
      if (f.reduced) {
        tt.mesh.visible = false;
        continue;
      }
      // The title sits on the line of sight and the camera flies through it,
      // then it slides up into its corner.
      const end = poseFor(f.ib, time);
      const dEnd = Math.max(0.25, end.pos.distanceTo(end.target));
      const e = smooth01(0.0, 1.0, f.t);
      const D = dEnd * (1.25 - 1.15 * e);
      const fwd = p.target.clone().sub(camera.position).normalize();
      const up = V(0, 1, 0).applyQuaternion(camera.quaternion);
      const flyPos = camera.position.clone().addScaledVector(fwd, D).addScaledVector(up, D * 0.1);
      const span = 2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * Math.min(camera.aspect, 1.4);
      const pop = smooth01(0.02, 0.24, f.t);
      const back = 1 + 0.12 * Math.sin(pop * Math.PI); // a small overshoot as it pops in
      const flyScale = span * dEnd * 0.52 * (0.6 + 0.4 * pop) * back;
      // Compare sizes at the same distance: the dock is at depth 1.
      const dock = smooth01(0.55, 0.92, f.t);
      // Never wider than the screen, even for long names.
      const flyAt1 = Math.min(flyScale / Math.max(0.05, flyPos.distanceTo(camera.position)), (0.86 * 2 * halfW) / Math.max(0.2, tt.frac));
      const flyDir = flyPos.clone().sub(camera.position).normalize();
      const dockDir = dockPos.clone().sub(camera.position).normalize();
      const dir = flyDir.lerp(dockDir, dock).normalize();
      const sNow = THREE.MathUtils.lerp(flyAt1, w, dock) * DZ;
      tt.mesh.position.copy(camera.position).addScaledVector(dir, DZ);
      tt.mesh.quaternion.copy(camera.quaternion);
      tt.mesh.scale.setScalar(sNow);
      text.show(tt.panel, smooth01(0.04, 0.22, f.t), false);
      setPlate(tt.panel, dock);
    }

    // The about card rises out of the photo frame while you're at that stop.
    let avT = 0;
    if (f.ia === aboutIdx) avT = f.t === 0 ? 1 : 1 - smooth01(0, 0.3, f.t);
    if (f.ib === aboutIdx && f.ia !== aboutIdx) avT = smooth01(0.6, 0.95, f.t);
    aboutVis += (avT - aboutVis) * (f.reduced ? 1 : 1 - Math.exp(-dt * 6));
    aboutCard.visible = aboutBeam.visible = aboutVis > 0.01;
    if (aboutCard.visible) {
      const e = 1 - Math.pow(1 - Math.min(1, aboutVis * 1.2), 3);
      const over = 1 + Math.sin(e * Math.PI) * 0.06;
      aboutInner.position.set(0, -(1 - e) * 0.2 + Math.sin(time * 1.2) * 0.004, 0);
      aboutInner.scale.setScalar(Math.max(0.001, e * over));
      (aboutMesh.material as THREE.MeshBasicMaterial).opacity = 0;
      text.show(aboutPanel, e);
      (aboutHalo.material as THREE.MeshBasicMaterial).opacity = e * 0.32;
    }
    aboutBeamMat.opacity = aboutVis * 0.06;
    aboutLight.intensity = aboutVis * 0.25;

    // Project cards rise out of the ball while you're at that stop.
    let cvT = 0;
    if (f.ia === projIdx) cvT = f.t === 0 ? 1 : 1 - smooth01(0, 0.3, f.t);
    if (f.ib === projIdx && f.ia !== projIdx) cvT = smooth01(0.6, 0.95, f.t);
    cardsVis += (cvT - cardsVis) * (f.reduced ? 1 : 1 - Math.exp(-dt * 6));
    cardPos += (cardStep - cardPos) * (f.reduced ? 1 : 1 - Math.exp(-dt * 7));
    cards.visible = cardsVis > 0.01;
    beamMat.opacity = cardsVis * 0.05;
    beam.visible = cards.visible;
    cardLight.intensity = cardsVis * 0.3;
    if (cards.visible) {
      cardItems.forEach((c, i) => {
        const k = i - cardPos;
        const ak = Math.min(1, Math.abs(k));
        const e0 = Math.min(1, Math.max(0, cardsVis * 1.5 - i * 0.18));
        const e = 1 - Math.pow(1 - e0, 3);
        const over = 1 + Math.sin(e * Math.PI) * 0.06;
        c.g.position.set(k * cardW * 1.12, -(1 - e) * 0.18 + Math.sin(time * 1.3 + i * 1.7) * 0.005, -ak * 0.08 - Math.abs(k) * 0.01);
        c.g.rotation.set(0, -Math.max(-1, Math.min(1, k)) * 0.26, 0);
        c.g.scale.setScalar(Math.max(0.001, e * over * (1 - ak * 0.2)));
        const mm = c.m.material as THREE.MeshBasicMaterial;
        mm.opacity = 0; // the card itself is real text now (its HTML panel)
        text.show(c.panel, e * (1 - ak * 0.4), ak < 0.3);
        mm.color.setScalar(1 - ak * 0.35);
        (c.halo.material as THREE.MeshBasicMaterial).opacity = e * (1 - ak) * 0.35;
        c.g.renderOrder = c.m.renderOrder = c.halo.renderOrder = 10 - Math.round(Math.abs(k) * 2);
      });
    }

    // Diplomas: the camera steps from one to the next.
    const eduTarget = diplomaSpots[Math.min(eduStep, diplomaSpots.length - 1)];
    if (eduTarget) eduFocus.lerp(eduTarget, f.reduced ? 1 : 1 - Math.exp(-dt * 3.5));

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

    const focusedBall = shotList[f.ia] === shots.projects && f.t === 0;
    ball.rotation.x += (ballSpin + (focusedBall ? 0.35 : 0)) * dt;
    ballSpin = Math.max(0, ballSpin - dt * 5);
    ballHop = Math.max(0, ballHop - dt * 1.6);
    ball.position.y = ballHome.y + Math.abs(Math.sin(ballHop * Math.PI * 2)) * 0.06 * ballHop;
    if (arrivedAt === "projects" && arriveClock < 0.1) ballHop = Math.max(ballHop, 0.7);
    // squash and stretch on each landing
    const land = ballHop > 0 ? Math.max(0, 1 - (ball.position.y - ballHome.y) / 0.012) * ballHop : 0;
    ball.scale.set(1 + land * 0.08, 1 - land * 0.15, 1 + land * 0.08);
    // phone screen wakes up when you arrive
    const wakeT = arrivedAt === "finance" ? Math.min(1, arriveClock * 2.5) : 0;
    phoneGlow += ((arrivedAt === "finance" ? 1 : 0.55) - phoneGlow) * (1 - Math.exp(-dt * 4));
    // Under the real text the glass goes plain, so nothing shows through twice.
    (phoneScreen.material as THREE.MeshBasicMaterial).color.setScalar((phoneGlow + Math.sin(wakeT * Math.PI) * 0.25) * (1 - 0.88 * Math.min(1, phoneVis * 1.6)));
    // frame wobbles and settles
    const fw = arrivedAt === "about" ? Math.exp(-arriveClock * 3.5) * Math.sin(arriveClock * 14) * 0.05 : 0;
    frame.rotation.z = fw;
    (ballShadow.material as THREE.MeshBasicMaterial).opacity = ballShadowBase * (1 - (ball.position.y - ballHome.y) * 6);


    for (const pk of pickables) {
      pk.hop = Math.max(0, pk.hop - dt * 2.2);
      const lift = Math.sin(pk.hop * Math.PI) * 0.012;
      if (pk.root.userData.introMoved) continue;
      if (pk.id !== "projects" && pk.id !== "experience" && pk.id !== "education") pk.root.position.y = (pk.root.userData.baseY ??= pk.root.position.y) + lift;
    }

    if (dust) {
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
    renderer.toneMappingExposure = baseExposure * (1 - ir.dark) * (1 - ir.dark);
    if (ir.neon < 1) {
      neonMat.opacity = ir.neon;
      (neonHalo.material as THREE.MeshBasicMaterial).color.multiplyScalar(ir.neon);
      led.intensity = ledBase * ir.neon;
    } else led.intensity = ledBase;
    if (ir.screens < 1) {
      pMat.uniforms.uBlank.value = cMat.uniforms.uBlank.value = Math.max(pMat.uniforms.uBlank.value, 1 - ir.screens);
      screenFill.intensity = fillBase * (0.25 + 0.75 * ir.screens);
    } else screenFill.intensity = fillBase;

    if (composer) composer.render(dt);
    else renderer.render(scene, camera);
    text.render(scene, camera);
  }

  /** How much a thing shown only at some stops should be visible now. */
  function stopVis(f: Frame, stops: number[]) {
    const a = stops.includes(f.ia);
    const b = stops.includes(f.ib);
    if (f.t === 0 || f.ia === f.ib) return a ? 1 : 0;
    if (a && b) return 1;
    if (a) return 1 - smooth01(0, 0.35, f.t);
    if (b) return smooth01(0.6, 0.95, f.t);
    return 0;
  }
  function setPlate(p: Panel, v: number) {
    const k = (Math.round(v * 50) / 50).toString();
    if (p.el.dataset.plate !== k) {
      p.el.dataset.plate = k;
      p.el.style.setProperty("--plate", k);
    }
  }
  /** On-screen pixel distance between two world points when the camera rests at stop idx. */
  const tmpCam = new THREE.PerspectiveCamera();
  function pxAt(idx: number, a: THREE.Vector3, b: THREE.Vector3) {
    if (idx < 0) return 0;
    const pose = poseFor(idx);
    tmpCam.copy(camera);
    tmpCam.fov = baseFov;
    tmpCam.position.copy(pose.pos);
    tmpCam.lookAt(pose.target);
    tmpCam.setViewOffset(vw, vh, pose.ox, pose.oy, vw, vh);
    tmpCam.updateMatrixWorld();
    const pa = a.clone().project(tmpCam);
    const pb = b.clone().project(tmpCam);
    return Math.hypot(((pa.x - pb.x) * vw) / 2, ((pa.y - pb.y) * vh) / 2);
  }
  /** Lays each panel out at about the pixels it covers at its stop, so its text is drawn 1:1. */
  function layoutText() {
    scene.updateMatrixWorld(true);
    const edge = (o: THREE.Object3D, w: number, y = 0, z = 0) => [o.localToWorld(V(-w / 2, y, z)), o.localToWorld(V(w / 2, y, z))] as const;
    const at = (idx: number, o: THREE.Object3D, w: number, y = 0, z = 0, fallback = 600) => {
      const [a, b] = edge(o, w, y, z);
      return pxAt(idx, a, b) || fallback;
    };
    const xpAt = xpIdx >= 0 ? xpIdx : topIdx;
    text.setPx(pPanel, at(xpAt, pScreen, pw));
    text.setPx(cPanel, at(xpAt, cBody, cPw, cy, cz));
    text.setPx(phonePanel, at(finIdx, phoneScreen, phW - 0.006));
    text.setPx(aboutPanel, at(aboutIdx, aboutCard, aboutW));
    for (const c of cardItems) text.setPx(c.panel, at(projIdx, cards, cardW));
    const keep = eduFocus.clone();
    dipPanels.forEach((dp, i) => {
      eduFocus.copy(diplomaSpots[i]);
      text.setPx(dp, at(eduIdx, dp.obj.parent!, 0.4));
    });
    eduFocus.copy(keep);
    const narrow = vw / vh < 1;
    for (const tt of titles.values()) {
      text.setPx(tt.panel, vw * (narrow ? 0.64 : 0.27));
      text.measure(tt.panel);
      tt.frac = fitTitle(tt.panel.el);
    }
    text.measure(aboutPanel);
    fitAbout(aboutBox);
    for (const dp of dipPanels) {
      text.measure(dp);
      fitDiploma(dp.el);
    }
    // Experience document: how far it can scroll and where each job starts.
    text.measure(pPanel);
    text.measure(cPanel);
    const docL = compactMode ? pDocL : cDocL;
    const view = docL.querySelector<HTMLElement>(".dk-view");
    const sc = docL.querySelector<HTMLElement>(".dk-scroll");
    if (view && sc) {
      docView = view.clientHeight;
      docMax = Math.max(0, sc.offsetHeight - docView);
      docTops = Array.from(sc.querySelectorAll<HTMLElement>(".dk-job"), (j) => j.offsetTop - docView * 0.05);
      domOff = Math.min(domOff, docMax);
    }
  }

  // Build the intro's shaders now, so the kettle doesn't stutter when it appears.
  intro.showAll(true);
  renderer.compile(scene, camera);
  intro.showAll(false);

  return {
    resize(w: number, h: number, rs: Region[]) {
      vw = Math.max(1, w);
      vh = Math.max(1, h);
      regions = rs;
      const dpr = Math.min(window.devicePixelRatio || 1, low ? 1.25 : 2);
      renderer.setPixelRatio(dpr);
      renderer.setSize(vw, vh, false);
      composer?.setPixelRatio(dpr);
      composer?.setSize(vw, vh);
      camera.aspect = vw / vh;
      camera.fov = baseFov = fovFor(vw, vh);
      camera.updateProjectionMatrix();
      const compact = vw < 760 || vw / vh < 0.9;
      if (xpIdx >= 0) shotList[xpIdx] = compact ? xpPhone : xpDesk;
      if (projIdx >= 0) shotList[projIdx] = compact ? projPhone : projDesk;
      if (topIdx >= 0) shotList[topIdx] = compact ? topPhone : topDesk;
      if (aboutIdx >= 0) shotList[aboutIdx] = compact ? aboutPhone : aboutDesk;
      if (eduIdx >= 0) shotList[eduIdx] = compact ? eduPhone : eduDesk;
      curveCache.clear();
      if (compact !== compactMode) {
        compactMode = compact;
        paintXp();
        setXpLayers();
        domStep = -1;
      }
      text.resize(vw, vh);
      layoutText();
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
    hover,
    poke,
    draw,
    dispose() {
      text.dispose();
      renderer.dispose();
    },
  };
}

export type World = Awaited<ReturnType<typeof createWorld>>;
