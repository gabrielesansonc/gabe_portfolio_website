import * as THREE from "three";
import { canvasTex, rnd } from "./textures";
import { INTRO_LEN, INTRO_UI_AT } from "../src/desk/timing";

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const ease = (a: number, b: number, t: number) => THREE.MathUtils.smoothstep(t, a, b);
const tau = Math.PI * 2;

function lathe(points: number[][], material: THREE.Material) {
  const profile = points.map(([x, y]) => new THREE.Vector2(x, y));
  const m = new THREE.Mesh(new THREE.LatheGeometry(profile, 96), material);
  m.castShadow = m.receiveShadow = true;
  return m;
}

// Profile includes a foot ring, a rolled lip and the entire inside of the cup.
// UV height follows the porcelain, so the print doesn't stretch over the foot.
export function makeMug() {
  const cup = new THREE.Group();
  const glaze = new THREE.MeshPhysicalMaterial({
    color: "#fff5df",
    roughness: 0.27,
    clearcoat: 0.65,
    clearcoatRoughness: 0.15,
  });
  const cobalt = glaze.clone();
  cobalt.color.set("#123877");
  const ink = glaze.clone();
  ink.color.set("#ffffff");
  ink.map = canvasTex(2048, 640, (g, w, h) => {
    const grad = g.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, "#173766");
    grad.addColorStop(0.68, "#235397");
    grad.addColorStop(1, "#0a214b");
    g.fillStyle = grad;
    g.fillRect(0, 0, w, h);
    for (let i = 0; i < 6500; i++) {
      g.fillStyle = i % 3 ? "rgba(4,17,39,.22)" : "rgba(233,244,255,.21)";
      g.beginPath();
      g.arc(rnd() * w, rnd() * h, 0.5 + rnd() * 2.4, 0, tau);
      g.fill();
    }
    // Gold contour lines wrap continuously around the handle.
    g.strokeStyle = "#efb755";
    g.lineWidth = 3;
    for (let j = 0; j < 9; j++) {
      g.beginPath();
      for (let x = 0; x <= w; x += 4) {
        const a = (x / w) * tau;
        g.lineTo(x, 432 + j * 12 + Math.cos(3 * a + j * 0.11) * 30 + Math.cos(5 * a) * 10);
      }
      g.stroke();
    }
    g.fillStyle = "#fff1d4";
    g.textAlign = "center";
    g.font = '800 178px "Gabarito Variable",sans-serif';
    for (const x of [0, w / 2, w]) g.fillText("GS", x, 343);
    g.fillStyle = "#eebf6e";
    g.fillRect(0, 40, w, 10);
  });
  const body = lathe(
    [
      [0, 0.001],
      [0.026, 0.001],
      [0.027, 0],
      [0.029, 0],
      [0.03, 0.002],
      [0.03, 0.004],
      [0.032, 0.005],
      [0.034, 0.007],
      [0.035, 0.011],
      [0.036, 0.016],
      [0.038, 0.043],
      [0.039, 0.059],
      [0.039, 0.067],
      [0.0389, 0.069],
    ],
    ink,
  );
  const { position, uv } = body.geometry.attributes;
  for (let i = 0; i < uv.count; i++) uv.setY(i, position.getY(i) / 0.069);
  const inside = lathe(
    [
      [0.0389, 0.069],
      [0.0386, 0.07],
      [0.0378, 0.0708],
      [0.0368, 0.071],
      [0.0359, 0.0706],
      [0.0353, 0.0698],
      [0.035, 0.068],
      [0.034, 0.04],
      [0.032, 0.017],
      [0.03, 0.012],
      [0.027, 0.009],
      [0.022, 0.008],
      [0, 0.008],
    ],
    glaze,
  );
  const handle = new THREE.CatmullRomCurve3([
    V(-0.036, 0.055, 0),
    V(-0.054, 0.058, 0),
    V(-0.063, 0.05, 0),
    V(-0.062, 0.035, 0),
    V(-0.053, 0.023, 0),
    V(-0.035, 0.016, 0),
  ]);
  const loop = new THREE.Mesh(new THREE.TubeGeometry(handle, 52, 0.0056, 16), cobalt);
  loop.castShadow = true;
  cup.add(body, inside, loop);
  return cup;
}

// Outer radius of the glass at height y, read off its outline.
function rimAt(outline: THREE.Vector2[], y: number) {
  for (let i = 1; i < outline.length; i++) {
    const a = outline[i - 1],
      b = outline[i];
    if ((a.y - y) * (b.y - y) <= 0 && a.y !== b.y) return a.x + ((b.x - a.x) * (y - a.y)) / (b.y - a.y);
  }
  return 0;
}

// A Chemex: hourglass glass carafe with a wooden collar and leather tie,
// full of black coffee. It pours from the channel in the rim.
function makeChemex() {
  const chemex = new THREE.Group();
  // Real clear glass: light passes through and bends (transmission with a
  // thin wall), the edges catch the room and the highlights stay sharp.
  const glass = new THREE.MeshPhysicalMaterial({
    color: "#ffffff",
    metalness: 0,
    roughness: 0.03,
    transmission: 1,
    thickness: 0.006,
    ior: 1.47,
    attenuationColor: new THREE.Color("#e6f4ef"),
    attenuationDistance: 0.12,
    specularIntensity: 1,
    clearcoat: 1,
    clearcoatRoughness: 0.02,
    envMapIntensity: 4,
  });
  const wood = new THREE.MeshStandardMaterial({ color: "#7a4520", roughness: 0.7, side: THREE.DoubleSide });
  const leather = new THREE.MeshStandardMaterial({ color: "#5a3119", roughness: 0.78 });
  // Black coffee. The brew fills the whole inside of the glass, and a plane
  // that stays level in the world cuts it, so the surface stays flat as the
  // Chemex tilts and runs up the cone to the spout. Inside faces seen through
  // the cut are shaded as that flat, glossy surface.
  const plane = { value: new THREE.Vector4(0, 1, 0, 0.104) };
  const brew = new THREE.MeshStandardMaterial({ color: "#0d0603", roughness: 0.06, envMapIntensity: 1.6, side: THREE.DoubleSide });
  brew.onBeforeCompile = (sh) => {
    sh.uniforms.liquidPlane = plane;
    sh.vertexShader = sh.vertexShader.replace("void main() {", "varying vec3 vLiquid;\nvoid main() {\nvLiquid = position;");
    sh.fragmentShader = sh.fragmentShader
      .replace(
        "void main() {",
        "uniform vec4 liquidPlane;\nvarying vec3 vLiquid;\nvoid main() {\nfloat liquidDepth = liquidPlane.w - dot(vLiquid, liquidPlane.xyz);\nif (liquidDepth < 0.0) discard;",
      )
      .replace(
        "#include <normal_fragment_maps>",
        "#include <normal_fragment_maps>\nif (!gl_FrontFacing) normal = normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz);",
      )
      .replace(
        "#include <color_fragment>",
        // A thin dark-amber line where the coffee meets the glass at its surface.
        "#include <color_fragment>\nif (gl_FrontFacing) diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.16, 0.055, 0.012), 0.8 * (1.0 - smoothstep(0.0005, 0.0026, liquidDepth)));",
      )
      // The room mirrored in the surface comes back dimmer and warmer, as it
      // does off a cup of black coffee.
      .replace("#include <opaque_fragment>", "if (!gl_FrontFacing) outgoingLight *= vec3(0.3, 0.2, 0.13);\n#include <opaque_fragment>");
  };
  brew.customProgramCacheKey = () => "chemex-brew";
  // Smooth outer silhouette, then the same curve 2.5 mm inside, so the wall
  // has real thickness and its edges read as glass.
  const outline = new THREE.SplineCurve(
    [
      [0.0, 0.0],
      [0.03, 0.002],
      [0.055, 0.012],
      [0.066, 0.032],
      [0.066, 0.05],
      [0.058, 0.072],
      [0.04, 0.092],
      [0.02, 0.108],
      [0.022, 0.116],
      [0.05, 0.17],
      [0.058, 0.192],
      [0.061, 0.198],
    ].map(([x, y]) => new THREE.Vector2(x, y)),
  ).getPoints(90);
  const wall = 0.0025;
  const inner = outline
    .slice(1)
    .map((pt) => new THREE.Vector2(Math.max(0, pt.x - wall), Math.max(wall, pt.y)))
    .reverse();
  const shell = [...outline, ...inner, new THREE.Vector2(0, wall)].map((v) => [v.x, v.y]);
  const body = lathe(shell, glass);
  body.castShadow = false;
  // The coffee hugs the inside of the glass, from the floor to the rim.
  const skin = wall + 0.0004;
  const brewProfile = outline.filter((pt) => pt.y > skin + 0.002 && pt.y < 0.196).map((pt) => [pt.x - skin, pt.y]);
  const liquid = lathe([[0, skin], [0.028, skin + 0.0015], ...brewProfile, [0, 0.196]], brew);
  liquid.castShadow = false;
  // The wooden collar hugs the glass around the waist and flares a little at its ends.
  const collarProfile: number[][] = [];
  for (let i = 0; i <= 24; i++) {
    const y = 0.087 + (0.05 * i) / 24;
    const end = Math.max(0, Math.abs(i - 12) - 8) / 4;
    collarProfile.push([rimAt(outline, y) + 0.0012 + 0.0028 * end * end, y]);
  }
  const collar = lathe(collarProfile, wood);
  const tie = new THREE.Mesh(new THREE.TorusGeometry(0.0238, 0.0017, 8, 48), leather);
  tie.rotation.x = Math.PI / 2;
  tie.position.y = 0.11;
  // The bead hangs from the knot in front of the lower half of the collar.
  const bead = new THREE.Mesh(new THREE.SphereGeometry(0.0046, 16, 12), wood);
  bead.position.set(0.004, 0.0955, rimAt(outline, 0.0955) + 0.0062);
  const knot = V(0.004, 0.109, 0.0246);
  const drop = bead.position.clone().add(V(0, 0.004, 0)).sub(knot);
  const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.0011, 0.0011, drop.length(), 8), leather);
  cord.position.copy(knot).addScaledVector(drop, 0.5);
  cord.quaternion.setFromUnitVectors(V(0, 1, 0), drop.normalize());
  const rimCurve = new THREE.CatmullRomCurve3([V(-0.05, 0.172, 0), V(-0.058, 0.188, 0), V(-0.064, 0.199, 0)]);
  const channel = new THREE.Mesh(new THREE.TubeGeometry(rimCurve, 12, 0.0042, 12), glass);
  const mouth = new THREE.Object3D();
  mouth.position.set(-0.065, 0.2, 0);
  chemex.add(liquid, body, collar, tie, cord, bead, channel, mouth);
  // A 6-cup Chemex dwarfs the mug, so it is shown a little smaller.
  const size = 0.78;
  chemex.scale.setScalar(size);
  // Volume below a level line at any tilt: the inside cut into columns
  // across the tilt plane, each weighted by its depth front to back.
  const cells: number[] = [];
  for (let j = 0; j < 60; j++) {
    const y = skin + ((0.196 - skin) * (j + 0.5)) / 60;
    const r = rimAt(outline, y) - skin;
    for (let i = 0; i < 40 && r > 0; i++) {
      const x = -r + (2 * r * (i + 0.5)) / 40;
      cells.push(x, y, 2 * Math.sqrt(Math.max(0, r * r - x * x)) * r);
    }
  }
  let total = 0;
  for (let k = 2; k < cells.length; k += 3) total += cells[k];
  const below = (s: number, c: number, h: number) => {
    let v = 0;
    for (let k = 0; k < cells.length; k += 3) if (cells[k] * s + cells[k + 1] * c < h) v += cells[k + 2];
    return v / total;
  };
  const brim = mouth.position.clone().add(V(0.0015, -0.004, 0));
  return {
    kettle: chemex,
    tip: mouth.position.clone().multiplyScalar(size),
    full: below(0, 1, 0.104),
    // The share of the brew that stays in at this tilt: the rest runs out of the spout.
    holds(tilt: number) {
      const s = Math.sin(tilt),
        c = Math.cos(tilt);
      return below(s, c, brim.x * s + brim.y * c);
    },
    // Puts the surface where this share of the brew settles at this tilt.
    settle(tilt: number, share: number) {
      const s = Math.sin(tilt),
        c = Math.cos(tilt);
      let lo = -0.08,
        hi = 0.22;
      for (let i = 0; i < 16; i++) {
        const mid = (lo + hi) / 2;
        if (below(s, c, mid) < share) lo = mid;
        else hi = mid;
      }
      plane.value.set(s, c, 0, (lo + hi) / 2);
    },
  };
}

// The wake, ripples and reflections use the same impact point as the falling jet.
function makeCoffee() {
  const material = new THREE.ShaderMaterial({
    uniforms: { clock: { value: 0 }, flow: { value: 0 }, impact: { value: new THREE.Vector2() } },
    vertexShader: `
      varying vec2 p;
      void main(){
        p = position.xy;
        gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader: `
      varying vec2 p;
      uniform float clock,flow;
      uniform vec2 impact;
      float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
      float noise(vec2 p){
        vec2 i=floor(p), f=fract(p);
        f=f*f*(3.-2.*f);
        return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),
                   mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);
      }
      void main(){
        vec2 dp=p-impact;
        float r=length(p), d=length(dp);
        float a=2.6*r+clock*.52;
        vec2 swirl=mat2(cos(a),sin(a),-sin(a),cos(a))*p;
        float n=noise(swirl*4.)+.4*noise(swirl*13.);
        float ripple=sin(d*39.-clock*21.+n*2.)*flow*exp(-d*1.4);
        // Black coffee: an almost black body that only shows what it reflects.
        vec3 c=vec3(.0085,.0036,.0016)*(.8+.35*n);
        // The room and the lamp, mirrored in the surface and broken by the ripples.
        float sky=1.-smoothstep(0.,.95,length(p-vec2(-.25,.42)+ripple*.05));
        c+=vec3(.035,.026,.02)*sky;
        c+=vec3(.42,.36,.3)*smoothstep(.9,.99,1.-abs(p.y-.59+ripple*.05+p.x*.2))*smoothstep(.1,.55,-p.x)*.4;
        c+=vec3(.5,.36,.22)*pow(max(0.,ripple),4.)*.3;
        // Where the stream lands the coffee churns into tiny dark bubbles.
        float churn=flow*(1.-smoothstep(.03,.17,d));
        c=mix(c,vec3(.05,.022,.009)*(.5+noise(swirl*42.)),churn*.55);
        // A thin dark-amber edge where it climbs the porcelain.
        c+=vec3(.15,.055,.014)*smoothstep(.94,1.,r);
        gl_FragColor=vec4(c,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const coffee = new THREE.Mesh(new THREE.CircleGeometry(1, 96), material);
  coffee.rotation.x = -Math.PI / 2;
  return coffee;
}

// Three translucent ribbons with independent twisting, taper and dissipation.
function makeSteam(phase: number) {
  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: { clock: { value: 0 }, amount: { value: 0 }, phase: { value: phase } },
    vertexShader: `
      varying vec2 v;
      void main(){
        v=uv;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader: `
      varying vec2 v;
      uniform float clock,amount,phase;
      void main(){
        float y=v.y, t=y*8.-clock*1.75+phase;
        float x=v.x-.5+(.04+y*.14)*sin(t)+.043*sin(2.1*t+phase);
        float width=.04+.11*y+.021*sin(t*1.3);
        float fog=exp(-x*x/(width*width));
        float fade=sin(y*3.14159)*(.58+.4*sin(t*.8))*smoothstep(.04,.3,y);
        gl_FragColor=vec4(vec3(1.,.93,.86),fog*fade*amount*.21);
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(0.087, 0.15), mat);
  mesh.renderOrder = 5;
  return mesh;
}

// Chemex tilt in radians: at rest, as the coffee reaches the spout, at the end of the pour.
const START = -0.05,
  FIRST = 0.88,
  LAST = 1.0;

export function createIntro(scene: THREE.Scene, cup: THREE.Group, low: boolean) {
  const { kettle, tip, full, holds, settle } = makeChemex();
  const coffee = makeCoffee();
  const steam = [0, 2.1, 4.2].map(makeSteam);
  const key = new THREE.PointLight("#ffb45f", 0, 0.52, 1.65);
  const home = cup.position.clone();
  key.position.copy(home).add(V(-0.095, 0.14, -0.055));
  // The same black coffee in the air: dark and glossy, with a thin amber
  // edge where the light gets through the jet.
  const streamMat = new THREE.MeshPhysicalMaterial({
    color: "#120603",
    roughness: 0.1,
    clearcoat: 0.6,
    clearcoatRoughness: 0.08,
    sheen: 1,
    sheenColor: new THREE.Color("#5a2208"),
    sheenRoughness: 0.4,
    envMapIntensity: 0.7,
  });
  // A mutable tube, sampled at equal intervals of flight time. A free jet
  // narrows as it accelerates. The last bit of liquid falls off the spout.
  const rings = 32,
    sides = 12;
  const geo = new THREE.CylinderGeometry(1, 1, 1, sides, rings, true);
  const vertices = geo.attributes.position as THREE.BufferAttribute;
  vertices.setUsage(THREE.DynamicDrawUsage);
  const stream = new THREE.Mesh(geo, streamMat);
  stream.frustumCulled = false;
  const drops = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 8, 6), streamMat, low ? 9 : 22);
  drops.frustumCulled = false;
  const matrix = new THREE.Matrix4();
  const transient = new THREE.Group();
  transient.position.copy(home);
  transient.add(kettle, stream, drops);
  // The warm light stays in the scene at zero brightness after the opening.
  // Removing it would change the light count and rebuild every shader at the reveal.
  key.position.add(home);
  scene.add(transient, key, coffee, ...steam);
  let level = 0.058;
  const end = V(0, 0, 0);
  const head = V(0, 0, 0);
  const out = { pos: V(0, 0, 0), target: V(0, 0, 0), blend: 1, fov: 0, neon: 1, screens: 1, dark: 0, focusPad: 0 };
  const wideAim = V(0, 0, 0);
  const widePos = V(0, 0, 0);
  const uniforms = coffee.material.uniforms;

  function sync() {
    coffee.position.copy(cup.position);
    coffee.position.y += level;
    coffee.scale.setScalar(0.0319 + 0.052 * level);
  }

  function pour(t: number) {
    const enter = ease(0.62, 1.6, t) * (1 - ease(4.29, 5.24, t));
    // Tipped until the coffee reaches the spout as the stream starts, then
    // a little further as it drains, so it keeps running, then set upright.
    const lean = (t: number) => START + (FIRST - START) * ease(1.13, 1.62, t) + (LAST - FIRST) * THREE.MathUtils.clamp((t - 1.62) / 2.44, 0, 1);
    const tilt = START + (lean(t) - START) * (1 - ease(4.08, 4.54, t));
    kettle.visible = enter > 0;
    kettle.rotation.z = tilt;
    // Whatever rises past the spout has poured out; the rest settles level.
    settle(tilt, Math.min(full, holds(lean(Math.min(t, 4.06)))));
    head.set(0.012 + 0.006 * Math.sin(t * 4), 0.151 + 0.012 * Math.sin(t * 2), 0.004 * Math.cos(t * 3));
    head.x += 0.25 * (1 - enter);
    head.y += 0.15 * (1 - enter);
    kettle.position.copy(tip).applyQuaternion(kettle.quaternion).negate().add(head);
    const flight = Math.sqrt((2 * (head.y - level)) / 9.81);
    const flow = ease(1.59, 1.8, t) * (1 - ease(4.0, 4.19, t));
    const wake = ease(1.73, 1.95, t) * (1 - ease(4.2, 5.35, t));
    const from = Math.min(flight, Math.max(0, t - 4.18));
    const to = Math.min(flight, Math.max(0, t - 1.59));
    stream.visible = to > from;
    drops.visible = wake > 0.08;
    end.set(head.x - 0.096 * flight, level, head.z);
    if (stream.visible) {
      for (let j = 0; j <= rings; j++) {
        const u = j / rings;
        const age = from + (to - from) * u;
        const radius = ((0.001 + 0.003 * flow) / Math.sqrt(1 + age * 14)) * (1 + 0.075 * Math.sin(age * 138 - t * 41));
        for (let i = 0; i <= sides; i++) {
          const a = (tau * i) / sides;
          vertices.setXYZ(
            j * (sides + 1) + i,
            head.x + 0.002 - 0.105 * age + radius * Math.sin(a),
            head.y + 0.003 * (1 - u) - 4.905 * age * age - 0.0008 * u,
            head.z + radius * Math.cos(a),
          );
        }
      }
      vertices.needsUpdate = true;
      geo.computeVertexNormals();
    }
    if (drops.visible) {
      for (let i = 0; i < drops.count; i++) {
        const u = (t * (4 + (i % 3)) + i * 0.617) % 1;
        const r = u * (0.009 + 0.003 * (i % 6));
        const size = (0.0004 + 0.00018 * (i % 5)) * Math.sin(u * Math.PI) * wake;
        matrix.makeScale(size, size * (1 + Math.abs(u - 0.5)), size);
        matrix.setPosition(end.x + Math.sin(i * 2.4) * r, level + (0.008 + 0.003 * (i % 3)) * 4 * u * (1 - u) * wake, end.z + Math.cos(i * 2.4) * r);
        drops.setMatrixAt(i, matrix);
      }
      drops.instanceMatrix.needsUpdate = true;
    }
    uniforms.flow.value = wake;
    if (t < 4.31) uniforms.impact.value.set(end.x, -end.z).divideScalar(coffee.scale.x);
  }

  function update(t: number, time: number, reduced: boolean, scrollPos: THREE.Vector3, scrollTarget: THREE.Vector3, aspect: number, baseFov: number) {
    const on = t < INTRO_LEN;
    const reveal = reduced ? Number(t >= INTRO_UI_AT) : ease(5.65, INTRO_LEN, t);
    const clock = on ? t : time;
    level = 0.008 + 0.05 * ease(1.72, 4.32, t);
    sync();
    coffee.visible = level > 0.0081;
    uniforms.clock.value = clock;
    transient.visible = on;
    if (on) {
      key.intensity = 0.097 * ease(0, 1, t) * (1 - reveal);
      pour(t);
    } else {
      key.intensity = 0;
      uniforms.flow.value = 0;
    }
    out.blend = reveal;
    out.dark = 0.86 * (1 - ease(0, 1, t));
    out.neon = ease(6.4, 7.55, t);
    out.screens = ease(6.7, 7.55, t);
    out.fov = 0;
    if (on) {
      const rise = reduced ? 1 : ease(0.05, 2.1, t);
      const overhead = reduced ? 0 : ease(2.05, 5.8, t);
      const arc = reduced ? 0.44 : ease(0.1, 5.9, t);
      const theta = -0.53 + 0.93 * arc;
      const radius = 0.158 + 0.122 * rise - 0.18 * overhead;
      const fit = Math.max(1, (0.91 - 0.24 * rise + 0.13 * overhead) / aspect);
      const height = 0.047 + 0.142 * rise + 0.048 * overhead;
      const aim = 0.031 + 0.052 * rise - 0.027 * overhead;
      // Keep the pour centered on portrait screens. Start at the maker's
      // mark, crane over the crema, then accelerate out to the room.
      out.target.copy(home);
      out.target.y += aim;
      out.target.x += 0.014 * rise * (1 - overhead) - 0.008 * (1 - rise);
      out.pos
        .set(Math.sin(theta) * radius, height - aim, Math.cos(theta) * radius)
        .multiplyScalar(fit)
        .add(out.target);
      let lens = (29 + 6 * rise - 12 * overhead) * Math.min(1.55, fit);
      // On wide screens the close shot crops the tipped Chemex to a wooden
      // collar over a black ball. While it pours, step back and frame the
      // whole carafe, its glass and the coffee draining in it, with the
      // stream and the mug. Portrait screens keep their shot.
      const wide = reduced ? 0 : THREE.MathUtils.clamp((aspect - 0.8) / 0.4, 0, 1);
      const show = wide * ease(0.75, 1.55, t) * (1 - ease(4.05, 4.95, t));
      out.focusPad = 0;
      if (show > 0) {
        const view = -0.36 + 0.36 * ease(0.1, 5.9, t);
        wideAim.copy(home).add(V(0.07, 0.118, 0));
        widePos.set(Math.sin(view) * 0.43, 0.155, Math.cos(view) * 0.43).add(wideAim);
        out.target.lerp(wideAim, show);
        out.pos.lerp(widePos, show);
        lens += (33 - lens) * show;
        out.focusPad = 0.09 * show;
      }
      out.fov = (lens - baseFov) * (1 - reveal);
      const move = reveal * (0.5 + 0.5 * reveal);
      out.pos.lerp(scrollPos, move);
      out.pos.y += Math.sin(Math.PI * reveal) * 0.175;
      out.target.lerp(scrollTarget, move);
    }
    steam.forEach((s, i) => {
      s.visible = !reduced && t > 1.84;
      if (!s.visible) return;
      s.material.uniforms.clock.value = clock;
      s.material.uniforms.amount.value = ease(1.84, 3.75, t) * (1 - 0.54 * reveal);
      s.position.copy(coffee.position);
      s.position.x += (i - 1) * 0.013;
      s.position.y += 0.075;
      s.rotation.y = on ? -0.53 + 0.93 * ease(0.1, 5.9, t) : 0;
    });
    return out;
  }

  return {
    update,
    sync,
    showAll(v: boolean) {
      kettle.visible = stream.visible = drops.visible = transient.visible = v;
      for (const s of steam) s.visible = v;
    },
  };
}
