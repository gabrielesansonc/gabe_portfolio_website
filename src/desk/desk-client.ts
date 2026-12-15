// Scroll-driven camera over the desk photos.
// The page scroll is split into "holds" (camera rests on a scene, sub-steps
// advance) and "moves" (camera travels to the next scene).
import type { DeskData, DeskScene, ImgId, Rect } from "./render";

type Cam = { s: number; cx: number; cy: number; fx: number; fy: number };
type Region = { x: number; y: number; w: number; h: number };
type State = { i: number; t: number; raw: number; hold: number };

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const smooth = (a: number, b: number, v: number) => {
  const x = clamp((v - a) / (b - a), 0, 1);
  return x * x * (3 - 2 * x);
};
const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

function init() {
  const root = document.getElementById("desk");
  const dataEl = document.getElementById("desk-data");
  if (!root || !dataEl) return;
  const data = JSON.parse(dataEl.textContent || "{}") as DeskData;
  const scenes = data.scenes;
  const track = root.querySelector<HTMLElement>(".desk-track")!;
  const stage = root.querySelector<HTMLElement>(".desk-stage")!;
  const progress = root.querySelector<HTMLElement>(".desk-progress span");
  const layers = new Map<ImgId, HTMLElement>();
  root.querySelectorAll<HTMLElement>(".desk-layer").forEach((el) => {
    layers.set(el.dataset.img as ImgId, el);
  });
  const panels = scenes.map((s) =>
    root.querySelector<HTMLElement>(`.desk-panel[data-scene="${s.id}"]`),
  );
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");

  let vw = 0;
  let vh = 0;
  let unit = 0;
  let starts: number[] = []; // scroll unit where each scene's hold starts
  let total = 0;
  let screenMode: boolean[] = [];
  let lastStep: number[] = scenes.map(() => -1);

  const compact = () => vw < 760 || vw / vh < 0.9;

  function region(scene: DeskScene, asCard: boolean): Region {
    const top = compact() ? 56 : 72;
    if (scene.kind === "hero" || scene.kind === "contact")
      return { x: 0, y: 0, w: vw, h: vh };
    if (scene.kind === "card" || asCard) {
      if (compact()) return { x: 8, y: top, w: vw - 16, h: vh * 0.5 - top };
      const cardW = Math.min(440, vw * 0.38);
      return { x: 24, y: top, w: vw - cardW - 80, h: vh - top - 24 };
    }
    return { x: 24, y: top, w: vw - 48, h: vh - top - 24 };
  }

  function fit(rect: Rect, r: Region): Cam {
    const [x, y, w, h] = rect;
    const s = Math.min(r.w / w, r.h / h);
    return { s, cx: x + w / 2, cy: y + h / 2, fx: r.x + r.w / 2, fy: r.y + r.h / 2 };
  }

  const wideRect = (s: DeskScene): Rect => (s.img === "wide" ? s.rect : s.anchor ?? s.rect);

  function camFor(scene: DeskScene, img: ImgId, idx: number): Cam {
    const asCard = scene.kind === "screen" && !screenMode[idx];
    const rect = img === "wide" ? wideRect(scene) : scene.rect;
    return fit(rect, region(scene, asCard));
  }

  function mix(a: Cam, b: Cam, t: number, bump = 0): Cam {
    const s = Math.exp(lerp(Math.log(a.s), Math.log(b.s), t)) * (1 - bump * Math.sin(Math.PI * t));
    return { s, cx: lerp(a.cx, b.cx, t), cy: lerp(a.cy, b.cy, t), fx: lerp(a.fx, b.fx, t), fy: lerp(a.fy, b.fy, t) };
  }

  // Turn a camera into a transform, never showing past the photo's edges.
  function place(img: ImgId, c: Cam) {
    const im = data.images[img];
    const s = Math.max(c.s, vw / im.w, vh / im.h);
    let tx = c.fx - c.cx * s;
    let ty = c.fy - c.cy * s;
    tx = clamp(tx, vw - im.w * s, 0);
    ty = clamp(ty, vh - im.h * s, 0);
    return { s, tx, ty };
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

    // Decide, per monitor scene, whether the screen is big enough to read.
    screenMode = scenes.map((s) => {
      if (s.kind !== "screen" || !s.quad) return false;
      const c = place("wide", fit(s.rect, region(s, false)));
      const q = s.quad.map(([x, y]) => [x * c.s, y * c.s]);
      const w = Math.hypot(q[1][0] - q[0][0], q[1][1] - q[0][1]);
      const h = Math.hypot(q[3][0] - q[0][0], q[3][1] - q[0][1]);
      return Math.min(w, h) >= 340 && !compact();
    });
    scenes.forEach((s, i) => {
      const p = panels[i];
      if (!p || s.kind !== "screen" || !s.quad) return;
      p.classList.toggle("is-card", !screenMode[i]);
      if (screenMode[i]) {
        const c = place("wide", fit(s.rect, region(s, false)));
        const q = s.quad;
        const w = Math.hypot(q[1][0] - q[0][0], q[1][1] - q[0][1]) * c.s;
        const h = Math.hypot(q[3][0] - q[0][0], q[3][1] - q[0][1]) * c.s;
        p.style.width = `${Math.round(w)}px`;
        p.style.height = `${Math.round(h)}px`;
      } else {
        p.style.width = "";
        p.style.height = "";
        p.style.transform = "";
      }
    });
    render();
  }

  function state(): State {
    const top = track.getBoundingClientRect().top + window.scrollY;
    const u = clamp((window.scrollY - top) / unit, 0, total);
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
    // Keep the active item in view inside a scrolling window.
    const body = p.querySelector<HTMLElement>(".desk-window-body");
    const active = p.querySelector<HTMLElement>(`.xp-job[data-step="${step}"]`);
    if (body && active) {
      const target = active.offsetTop - body.clientHeight * 0.18;
      body.scrollTo({ top: Math.max(0, target), behavior: reduced.matches ? "auto" : "smooth" });
    }
  }

  function render() {
    const st = state();
    const a = scenes[st.i];
    const b = scenes[Math.min(st.i + 1, scenes.length - 1)];
    const ia = st.i;
    const ib = Math.min(st.i + 1, scenes.length - 1);
    const t = st.t;

    // Wide photo: always underneath, flies between objects.
    const closeTrip = a.img !== "wide" || b.img !== "wide";
    const wideCam = place("wide", mix(camFor(a, "wide", ia), camFor(b, "wide", ib), t, closeTrip && a.img !== b.img ? 0.45 : 0));
    let wideVisible = true;

    layers.forEach((el, img) => {
      let op = 0;
      let cam: Cam | null = null;
      if (img === "wide") {
        el.style.transform = `translate3d(${wideCam.tx}px,${wideCam.ty}px,0) scale(${wideCam.s})`;
        return;
      }
      if (a.img === img && b.img === img && ia !== ib) {
        op = 1;
        cam = mix(camFor(a, img, ia), camFor(b, img, ib), t);
      } else if (a.img === img) {
        op = 1 - smooth(0.05, 0.42, t);
        const c = camFor(a, img, ia);
        cam = { ...c, s: c.s * (1 + 0.35 * t) };
      } else if (b.img === img) {
        op = smooth(0.58, 0.95, t);
        const c = camFor(b, img, ib);
        cam = { ...c, s: c.s * (1 - 0.18 * (1 - t)) };
      }
      el.style.opacity = String(op);
      el.style.visibility = op > 0.001 ? "visible" : "hidden";
      if (cam && op > 0) {
        const p = place(img, cam);
        el.style.transform = `translate3d(${p.tx}px,${p.ty}px,0) scale(${p.s})`;
        if (op >= 1) wideVisible = false;
      }
    });
    layers.get("wide")!.style.visibility = wideVisible ? "visible" : "hidden";

    // Panels.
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

      if (s.kind === "screen" && s.quad && screenMode[idx] && vis > 0) {
        const pts = s.quad.map(([x, y]) => [x * wideCam.s + wideCam.tx, y * wideCam.s + wideCam.ty]);
        p.style.transform = quadMatrix(p.offsetWidth, p.offsetHeight, pts);
      } else if (s.kind === "card" || (s.kind === "screen" && !screenMode[idx])) {
        const off = (1 - vis) * 24;
        p.style.transform = compact() ? `translate3d(0,${off}px,0)` : `translate3d(${off}px,-50%,0)`;
      }

      // Sub-steps.
      if (s.steps > 1) {
        let step = 0;
        if (idx === ia && st.raw === 0) step = Math.min(s.steps - 1, Math.floor(st.hold * s.steps));
        else if (idx === ia) step = s.steps - 1;
        setStep(idx, step);
      } else setStep(idx, 0);
    });

    if (progress) {
      const top = track.getBoundingClientRect().top + window.scrollY;
      const frac = clamp((window.scrollY - top) / (total * unit), 0, 1);
      progress.style.transform = `scaleX(${frac})`;
    }
    // Scenes with no nav link of their own light up the nearest earlier one.
    const navIds = new Set(
      Array.from(root!.querySelectorAll<HTMLElement>("nav [data-goto]"), (el) => el.dataset.goto),
    );
    let k = st.raw > 0.5 ? ib : ia;
    while (k > 0 && !navIds.has(scenes[k].id)) k--;
    const current = scenes[k].id;
    root!.querySelectorAll<HTMLElement>("[data-goto]").forEach((el) => {
      el.classList.toggle("is-active", el.dataset.goto === current);
    });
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
      const idx = scenes.findIndex((s) => s.id === go.dataset.goto);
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
      const idx = scenes.findIndex((s) => s.id === panel?.dataset.scene);
      if (idx >= 0) scrollToScene(idx, Number(stepBtn.dataset.gotoStep));
    }
  });

  let ticking = false;
  const onScroll = () => {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(() => {
      ticking = false;
      render();
    });
  };
  window.addEventListener("scroll", onScroll, { passive: true });
  let lastW = 0;
  let lastH = 0;
  const onResize = () => {
    // Ignore the small height changes of mobile address bars.
    if (stage.clientWidth === lastW && Math.abs(stage.clientHeight - lastH) < 120) return;
    lastW = stage.clientWidth;
    lastH = stage.clientHeight;
    layout();
  };
  window.addEventListener("resize", onResize);
  reduced.addEventListener("change", render);

  lastW = stage.clientWidth;
  lastH = stage.clientHeight;
  layout();
  root.classList.add("is-ready");

  const goHash = (smooth: boolean) => {
    // A hash jump can scroll the clipped stage itself; keep it pinned.
    stage.scrollTop = 0;
    stage.scrollLeft = 0;
    const hash = location.hash.slice(1);
    const start = scenes.findIndex((s) => s.id === hash);
    if (start >= 0) scrollToScene(start, 0, smooth);
  };
  window.addEventListener("hashchange", () => goHash(true));
  if (location.hash.length > 1) goHash(false);
}

if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
else init();
