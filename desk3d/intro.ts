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

// A Chemex: hourglass glass carafe with a wooden collar and leather tie,
// still holding the brew in its lower bulb. It pours from the channel in the rim.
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
  const brew = new THREE.MeshStandardMaterial({ color: "#3a1906", roughness: 0.14, envMapIntensity: 0.3 });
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
  const liquid = lathe(
    [
      [0, 0.004],
      [0.03, 0.005],
      [0.052, 0.014],
      [0.061, 0.032],
      [0.061, 0.05],
      [0.055, 0.06],
      [0, 0.06],
    ],
    brew,
  );
  const collar = lathe(
    [
      [0.04, 0.078],
      [0.0225, 0.107],
      [0.0235, 0.113],
      [0.043, 0.142],
    ],
    wood,
  );
  const tie = new THREE.Mesh(new THREE.TorusGeometry(0.0238, 0.0017, 8, 48), leather);
  tie.rotation.x = Math.PI / 2;
  tie.position.y = 0.11;
  const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.0012, 0.0012, 0.014, 8), leather);
  cord.position.set(0.012, 0.103, 0.021);
  const bead = new THREE.Mesh(new THREE.SphereGeometry(0.0046, 16, 12), wood);
  bead.position.set(0.012, 0.094, 0.022);
  const rimCurve = new THREE.CatmullRomCurve3([V(-0.05, 0.172, 0), V(-0.058, 0.188, 0), V(-0.064, 0.199, 0)]);
  const channel = new THREE.Mesh(new THREE.TubeGeometry(rimCurve, 12, 0.0042, 12), glass);
  const mouth = new THREE.Object3D();
  mouth.position.set(-0.065, 0.2, 0);
  chemex.add(liquid, body, collar, tie, cord, bead, channel, mouth);
  // A 6-cup Chemex dwarfs the mug, so it is shown a little smaller.
  const size = 0.78;
  chemex.scale.setScalar(size);
  return { kettle: chemex, tip: mouth.position.clone().multiplyScalar(size), liquid };
}

// The crema, wake and reflections use the same impact point as the falling jet.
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
        float grain=noise(swirl*55.);
        float n=noise(swirl*4.)+.4*noise(swirl*13.)+.14*grain;
        float foam=smoothstep(.82,1.08,r*.77+.51*n+flow*.27);
        vec3 base=mix(vec3(.024,.006,.002),vec3(.27,.068,.009),n*.56);
        vec3 c=mix(base,vec3(.81,.39,.095)*(.52+.48*grain),foam);
        float ripple=sin(d*39.-clock*21.+n*2.)*flow*exp(-d*1.4);
        c*=.93+.25*ripple;
        c*=1.-flow*.86*(1.-smoothstep(.05,.22,d));
        c+=vec3(.92,.62,.32)*pow(max(0.,ripple),4.)*.9;
        c+=vec3(.95,.76,.44)*smoothstep(.92,1.,r)*.6;
        c+=vec3(.54,.6,.75)*smoothstep(.90,.99,1.-abs(p.y-.59+ripple*.22+p.x*.2))*smoothstep(.1,.55,-p.x)*.4;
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
        float fade=sin(y*3.14159)*(.58+.4*sin(t*.8));
        gl_FragColor=vec4(vec3(1.,.93,.86),fog*fade*amount*.21);
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(0.087, 0.15), mat);
  mesh.renderOrder = 5;
  return mesh;
}

export function createIntro(scene: THREE.Scene, cup: THREE.Group, low: boolean) {
  const { kettle, tip, liquid } = makeChemex();
  const coffee = makeCoffee();
  const steam = [0, 2.1, 4.2].map(makeSteam);
  const key = new THREE.PointLight("#ffb45f", 0, 0.52, 1.65);
  const home = cup.position.clone();
  key.position.copy(home).add(V(-0.095, 0.14, -0.055));
  const streamMat = new THREE.MeshPhysicalMaterial({
    color: "#91410f",
    roughness: 0.115,
    clearcoat: 0.9,
    metalness: 0.12,
    envMapIntensity: 1.95,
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
  const out = { pos: V(0, 0, 0), target: V(0, 0, 0), blend: 1, fov: 0, neon: 1, screens: 1, dark: 0 };
  const uniforms = coffee.material.uniforms;

  function sync() {
    coffee.position.copy(cup.position);
    coffee.position.y += level;
    coffee.scale.setScalar(0.0319 + 0.052 * level);
  }

  function pour(t: number) {
    const enter = ease(0.62, 1.6, t) * (1 - ease(4.29, 5.24, t));
    const tilt = ease(1.13, 1.72, t) * (1 - ease(4.08, 4.54, t));
    kettle.visible = enter > 0;
    kettle.rotation.z = 1.02 * tilt - 0.05;
    liquid.scale.y = 1 - 0.62 * ease(1.6, 4.2, t);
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
      const lens = (29 + 6 * rise - 12 * overhead) * Math.min(1.55, fit);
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
