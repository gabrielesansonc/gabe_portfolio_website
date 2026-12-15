// The opening shot: first person at the desk. The room lights flicker on,
// coffee is poured into the cup, you take a sip, and the camera rises through
// the steam to the full desk. Everything here is built in code.
import * as THREE from "three";
import { canvasTex, glowTex } from "./textures";

/** Seconds the intro runs. Skipping jumps to SKIP_TO for a short reveal. */
export const INTRO_LEN = 9.6;
export const INTRO_SKIP_TO = 8.1;
/** When the page's own text (menu, name) starts to fade back in. */
export const INTRO_UI_AT = 8.6;

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
const ss = (a: number, b: number, v: number) => {
  const x = clamp01((v - a) / (b - a));
  return x * x * (3 - 2 * x);
};
const easeInOut = (x: number) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);
/** Piecewise-linear keyframes [time, value]. */
function keys(t: number, k: [number, number][]) {
  if (t <= k[0][0]) return k[0][1];
  for (let i = 1; i < k.length; i++) {
    if (t <= k[i][0]) {
      const [t0, v0] = k[i - 1];
      const [t1, v1] = k[i];
      return v0 + (v1 - v0) * ((t - t0) / (t1 - t0));
    }
  }
  return k[k.length - 1][1];
}

// Light switch: dark, two flickers, then on.
const DARK: [number, number][] = [
  [0, 1],
  [0.38, 1],
  [0.42, 0.35],
  [0.5, 0.92],
  [0.6, 0.92],
  [0.64, 0.25],
  [0.72, 0.7],
  [0.8, 0.05],
  [1.15, 0],
];
// Neon sign and monitors power on during the reveal.
const NEON: [number, number][] = [
  [0, 0],
  [7.1, 0],
  [7.15, 0.9],
  [7.22, 0.1],
  [7.32, 1],
  [7.4, 0.3],
  [7.55, 1],
];

const coffeeTex = () =>
  canvasTex(256, 256, (g, w, h) => {
    const cx = w / 2;
    const cy = h / 2;
    const r = w / 2;
    const base = g.createRadialGradient(cx, cy, 0, cx, cy, r);
    base.addColorStop(0, "#1c0c05");
    base.addColorStop(0.55, "#2c1409");
    base.addColorStop(0.8, "#6a3b1b");
    base.addColorStop(0.92, "#b98a57");
    base.addColorStop(1, "#8a5a32");
    g.fillStyle = base;
    g.fillRect(0, 0, w, h);
    // fine crema speckle
    for (let k = 0; k < 900; k++) {
      const a = Math.random() * Math.PI * 2;
      const rr = Math.sqrt(Math.random()) * r * 0.9;
      g.globalAlpha = 0.05 + Math.random() * 0.08;
      g.fillStyle = Math.random() < 0.5 ? "#d2a676" : "#120703";
      g.fillRect(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr, 2, 2);
    }
    g.globalAlpha = 1;
  });

export interface IntroResult {
  pos: THREE.Vector3;
  target: THREE.Vector3;
  /** Blend toward the scroll camera (0 = intro shot, 1 = scroll camera). */
  blend: number;
  /** Extra field-of-view in degrees. */
  fov: number;
  neon: number;
  screens: number;
  /** 1 = lights off, 0 = lights on. */
  dark: number;
}

export function createIntro(scene: THREE.Scene, cup: THREE.Group, low: boolean) {
  const cupHome = cup.position.clone();
  const surfaceOf = (level: number) => 0.03 + (0.037 - 0.03) * ((level - 0.004) / 0.066);

  // ---- Darkness (a full-screen quad drawn last) ----
  const darkMat = new THREE.ShaderMaterial({
    uniforms: { uDark: { value: 1 } },
    vertexShader: "varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }",
    fragmentShader:
      "uniform float uDark; varying vec2 vUv; void main(){ float v = smoothstep(0.15, 0.85, length(vUv - 0.5) * 1.4); gl_FragColor = vec4(vec3(0.02,0.02,0.035), clamp(uDark * (0.94 + 0.06 * v), 0.0, 1.0)); }",
    transparent: true,
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
  });
  const dark = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), darkMat);
  dark.frustumCulled = false;
  dark.renderOrder = 9999;
  scene.add(dark);

  // ---- Coffee surface (kept level even when the cup tips) ----
  const coffee = new THREE.Mesh(
    new THREE.CircleGeometry(1, 48),
    new THREE.MeshStandardMaterial({ map: coffeeTex(), roughness: 0.12, metalness: 0, envMapIntensity: 1.4 }),
  );
  coffee.rotation.x = -Math.PI / 2;
  coffee.receiveShadow = true;
  scene.add(coffee);
  let level = 0.056; // full cup after the intro

  // ---- Gooseneck kettle ----
  const kettle = new THREE.Group();
  const kMat = new THREE.MeshStandardMaterial({ color: "#1d1f24", roughness: 0.38, metalness: 0.55 });
  const kBody = new THREE.Mesh(
    new THREE.LatheGeometry(
      [V(0, 0, 0), V(0.05, 0, 0), V(0.056, 0.012, 0), V(0.058, 0.06, 0), V(0.05, 0.09, 0), V(0.028, 0.1, 0), V(0, 0.1, 0)].map((p) => new THREE.Vector2(p.x, p.y)),
      48,
    ),
    kMat,
  );
  const knob = new THREE.Mesh(new THREE.SphereGeometry(0.008, 16, 12), new THREE.MeshStandardMaterial({ color: "#c08a4a", roughness: 0.4, metalness: 0.6 }));
  knob.position.y = 0.104;
  const handle = new THREE.Mesh(new THREE.TorusGeometry(0.032, 0.0055, 10, 32, Math.PI * 1.1), kMat);
  handle.position.set(0.058, 0.052, 0);
  handle.rotation.z = -Math.PI * 0.55;
  const spoutPath = new THREE.CatmullRomCurve3([V(-0.05, 0.02, 0), V(-0.085, 0.05, 0), V(-0.1, 0.1, 0), V(-0.118, 0.128, 0), V(-0.14, 0.13, 0)]);
  const spout = new THREE.Mesh(new THREE.TubeGeometry(spoutPath, 40, 0.0042, 10, false), kMat);
  const tipLocal = V(-0.142, 0.129, 0);
  kettle.add(kBody, knob, handle, spout);
  kettle.traverse((o) => {
    if ((o as THREE.Mesh).isMesh) (o as THREE.Mesh).castShadow = true;
  });
  kettle.visible = false;
  scene.add(kettle);

  // ---- Pour stream ----
  const streamGeo = new THREE.CylinderGeometry(0.0022, 0.0028, 1, 12, 8, true);
  streamGeo.translate(0, 0.5, 0);
  const stream = new THREE.Mesh(streamGeo, new THREE.MeshStandardMaterial({ color: "#3a1c0b", roughness: 0.08, metalness: 0, envMapIntensity: 1.6 }));
  stream.visible = false;
  scene.add(stream);

  // ---- Steam ----
  const steamMat = (o: number) => new THREE.SpriteMaterial({ map: glowTex(), color: "#ffffff", transparent: true, opacity: o, depthWrite: false });
  const nSteam = low ? 8 : 16;
  const steam = Array.from({ length: nSteam }, (_, i) => {
    const s = new THREE.Sprite(steamMat(0));
    s.renderOrder = 20;
    scene.add(s);
    return { s, ph: i / nSteam, sway: 0.6 + ((i * 37) % 10) / 10, side: (i % 2 ? 1 : -1) * (0.4 + ((i * 13) % 7) / 10) };
  });

  const up = V(0, 1, 0);
  const tmp = new THREE.Vector3();
  const tmp2 = new THREE.Vector3();
  const q = new THREE.Quaternion();
  const eyeBase = cupHome.clone().add(V(-0.09, 0.31, 0.36));
  const lookBase = cupHome.clone().add(V(0, 0.035, 0));
  const out: IntroResult = { pos: V(0, 0, 0), target: V(0, 0, 0), blend: 1, fov: 0, neon: 1, screens: 1, dark: 0 };
  let swirl = 0;

  function placeCoffee() {
    coffee.visible = level > 0.007;
    tmp.set(0, level, 0);
    cup.localToWorld(tmp);
    coffee.position.copy(tmp);
    coffee.scale.setScalar(surfaceOf(level) * 0.985);
  }

  /**
   * t: seconds into the intro (>= INTRO_LEN when it's over).
   * scrollPose: where the scroll camera wants to be right now.
   */
  function update(t: number, dt: number, time: number, reduced: boolean, scrollPos: THREE.Vector3, scrollTarget: THREE.Vector3): IntroResult {
    const on = t < INTRO_LEN;
    // Steam keeps going faintly after the intro; the coffee stays hot.
    const steamLevel = reduced ? 0 : on ? ss(2.2, 3.6, t) * (1 - 0.55 * ss(7.6, 9.4, t)) : 0.45;

    if (!on) {
      darkMat.uniforms.uDark.value = 0;
      dark.visible = false;
      kettle.visible = false;
      stream.visible = false;
      if (cup.userData.introMoved) {
        cup.position.copy(cupHome);
        cup.quaternion.identity();
        cup.userData.introMoved = false;
      }
      level = 0.05;
      cup.updateMatrixWorld();
      placeCoffee();
      stepSteam(time, steamLevel);
      out.blend = 1;
      out.neon = 1;
      out.screens = 1;
      out.fov = 0;
      out.dark = 0;
      return out;
    }

    // Lights
    const d = keys(t, DARK);
    darkMat.uniforms.uDark.value = d;
    dark.visible = d > 0.001;
    out.dark = d;

    // Coffee level: pour, then a sip.
    const pour = ss(1.7, 4.3, t);
    level = 0.004 + (0.058 - 0.004) * (1 - Math.pow(1 - pour, 1.6));
    level -= 0.008 * ss(5.5, 6.0, t);
    swirl += dt * (0.4 + 2.2 * (pour > 0 && pour < 1 ? 1 : 0));
    coffee.rotation.z = swirl;

    // Sip: the cup comes up to you, tips, and goes back down.
    const eye = eyeBase.clone();
    eye.addScaledVector(V(0.09, -0.31, -0.36).normalize(), 0.035 * ss(1.4, 4.0, t)); // lean in while pouring
    eye.x += Math.sin(time * 0.9) * 0.002;
    eye.y += Math.sin(time * 1.3) * 0.0015;
    const lift = ss(4.9, 5.5, t) * (1 - ss(5.95, 6.6, t));
    if (lift > 0) {
      const toEye = tmp.copy(eye).sub(cupHome);
      const near = cupHome.clone().addScaledVector(toEye, 0.42).add(V(0, -0.05, 0));
      cup.position.copy(cupHome).lerp(near, lift);
      const horiz = tmp2.set(toEye.x, 0, toEye.z).normalize();
      const axis = new THREE.Vector3().crossVectors(up, horiz).normalize();
      q.setFromAxisAngle(axis, 0.5 * lift);
      cup.quaternion.copy(q);
      cup.userData.introMoved = true;
    } else if (cup.userData.introMoved) {
      cup.position.copy(cupHome);
      cup.quaternion.identity();
      cup.userData.introMoved = false;
    }
    cup.updateMatrixWorld();
    placeCoffee();

    // Kettle: comes in, tips, pours, leaves.
    const kIn = ss(0.9, 1.55, t);
    const kOut = ss(4.25, 4.95, t);
    const kVis = kIn * (1 - kOut);
    kettle.visible = kVis > 0.001;
    if (kettle.visible) {
      const tilt = 0.62 * ss(1.35, 1.75, t) * (1 - ss(4.1, 4.5, t));
      kettle.rotation.set(0, 0, tilt);
      kettle.position.set(0, 0, 0);
      kettle.updateMatrixWorld();
      const tip = kettle.localToWorld(tipLocal.clone());
      const want = cupHome.clone().add(V(0.004, 0.13, -0.002));
      kettle.position.copy(want.sub(tip));
      kettle.position.add(V(0.26, 0.2, -0.12).multiplyScalar(1 - kVis));
      kettle.updateMatrixWorld();
    }

    // Stream from the spout into the cup.
    const sOn = ss(1.62, 1.72, t) * (1 - ss(4.05, 4.2, t));
    stream.visible = sOn > 0.02 && kettle.visible;
    if (stream.visible) {
      const tip = kettle.localToWorld(tipLocal.clone());
      const end = coffee.position.clone();
      end.x += 0.006;
      // the stream thins and falls away at the end
      const head = tip.clone().lerp(end, ss(4.0, 4.2, t));
      const dir = head.clone().sub(end);
      const len = dir.length();
      stream.position.copy(end);
      stream.quaternion.setFromUnitVectors(up, dir.normalize());
      const wob = 1 + Math.sin(time * 40) * 0.12;
      stream.scale.set(sOn * wob, len, sOn * wob);
    }

    stepSteam(time, steamLevel);

    // Camera: your view of the cup, then up through the steam to the desk.
    const r = easeInOut(ss(6.5, INTRO_LEN - 0.15, t));
    const p1 = cupHome.clone().add(V(0.02, 0.3, 0.14));
    const a = eye;
    const b = scrollPos;
    const u = r;
    out.pos.copy(a).multiplyScalar((1 - u) * (1 - u)).addScaledVector(p1, 2 * (1 - u) * u).addScaledVector(b, u * u);
    out.target.copy(lookBase).lerp(scrollTarget, easeInOut(ss(6.7, INTRO_LEN - 0.1, t)));
    // nod down a touch when the cup comes up
    out.target.y += 0.02 * lift;
    out.blend = r;
    out.fov = -4 * (1 - r);
    out.neon = keys(t, NEON);
    out.screens = ss(7.6, 8.5, t);
    return out;
  }

  function stepSteam(time: number, amount: number) {
    const base = coffee.position;
    for (const p of steam) {
      const life = 3.4;
      const u = ((time / life + p.ph) % 1 + 1) % 1;
      const o = Math.sin(Math.PI * u) * 0.11 * amount;
      p.s.visible = o > 0.003;
      if (!p.s.visible) continue;
      (p.s.material as THREE.SpriteMaterial).opacity = o;
      const h = u * 0.24;
      p.s.position.set(
        base.x + Math.sin(time * p.sway + p.ph * 9) * 0.012 * (0.3 + u) + p.side * 0.01 * u,
        base.y + 0.01 + h,
        base.z + Math.cos(time * p.sway * 0.8 + p.ph * 7) * 0.01 * (0.3 + u),
      );
      const sc = 0.025 + u * 0.1;
      p.s.scale.set(sc, sc * 1.4, 1);
    }
  }

  placeCoffee();
  return {
    update,
    /** Show every intro part once so its shaders can be built ahead of time. */
    showAll(v: boolean) {
      kettle.visible = stream.visible = dark.visible = v;
      for (const p of steam) p.s.visible = v;
    },
    /** Re-seat the coffee after the cup's hover hop moved it. */
    sync() {
      cup.updateMatrixWorld();
      placeCoffee();
    },
  };
}
