// Scroll-driven camera through the 3D desk.
// The page scroll is split into "holds" (the camera rests on a scene and its
// sub-steps advance) and "moves" (the camera travels to the next scene).
// The 3D world itself lives in /desk3d/world.js (built from /desk3d/world.ts)
// and is loaded on demand, so the content works even without WebGL.
import type { DeskData, DeskScene } from "./render";

type Region = { x: number; y: number; w: number; h: number };
type State = { i: number; t: number; raw: number; hold: number };
type Frame = { ia: number; ib: number; t: number; time: number; px: number; py: number; reduced: boolean };
interface World {
  resize(w: number, h: number, regions: Region[]): void;
  screenQuad(id: string): [number, number][] | null;
  measureScreen(idx: number, r: Region): { w: number; h: number } | null;
  hover(x: number, y: number): string | null;
  poke(x: number, y: number): string | null;
  draw(f: Frame): void;
  dispose(): void;
}
type WorldModule = {
  createWorld(
    canvas: HTMLCanvasElement,
    ids: string[],
    opts: { lowPower: boolean; goatSrc: string; onProgress?: (p: number) => void },
  ): Promise<World>;
};

const WORLD_URL = "/desk3d/world.js";

const TIPS: Record<string, string> = {
  about: "Framed photo · About me",
  experience: "Portrait monitor · Experience",
  projects: "Trophy · World Cup model",
  football: "Football · Football projects",
  "on-screen": "Curved monitor · More projects",
  keys: "Keyboard · click to type",
  plant: "ZZ plant · give it a shake",
  cup: "Coffee cup · refuel",
  neon: "Neon sign · click for a light show",
};

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const smooth = (a: number, b: number, v: number) => {
  const x = clamp((v - a) / (b - a), 0, 1);
  return x * x * (3 - 2 * x);
};
const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

function hasWebGL(): boolean {
  try {
    const c = document.createElement("canvas");
    return !!(c.getContext("webgl2") || c.getContext("webgl"));
  } catch {
    return false;
  }
}

function isLowPower(): boolean {
  const q = new URLSearchParams(location.search);
  if (q.has("lite")) return true;
  if (q.has("full")) return false;
  const nav = navigator as Navigator & { deviceMemory?: number; connection?: { saveData?: boolean } };
  if (nav.connection?.saveData) return true;
  if (nav.deviceMemory !== undefined && nav.deviceMemory <= 2) return true;
  if ((nav.hardwareConcurrency || 8) <= 2) return true;
  return false;
}

function init() {
  const root = document.getElementById("desk");
  const dataEl = document.getElementById("desk-data");
  if (!root || !dataEl) return;
  const html = document.documentElement;
  if (!hasWebGL()) {
    html.classList.remove("desk-js");
    return;
  }
  const data = JSON.parse(dataEl.textContent || "{}") as DeskData;
  const scenes = data.scenes;
  const ids = scenes.map((s) => s.id);
  const track = root.querySelector<HTMLElement>(".desk-track")!;
  const stage = root.querySelector<HTMLElement>(".desk-stage")!;
  const canvas = root.querySelector<HTMLCanvasElement>(".desk-canvas")!;
  const progress = root.querySelector<HTMLElement>(".desk-progress span");
  const hudNum = root.querySelector<HTMLElement>(".hud-num");
  const hudLabel = root.querySelector<HTMLElement>(".hud-label");
  const hudDots = Array.from(root.querySelectorAll<HTMLElement>("[data-hud]"));
  const tip = root.querySelector<HTMLElement>(".desk-tip");
  const loaderBar = root.querySelector<HTMLElement>(".loader-bar span");
  const panels = scenes.map((s) => root.querySelector<HTMLElement>(`.desk-panel[data-scene="${s.id}"]`));
  const navIds = new Set(Array.from(root.querySelectorAll<HTMLElement>("nav [data-goto]"), (el) => el.dataset.goto));
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
  const low = isLowPower();
  if (low) root.classList.add("is-lite");

  let world: World | null = null;
  let vw = 0;
  let vh = 0;
  let unit = 1;
  let starts: number[] = [];
  let total = 0;
  let screenMode: boolean[] = scenes.map(() => false);
  const lastStep: number[] = scenes.map(() => -1);
  let uTarget = 0;
  let uCur = 0;
  let px = 0;
  let py = 0;
  let pxT = 0;
  let pyT = 0;
  let lastHud = -1;
  let wakeUntil = 0;

  const compact = () => vw < 760 || vw / vh < 0.9;

  function region(scene: DeskScene, asCard: boolean): Region {
    const top = compact() ? 56 : 72;
    if (scene.kind === "hero") {
      const y = vh * (compact() ? 0.3 : 0.2);
      return { x: 0, y, w: vw, h: vh - y };
    }
    if (scene.kind === "contact") {
      if (compact()) return { x: 0, y: top, w: vw, h: vh * 0.45 - top };
      return { x: 0, y: top, w: vw * 0.55, h: vh - top };
    }
    if (scene.kind === "card" || asCard) {
      if (compact()) return { x: 8, y: top, w: vw - 16, h: vh * 0.5 - top };
      const cardW = Math.min(440, vw * 0.38);
      return { x: 24, y: top, w: vw - cardW - 80, h: vh - top - 24 };
    }
    return { x: 24, y: top + 8, w: vw - 48, h: vh - top - 40 };
  }

  function scrollUnits(): number {
    const top = track.getBoundingClientRect().top + window.scrollY;
    return clamp((window.scrollY - top) / unit, 0, total);
  }

  function layout() {
    vw = stage.clientWidth;
    vh = stage.clientHeight;
    unit = vh * 0.8;
    starts = [];
    let u = 0;
    scenes.forEach((s, i) => {
      starts.push(u);
      u += s.hold + (i < scenes.length - 1 ? 1 : 0);
    });
    total = u;
    track.style.height = `${total * unit + vh}px`;

    if (world) {
      // Measure each monitor with the screen framing, then decide if it's readable.
      world.resize(vw, vh, scenes.map((s) => region(s, false)));
      screenMode = scenes.map((s, i) => {
        if (s.kind !== "screen" || compact()) return false;
        const m = world!.measureScreen(i, region(s, false));
        return !!m && Math.min(m.w, m.h) >= 340;
      });
      world.resize(vw, vh, scenes.map((s, i) => region(s, s.kind === "screen" && !screenMode[i])));
    } else {
      screenMode = scenes.map(() => false);
    }
    scenes.forEach((s, i) => {
      const p = panels[i];
      if (!p || s.kind !== "screen") return;
      p.classList.toggle("is-card", !screenMode[i]);
      if (screenMode[i] && world) {
        const m = world.measureScreen(i, region(s, false))!;
        p.style.width = `${Math.round(m.w)}px`;
        p.style.height = `${Math.round(m.h)}px`;
      } else {
        p.style.width = "";
        p.style.height = "";
        p.style.transform = "";
      }
    });
    uTarget = scrollUnits();
    uCur = uTarget;
    wake();
  }

  function stateAt(u: number): State {
    for (let i = scenes.length - 1; i >= 0; i--) {
      if (u >= starts[i]) {
        const into = u - starts[i];
        const hold = scenes[i].hold;
        if (into <= hold || i === scenes.length - 1)
          return { i, t: 0, raw: 0, hold: hold > 0 ? clamp(into / hold, 0, 1) : 0 };
        const raw = clamp(into - hold, 0, 1);
        return { i, t: reduced.matches ? (raw < 0.5 ? 0 : 1) : ease(raw), raw, hold: 1 };
      }
    }
    return { i: 0, t: 0, raw: 0, hold: 0 };
  }

  // Homography that maps a w x h box onto the quad (CSS matrix3d).
  function quadMatrix(w: number, h: number, p: number[][]): string {
    const [[x0, y0], [x1, y1], [x2, y2], [x3, y3]] = p;
    const dx1 = x1 - x2, dx2 = x3 - x2, dx3 = x0 - x1 + x2 - x3;
    const dy1 = y1 - y2, dy2 = y3 - y2, dy3 = y0 - y1 + y2 - y3;
    const den = dx1 * dy2 - dx2 * dy1;
    const g = (dx3 * dy2 - dx2 * dy3) / den;
    const hh = (dx1 * dy3 - dx3 * dy1) / den;
    const a = (x1 - x0 + g * x1) / w, b = (x3 - x0 + hh * x3) / h;
    const d = (y1 - y0 + g * y1) / w, e = (y3 - y0 + hh * y3) / h;
    const gw = g / w, hw = hh / h;
    return `matrix3d(${a},${d},0,${gw},${b},${e},0,${hw},0,0,1,0,${x0},${y0},0,1)`;
  }

  function setStep(idx: number, step: number) {
    if (lastStep[idx] === step) return;
    lastStep[idx] = step;
    const p = panels[idx];
    if (!p) return;
    p.querySelectorAll<HTMLElement>("[data-step]").forEach((el) =>
      el.classList.toggle("is-active", Number(el.dataset.step) === step),
    );
    p.querySelectorAll<HTMLElement>("[data-goto-step]").forEach((el) => {
      const on = Number(el.dataset.gotoStep) === step;
      el.classList.toggle("is-active", on);
      el.setAttribute("aria-selected", String(on));
    });
    const body = p.querySelector<HTMLElement>(".desk-window-body");
    const active = p.querySelector<HTMLElement>(`.xp-job[data-step="${step}"]`);
    if (body && active) {
      const target = active.offsetTop - body.clientHeight * 0.18;
      body.scrollTo({ top: Math.max(0, target), behavior: reduced.matches ? "auto" : "smooth" });
    }
  }

  function render(time: number) {
    const st = stateAt(uCur);
    const ia = st.i;
    const ib = Math.min(st.i + 1, scenes.length - 1);

    if (world) {
      world.draw({ ia, ib, t: st.t, time, px, py, reduced: reduced.matches });
    }

    scenes.forEach((s, idx) => {
      const p = panels[idx];
      if (!p) return;
      let vis = 0;
      if (idx === ia) vis = st.raw === 0 ? 1 : 1 - smooth(0.0, 0.28, st.raw);
      if (idx === ib && ib !== ia && st.raw > 0) vis = Math.max(vis, smooth(0.72, 1, st.raw));
      if (reduced.matches) vis = vis > 0.5 ? 1 : 0;
      p.style.opacity = String(vis);
      p.style.visibility = vis > 0.02 ? "visible" : "hidden";
      p.toggleAttribute("inert", vis < 0.5);
      p.classList.toggle("is-on", vis > 0.5);

      if (s.kind === "screen" && screenMode[idx] && world && vis > 0) {
        const q = world.screenQuad(s.id);
        if (q) p.style.transform = quadMatrix(p.offsetWidth, p.offsetHeight, q);
      } else if (s.kind === "card" || (s.kind === "screen" && !screenMode[idx])) {
        const off = (1 - vis) * 24;
        p.style.transform = compact() ? `translate3d(0,${off}px,0)` : `translate3d(${off}px,-50%,0)`;
      }

      if (s.steps > 1) {
        let step = 0;
        if (idx === ia && st.raw === 0) step = Math.min(s.steps - 1, Math.floor(st.hold * s.steps));
        else if (idx === ia) step = s.steps - 1;
        setStep(idx, step);
      } else setStep(idx, 0);
    });

    if (progress) progress.style.transform = `scaleX(${total ? uCur / total : 0})`;

    const here = st.raw > 0.5 ? ib : ia;
    if (here !== lastHud) {
      lastHud = here;
      if (hudNum) hudNum.textContent = String(here + 1).padStart(2, "0");
      if (hudLabel) hudLabel.textContent = scenes[here].label;
      hudDots.forEach((d, i) => {
        d.classList.toggle("is-done", i < here);
        d.classList.toggle("is-on", i === here);
      });
      let k = here;
      while (k > 0 && !navIds.has(scenes[k].id)) k--;
      root!.querySelectorAll<HTMLElement>("[data-goto]").forEach((el) => {
        el.classList.toggle("is-active", el.dataset.goto === scenes[k].id);
      });
      root!.dataset.stop = scenes[here].id;
    }
  }

  // One loop for everything. In lite mode it sleeps when nothing moves.
  let running = false;
  let lastT = 0;
  function wake(ms = 1500) {
    wakeUntil = Math.max(wakeUntil, performance.now() + ms);
    if (!running) {
      running = true;
      lastT = performance.now();
      requestAnimationFrame(loop);
    }
  }
  function loop(now: number) {
    const dt = Math.min(0.1, Math.max(0, (now - lastT) / 1000));
    lastT = now;
    const k = reduced.matches ? 1 : 1 - Math.exp(-dt * 7);
    uCur += (uTarget - uCur) * k;
    if (Math.abs(uTarget - uCur) < 0.0004) uCur = uTarget;
    const kp = 1 - Math.exp(-dt * 4);
    px += (pxT - px) * kp;
    py += (pyT - py) * kp;
    render(now / 1000);
    const moving = uCur !== uTarget || Math.abs(pxT - px) + Math.abs(pyT - py) > 0.002;
    const keepGoing = !document.hidden && (moving || now < wakeUntil || (!low && !reduced.matches && !!world));
    if (keepGoing) requestAnimationFrame(loop);
    else running = false;
  }

  function scrollToScene(idx: number, step = 0, smoothScroll = true) {
    const s = scenes[idx];
    const top = track.getBoundingClientRect().top + window.scrollY;
    const within = s.steps > 1 ? ((step + 0.5) / s.steps) * s.hold : s.hold * 0.4;
    window.scrollTo({
      top: top + (starts[idx] + within) * unit,
      behavior: smoothScroll && !reduced.matches ? "smooth" : "auto",
    });
  }

  root.addEventListener("click", (ev) => {
    const target = ev.target as HTMLElement;
    const go = target.closest<HTMLElement>("[data-goto]");
    if (go) {
      const idx = ids.indexOf(go.dataset.goto || "");
      if (idx >= 0) {
        ev.preventDefault();
        scrollToScene(idx);
        history.replaceState(null, "", idx === 0 ? location.pathname : `#${scenes[idx].id}`);
      }
      return;
    }
    const stepBtn = target.closest<HTMLElement>("[data-goto-step]");
    if (stepBtn) {
      const panel = stepBtn.closest<HTMLElement>(".desk-panel");
      const idx = ids.indexOf(panel?.dataset.scene || "");
      if (idx >= 0) scrollToScene(idx, Number(stepBtn.dataset.gotoStep));
    }
  });

  // Pointing at things on the desk.
  const onDesk = (el: EventTarget | null) =>
    el instanceof Element && !el.closest(".desk-panel, .desk-nav, .desk-hud, a, button");
  const stageXY = (ev: PointerEvent | MouseEvent) => {
    const r = stage.getBoundingClientRect();
    return [ev.clientX - r.left, ev.clientY - r.top] as const;
  };
  function hideTip() {
    tip?.classList.remove("is-on");
    stage.style.cursor = "";
  }
  stage.addEventListener("pointermove", (ev) => {
    pxT = clamp((ev.clientX / vw) * 2 - 1, -1, 1);
    pyT = clamp((ev.clientY / vh) * 2 - 1, -1, 1);
    wake(600);
    if (!world || ev.pointerType !== "mouse" || !onDesk(ev.target)) return hideTip();
    const [x, y] = stageXY(ev);
    const id = world.hover(x, y);
    if (id && TIPS[id] && tip) {
      tip.textContent = TIPS[id];
      tip.style.transform = `translate3d(${Math.round(x + 16)}px,${Math.round(y + 18)}px,0)`;
      tip.classList.add("is-on");
      stage.style.cursor = "pointer";
    } else hideTip();
  });
  stage.addEventListener("pointerleave", () => {
    pxT = 0;
    pyT = 0;
    hideTip();
  });
  stage.addEventListener("click", (ev) => {
    if (!world || !onDesk(ev.target)) return;
    const [x, y] = stageXY(ev);
    const id = world.poke(x, y);
    wake(4500);
    if (!id) return;
    const idx = ids.indexOf(id);
    if (idx >= 0 && idx !== stateAt(uCur).i) scrollToScene(idx);
  });

  const onScroll = () => {
    uTarget = scrollUnits();
    wake();
  };
  window.addEventListener("scroll", onScroll, { passive: true });
  let lastW = 0;
  let lastH = 0;
  const onResize = () => {
    if (stage.clientWidth === lastW && Math.abs(stage.clientHeight - lastH) < 120) return;
    lastW = stage.clientWidth;
    lastH = stage.clientHeight;
    layout();
  };
  window.addEventListener("resize", onResize);
  reduced.addEventListener("change", () => wake());
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) wake();
  });

  lastW = stage.clientWidth;
  lastH = stage.clientHeight;
  layout();
  root.classList.add("is-ready");

  const goHash = (smoothJump: boolean) => {
    stage.scrollTop = 0;
    stage.scrollLeft = 0;
    const hash = location.hash.slice(1);
    const start = ids.indexOf(hash);
    if (start >= 0) scrollToScene(start, 0, smoothJump);
  };
  window.addEventListener("hashchange", () => goHash(true));
  if (location.hash.length > 1) goHash(false);

  // Load the 3D world.
  (async () => {
    try {
      const mod = (await import(/* @vite-ignore */ WORLD_URL)) as WorldModule;
      const w = await mod.createWorld(canvas, ids, {
        lowPower: low,
        goatSrc: "/desk/goat.webp",
        onProgress: (p) => {
          if (loaderBar) loaderBar.style.transform = `scaleX(${p})`;
        },
      });
      world = w;
      layout();
      root.classList.add("is-3d");
      wake();
    } catch (err) {
      console.error("Desk 3D failed to load", err);
      root.classList.add("is-3d", "is-flat");
    }
  })();
}

if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
else init();
