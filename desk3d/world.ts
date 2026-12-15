// The 3D desk: a small, stylized game level built in code with Three.js.
// Bundled into /public/desk3d/world.js (with three r187) by desk3d/build.mjs.
import * as THREE from "three";
import { ballTex, cupTex, floorTex, glowTex, label, neonTex, plaster, rnd, woodTop } from "./textures";

export type Region = { x: number; y: number; w: number; h: number };
export interface WorldOptions {
  lowPower: boolean;
  goatSrc: string;
  onProgress?: (p: number) => void;
}
export interface Frame {
  ia: number;
  ib: number;
  t: number;
  time: number;
  px: number;
  py: number;
  reduced: boolean;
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
  const m = mesh(new THREE.BoxGeometry(w, h, d), mat);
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

const SCREEN_FRAG = /* glsl */ `
uniform float uTime; uniform float uFlip; uniform vec3 uTint; varying vec2 vUv;
void main(){
  vec2 uv = vec2(mix(vUv.x, 1.0 - vUv.x, uFlip), vUv.y);
  vec3 deep = vec3(0.004, 0.03, 0.22);
  vec3 top = vec3(0.04, 0.32, 0.95);
  vec3 col = mix(deep, top, pow(uv.y, 1.5));
  vec2 p = uv * vec2(5.0, 8.0);
  float c = 0.0;
  for (int i = 0; i < 3; i++) {
    float fi = float(i);
    p += vec2(sin(p.y * 1.3 + uTime * 0.45 + fi), cos(p.x * 1.1 - uTime * 0.35 + fi * 1.7)) * 0.4;
    c += abs(sin(p.x + p.y));
  }
  c = pow(1.0 - c / 3.0, 4.0);
  col += vec3(0.35, 0.7, 1.0) * c * 0.9 * pow(uv.y, 1.2);
  float ray = sin(uv.x * 11.0 + sin(uTime * 0.25) * 2.5) * 0.5 + 0.5;
  col += vec3(0.25, 0.55, 1.0) * ray * pow(uv.y, 3.0) * 0.25;
  // a lone dolphin-ish shadow gliding by
  vec2 d = uv - vec2(fract(uTime * 0.03) * 1.6 - 0.3, 0.55 + sin(uTime * 0.4) * 0.05);
  float body = smoothstep(0.02, 0.0, length(d * vec2(1.0, 4.0)) - 0.05);
  col = mix(col, deep * 0.7, body * 0.8);
  col = mix(col, col * uTint, 0.15);
  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
const SCREEN_VERT = /* glsl */ `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;

export async function createWorld(canvas: HTMLCanvasElement, sceneIds: string[], opts: WorldOptions) {
  const low = opts.lowPower;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: !low, powerPreference: "high-performance" });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = !low;
  renderer.shadowMap.type = THREE.PCFShadowMap;

  const scene = new THREE.Scene();
  const bg = new THREE.Color("#0b1020");
  scene.background = bg;
  scene.fog = new THREE.Fog(bg, 4.5, 10);
  const camera = new THREE.PerspectiveCamera(36, 1, 0.02, 30);

  if (document.fonts?.ready) await document.fonts.ready;
  opts.onProgress?.(0.2);

  // ---------- Lights ----------
  scene.add(new THREE.HemisphereLight("#c9d4ff", "#3b2a1c", 0.9));
  const key = new THREE.DirectionalLight("#ffd9b0", 2.1);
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
  key.shadow.normalBias = 0.02;
  scene.add(key, key.target);
  const rim = new THREE.DirectionalLight("#7fa6ff", 0.6);
  rim.position.set(2.2, 1.6, -0.2);
  scene.add(rim);
  const under = new THREE.PointLight("#ffc89a", 1.2, 2.2, 1.6);
  under.position.set(0.25, 0.35, 0.9);
  scene.add(under);
  const led = new THREE.PointLight(BRAND.blue, 2.4, 2.2, 1.4);
  led.position.set(0.05, 1.1, -0.34);
  scene.add(led);
  const screenFill = new THREE.PointLight("#4f8dff", 0.9, 1.6, 1.8);
  screenFill.position.set(0.0, 1.05, 0.2);
  scene.add(screenFill);

  // ---------- Room ----------
  const floor = mesh(new THREE.PlaneGeometry(9, 9), std("#ffffff", 0.85, 0, { map: floorTex() }), false);
  floor.rotation.x = -Math.PI / 2;
  scene.add(floor);
  const wallMat = std("#ffffff", 0.95, 0, { map: plaster() });
  const wall = mesh(new THREE.PlaneGeometry(9, 4), wallMat, false);
  wall.position.set(0, 2, -0.46);
  scene.add(wall);
  const side = mesh(new THREE.PlaneGeometry(6, 4), wallMat, false);
  side.position.set(-1.9, 2, 2.5);
  side.rotation.y = Math.PI / 2;
  scene.add(side);
  scene.add(box(9, 0.08, 0.015, std("#d9d4cc", 0.6), V(0, 0.04, -0.452)));

  const glow = glowTex();
  const ledGlow = new THREE.Mesh(
    new THREE.PlaneGeometry(2.2, 1.1),
    new THREE.MeshBasicMaterial({ map: glow, color: BRAND.blue, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false }),
  );
  ledGlow.position.set(0.02, 1.12, -0.455);
  scene.add(ledGlow);

  const neonMat = new THREE.MeshBasicMaterial({ map: neonTex("GS"), color: BRAND.blue, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
  const neon = new THREE.Mesh(new THREE.PlaneGeometry(0.56, 0.28), neonMat);
  neon.position.set(1.0, 1.62, -0.45);
  scene.add(neon);
  const neonHalo = new THREE.Mesh(
    new THREE.PlaneGeometry(1.0, 0.6),
    new THREE.MeshBasicMaterial({ map: glow, color: BRAND.blue, transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false }),
  );
  neonHalo.position.set(1.0, 1.62, -0.452);
  scene.add(neonHalo);

  // ---------- Desk ----------
  const wood = woodTop();
  const woodSide = std("#5d3a1f", 0.8);
  const desk = new THREE.Group();
  const topMat = std("#ffffff", 0.62, 0, { map: wood });
  desk.add(box(1.72, 0.035, 0.72, [woodSide, woodSide, topMat, woodSide, woodSide, woodSide], V(0, TOP - 0.0175, -0.02)));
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

  // ---------- Portrait monitor ----------
  const black = std("#111214", 0.45, 0.2);
  const silver = std("#b9bdc3", 0.32, 0.75);
  const screenUniforms = { uTime: { value: 0 }, uFlip: { value: 0 }, uTint: { value: new THREE.Color(BRAND.blue) } };
  const screenMat = new THREE.ShaderMaterial({ uniforms: screenUniforms, vertexShader: SCREEN_VERT, fragmentShader: SCREEN_FRAG });
  const pm = new THREE.Group();
  pm.position.set(-0.26, TOP, -0.17);
  pm.rotation.y = 0.12;
  pm.add(box(0.23, 0.012, 0.2, silver, V(0, 0.006, 0)));
  pm.add(box(0.05, 0.36, 0.028, silver, V(0, 0.19, -0.065)));
  const pw = 0.335;
  const ph = 0.595;
  const pmBody = new THREE.Group();
  pmBody.position.set(0, 0.13 + ph / 2 + 0.012, -0.035);
  pmBody.add(box(pw + 0.024, ph + 0.024, 0.024, black));
  const pScreen = new THREE.Mesh(new THREE.PlaneGeometry(pw, ph), screenMat);
  pScreen.position.z = 0.0125;
  pmBody.add(pScreen);
  pm.add(pmBody);
  scene.add(pm);
  pick("experience", pmBody);
  const portraitCorners = [V(-pw / 2, ph / 2, 0.013), V(pw / 2, ph / 2, 0.013), V(pw / 2, -ph / 2, 0.013), V(-pw / 2, -ph / 2, 0.013)];

  // ---------- Trophy ----------
  const trophy = new THREE.Group();
  trophy.position.set(-0.255, TOP + 0.012, -0.085);
  trophy.rotation.y = 0.18;
  const baseGeo = new THREE.CylinderGeometry(0.038, 0.058, 0.036, 4, 1);
  baseGeo.rotateY(Math.PI / 4);
  const base = mesh(baseGeo, std("#151517", 0.55));
  base.scale.set(1, 1, 0.62);
  base.position.y = 0.018;
  trophy.add(base);
  const plaque = new THREE.Mesh(new THREE.PlaneGeometry(0.066, 0.03), new THREE.MeshStandardMaterial({ map: label(["Claude Code", "Cup Winner"], "#f2f2f2", "#151517", 512, 256, 78), roughness: 0.6 }));
  plaque.position.set(0, 0.019, 0.0285);
  plaque.rotation.x = -0.48;
  trophy.add(plaque);
  const blue = std("#2f5ce0", 0.45);
  const fig = new THREE.Group();
  fig.position.y = 0.036;
  fig.add(box(0.044, 0.026, 0.026, blue, V(0, 0.022, 0)));
  fig.add(box(0.056, 0.01, 0.022, blue, V(0, 0.026, 0)));
  for (const x of [-0.014, 0.014]) {
    fig.add(box(0.008, 0.012, 0.008, blue, V(x, 0.004, 0)));
    fig.add(box(0.006, 0.008, 0.002, std("#0d1a40", 0.6), V(x * 0.8, 0.024, 0.0135)));
  }
  trophy.add(fig);
  const sign = box(0.05, 0.014, 0.006, std("#151517", 0.5), V(0, 0.077, 0));
  trophy.add(sign);
  const signText = new THREE.Mesh(new THREE.PlaneGeometry(0.046, 0.012), new THREE.MeshBasicMaterial({ map: label(["Winning"], "#ff3b2f", "#151517", 512, 128, 92) }));
  signText.position.set(0, 0.077, 0.0032);
  trophy.add(signText);
  scene.add(trophy);
  pick("projects", trophy);

  // ---------- Curved monitor ----------
  const cm = new THREE.Group();
  cm.position.set(0.2, TOP, -0.22);
  const R = 1.0;
  const cw = 0.7;
  const ch = 0.33;
  const half = cw / 2 / R;
  const cy = 0.3;
  const cz = -0.02;
  const cScreen = new THREE.Mesh(new THREE.CylinderGeometry(R, R, ch, 48, 1, true, Math.PI - half, half * 2), new THREE.ShaderMaterial({
    uniforms: { ...screenUniforms, uFlip: { value: 1 } },
    vertexShader: SCREEN_VERT,
    fragmentShader: SCREEN_FRAG,
    side: THREE.BackSide,
  }));
  cScreen.position.set(0, cy, cz + R);
  const cBody = new THREE.Group();
  cBody.add(cScreen);
  const shell = mesh(new THREE.CylinderGeometry(R + 0.012, R + 0.012, ch + 0.024, 48, 1, true, Math.PI - half - 0.012, half * 2 + 0.024), new THREE.MeshStandardMaterial({ color: "#121316", roughness: 0.5, side: THREE.DoubleSide }));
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
  pick("on-screen", cBody);
  const cx = R * Math.sin(half);
  const czc = cz + R - R * Math.cos(half);
  const curvedCorners = [V(-cx, cy + ch / 2, czc), V(cx, cy + ch / 2, czc), V(cx, cy - ch / 2, czc), V(-cx, cy - ch / 2, czc)];

  // ---------- Keyboard ----------
  const kb = new THREE.Group();
  kb.position.set(0.2, TOP, 0.12);
  kb.rotation.y = -0.03;
  kb.add(slab(0.32, 0.118, 0.02, 0.012, std("#f2c21b", 0.42)));
  kb.add(box(0.3, 0.004, 0.1, std("#24272c", 0.7), V(0, 0.02, 0)));
  const keyGeo = new THREE.CylinderGeometry(0.0078, 0.0082, 0.009, 18);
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
  pods.position.set(0.16, TOP + 0.016, -0.07);
  scene.add(pods);

  const notebook = new THREE.Group();
  notebook.position.set(-0.6, TOP, 0.17);
  notebook.rotation.y = 0.32;
  notebook.add(box(0.2, 0.016, 0.27, std("#efece6", 0.9), V(0, 0.008, 0)));
  notebook.add(box(0.006, 0.0172, 0.272, std("#55585e", 0.8), V(0.075, 0.008, 0)));
  scene.add(notebook);

  const caseM = mesh(new THREE.CapsuleGeometry(0.024, 0.11, 6, 16), std("#18191b", 0.5));
  caseM.rotation.set(0, 0.08, Math.PI / 2);
  caseM.scale.set(1, 1, 0.75);
  caseM.position.set(-0.47, TOP + 0.018, -0.03);
  scene.add(caseM);

  const bottle = new THREE.Group();
  bottle.position.set(-0.58, TOP, -0.27);
  bottle.add(mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.085, 24), std("#6a2a0c", 0.18, 0.1, { transparent: true, opacity: 0.92 })));
  bottle.children[0].position.y = 0.0425;
  bottle.add(mesh(new THREE.CylinderGeometry(0.012, 0.014, 0.022, 16), std("#111", 0.5)));
  bottle.children[1].position.y = 0.096;
  bottle.add(mesh(new THREE.SphereGeometry(0.01, 12, 8), std("#222", 0.6)));
  bottle.children[2].position.y = 0.112;
  scene.add(bottle);

  const puck = new THREE.Group();
  puck.position.set(-0.39, TOP, -0.11);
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
  frame.position.set(0.56, TOP, -0.27);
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

  // ---------- Cup ----------
  const cup = new THREE.Group();
  cup.position.set(0.71, TOP, -0.05);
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

  // ---------- Plant ----------
  const plant = new THREE.Group();
  plant.position.set(-0.7, TOP, -0.16);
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
    const lean = 0.15 + rnd() * 0.45;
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
  const ball = mesh(new THREE.SphereGeometry(0.11, 48, 32), std("#ffffff", 0.45, 0, { map: ballTex() }));
  const ballHome = V(0.47, 0.11, 0.0);
  ball.position.copy(ballHome);
  scene.add(ball);
  pick("football", ball);
  const ballShadow = new THREE.Mesh(new THREE.CircleGeometry(0.13, 32), new THREE.MeshBasicMaterial({ map: glow, color: "#000000", transparent: true, opacity: 0.5, depthWrite: false }));
  ballShadow.rotation.x = -Math.PI / 2;
  ballShadow.position.set(ballHome.x, 0.002, ballHome.z);
  scene.add(ballShadow);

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
  opts.onProgress?.(0.9);

  // ---------- Camera shots ----------
  pm.updateMatrixWorld(true);
  cm.updateMatrixWorld(true);
  frame.updateMatrixWorld(true);
  const portraitWorld = () => portraitCorners.map((c) => pmBody.localToWorld(c.clone()));
  const curvedWorld = () => curvedCorners.map((c) => cm.localToWorld(c.clone()));
  const center = (pts: THREE.Vector3[]) => pts.reduce((a, b) => a.add(b), V(0, 0, 0)).multiplyScalar(1 / pts.length);
  const pCenter = center(portraitWorld());
  const pNormal = V(0, 0, 1).applyQuaternion(pmBody.getWorldQuaternion(new THREE.Quaternion()));
  const cCenter = center(curvedWorld());
  const framePos = frame.localToWorld(V(0, 0.1, 0.01));
  const frameNormal = V(0, 0, 1).applyQuaternion(frame.getWorldQuaternion(new THREE.Quaternion()));

  const shots: Record<string, Shot> = {
    top: { focus: V(0.02, 1.0, -0.12), dir: V(0, 0.16, 1).normalize(), halfW: 0.95, halfH: 0.5, accent: BRAND.blue },
    about: { focus: framePos, dir: frameNormal.clone().add(V(-0.15, 0.25, 0.1)).normalize(), halfW: 0.13, halfH: 0.13, via: [V(0.5, 1.15, 0.95)], accent: BRAND.blue },
    experience: { focus: pCenter, dir: pNormal.clone().add(V(0, 0.04, 0)).normalize(), halfW: pw * 0.56, halfH: ph * 0.55, via: [V(0.18, 1.15, 0.8)], accent: BRAND.blue },
    projects: { focus: V(-0.255, TOP + 0.06, -0.085), dir: V(0.3, 0.38, 1).normalize(), halfW: 0.075, halfH: 0.07, via: [V(-0.12, 1.02, 0.5)], accent: BRAND.yellow },
    football: { focus: ballHome.clone(), dir: V(-0.38, 0.3, 1).normalize(), halfW: 0.15, halfH: 0.15, via: [V(0.02, 0.95, 0.75), V(0.2, 0.42, 0.95)], accent: BRAND.orange },
    "on-screen": { focus: cCenter, dir: V(0, 0.03, 1).normalize(), halfW: cw * 0.53, halfH: ch * 0.55, via: [V(0.3, 0.5, 1.05)], accent: BRAND.lime },
    contact: { focus: V(0.05, 0.85, -0.1), dir: V(0.32, 0.5, 1).normalize(), halfW: 1.05, halfH: 0.7, via: [V(0.45, 1.3, 1.5)], orbit: 0.12, accent: BRAND.blue },
  };
  const shotList = sceneIds.map((id) => shots[id] ?? shots.top);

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

  function hover(x: number, y: number): string | null {
    const p = pickAt(x, y);
    if (p?.id !== hovered?.id) {
      hovered = p;
      if (p) p.hop = 1;
    }
    return p?.id ?? null;
  }
  function poke(x: number, y: number): string | null {
    const p = pickAt(x, y);
    if (!p) return null;
    p.hop = 1;
    if (p.id === "football") {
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
  const tmp = new THREE.Vector3();
  let lastTime = 0;
  let typeClock = 0;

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
    applyPose(p);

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
    const flicker = time ? (Math.sin(time * 37) > 0.97 ? 0.55 : 1) : 1;
    neonMat.opacity = flicker;
    screenUniforms.uTime.value = time;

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

    const focusedBall = shotList[f.ia] === shots.football && f.t === 0;
    ball.rotation.x += (ballSpin + (focusedBall ? 0.35 : 0)) * dt;
    ballSpin = Math.max(0, ballSpin - dt * 5);
    ballHop = Math.max(0, ballHop - dt * 1.6);
    ball.position.y = ballHome.y + Math.abs(Math.sin(ballHop * Math.PI * 2)) * 0.06 * ballHop;
    (ballShadow.material as THREE.MeshBasicMaterial).opacity = 0.5 - (ball.position.y - ballHome.y) * 3;

    const focusedTrophy = shotList[f.ia] === shots.projects && f.t === 0;
    fig.rotation.y = focusedTrophy && time ? Math.sin(time * 0.9) * 0.25 : 0;

    for (const pk of pickables) {
      pk.hop = Math.max(0, pk.hop - dt * 2.2);
      const lift = Math.sin(pk.hop * Math.PI) * 0.012;
      if (pk.id !== "football" && pk.id !== "experience" && pk.id !== "on-screen") pk.root.position.y = (pk.root.userData.baseY ??= pk.root.position.y) + lift;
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

    renderer.render(scene, camera);
  }

  function project(points: THREE.Vector3[]): [number, number][] {
    return points.map((pt) => {
      tmp.copy(pt).project(camera);
      return [((tmp.x + 1) / 2) * vw, ((1 - tmp.y) / 2) * vh];
    });
  }
  const screenPoints = (id: string) => (id === "experience" ? portraitWorld() : id === "on-screen" ? curvedWorld() : null);

  return {
    resize(w: number, h: number, rs: Region[]) {
      vw = Math.max(1, w);
      vh = Math.max(1, h);
      regions = rs;
      const dpr = Math.min(window.devicePixelRatio || 1, low ? 1 : 1.75);
      renderer.setPixelRatio(dpr);
      renderer.setSize(vw, vh, false);
      camera.aspect = vw / vh;
      camera.fov = fovFor(vw, vh);
      camera.updateProjectionMatrix();
    },
    /** Screen corners (TL, TR, BR, BL) in pixels, for the current camera. */
    screenQuad(id: string) {
      const pts = screenPoints(id);
      return pts ? project(pts) : null;
    },
    /** Screen size in pixels when the camera rests on scene idx with region r. */
    measureScreen(idx: number, r: Region) {
      const pts = screenPoints(sceneIds[idx]);
      if (!pts) return null;
      const keep = regions[idx];
      regions[idx] = r;
      applyPose(poseFor(idx));
      regions[idx] = keep;
      const q = project(pts);
      return {
        w: Math.hypot(q[1][0] - q[0][0], q[1][1] - q[0][1]),
        h: Math.hypot(q[3][0] - q[0][0], q[3][1] - q[0][1]),
      };
    },
    hover,
    poke,
    draw,
    dispose() {
      renderer.dispose();
    },
  };
}

export type World = Awaited<ReturnType<typeof createWorld>>;
