// Scroll-driven camera through the 3D desk.
// The page scroll is split into "holds" (the camera rests on a scene and its
// sub-steps advance) and "moves" (the camera travels to the next scene).
// Astro code-splits Three.js and the scene into an on-demand chunk.
import type { DeskData, DeskScene } from "./render";
import type { Region, World } from "../../desk3d/world";
import { INTRO_LEN, INTRO_UI_AT } from "./timing";

type State = { i: number; t: number; raw: number; hold: number };

const TIPS: Record<string, string> = {
  about: "Framed photo · About me",
  experience: "Monitors · Experience",
  projects: "Football · Football projects",
  finance: "Phone · Finance projects",
  education: "Diplomas · Education",
  open: "Open the project",
  source: "See the code on GitHub",
  card: "Click to bring this card forward",
  keys: "Keyboard · click to type",
  plant: "ZZ plant · give it a shake",
  cup: "Replay coffee intro",
  board: "Notebook · Everything I have built",
  button: "Click for a light show",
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
    return !!c.getContext("webgl2");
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
  const read = new URLSearchParams(location.search).has("read");
  if (read || !hasWebGL()) {
    if (read) {
      html.classList.add("can-resume");
      const back = root.querySelector<HTMLAnchorElement>(".desk-resume");
      if (back) back.href = "/" + location.hash;
    }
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
  const pages = root.querySelector<HTMLElement>(".desk-pages")!;
  const pageLabel = pages.querySelector("span")!;
  const changePage = (dir: number) => {
    const idx = stateAt(uCur).i;
    const count = scenes[idx].steps;
    scrollToScene(idx, (lastStep[idx] + dir + count) % count);
  };
  pages.querySelector("button:first-child")!.addEventListener("click", () => changePage(-1));
  pages.querySelector("button:last-child")!.addEventListener("click", () => changePage(1));
  const tip = root.querySelector<HTMLElement>(".desk-tip");
  // The loading screen: a Chemex brewing. The brew level and the bar follow
  // the real loading progress, creeping toward the next milestone meanwhile.
  const loader = root.querySelector<HTMLElement>(".desk-loader");
  const loaderWord = root.querySelector<HTMLElement>(".loader-word");
  const loaderPct = root.querySelector<HTMLElement>(".loader-pct");
  const brewWords = ["Brewing…", "Cerebrating…", "Waking up…", "Caffeinating…"];
  let loadTarget = 0.05;
  let loadShown = 0.05;
  let wordIndex = 0;
  const showLoad = () => {
    if (!loader) return;
    loader.style.setProperty("--p", loadShown.toFixed(3));
    if (loaderPct) loaderPct.textContent = `${Math.round(loadShown * 100)}%`;
  };
  const loadTimer = window.setInterval(() => {
    const cap = loadTarget >= 1 ? 1 : Math.min(0.97, loadTarget + 0.15);
    loadShown += (cap - loadShown) * (loadTarget >= 1 ? 0.5 : 0.06);
    showLoad();
  }, 120);
  loaderWord?.addEventListener("animationiteration", () => {
    wordIndex = (wordIndex + 1) % brewWords.length;
    loaderWord.textContent = brewWords[wordIndex];
  });
  const setLoad = (p: number) => {
    loadTarget = Math.max(loadTarget, p);
  };
  const doneLoad = () => {
    loadTarget = loadShown = 1;
    showLoad();
    window.clearInterval(loadTimer);
  };
  const panels = scenes.map((s) => root.querySelector<HTMLElement>(`.desk-panel[data-scene="${s.id}"]`));
  const navIds = new Set(Array.from(root.querySelectorAll<HTMLElement>("nav [data-goto]"), (el) => el.dataset.goto));
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
  const low = isLowPower();
  if (low) root.classList.add("is-lite");

  let world: World | null = null;
  let vw = 0;
  let vh = 0;
  let unit = 1;
  let trackTop = 0;
  let starts: number[] = [];
  let total = 0;
  const lastStep: number[] = scenes.map(() => -1);
  let uTarget = 0;
  let uCur = 0;
  let px = 0;
  let py = 0;
  let pxT = 0;
  let pyT = 0;
  let lastHud = -1;
  let wakeUntil = 0;
  const nav = root.querySelector<HTMLElement>(".desk-nav")!;
  const enter = root.querySelector<HTMLButtonElement>(".desk-enter")!;
  // Download the soundtrack while Three.js and the textures load, so playback
  // never waits on the network partway through the pour.
  const soundtrack = new Audio();
  soundtrack.preload = "auto";
  soundtrack.src = "/desk/coffee.mp3";
  soundtrack.load();
  const baking = import.meta.env.DEV && import.meta.env.PUBLIC_DESK_BAKE === "1";
  let introOn = false;
  let firstFrame = false;
  let elapsed = 0;
  let startedAt: number | null = null;
  let playRequest = 0;
  let audioTimeout = 0;

  // ---------- The hidden cork board ----------
  // Scrolling on past the last stop, tapping the notebook or opening #more
  // turns the camera to the side wall, then the readable cards fade in.
  const board = root.querySelector<HTMLElement>(".desk-board");
  const pullTag = root.querySelector<HTMLElement>(".desk-pull");
  const PULL_PX = 700; // wheel distance past the end that opens the board
  const PEEK = 0.09; // how far the camera turns while pulling
  let boardTo = 0;
  let boardRaw = 0;
  let boardShown = 0;
  let pull = 0;
  let pullShown = 0;
  let lastPull = -Infinity;
  let lastWheel = -Infinity;
  let wheelArmed = false;
  let backPull = 0;
  if (board) board.inert = true;

  const atEnd = () => window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 2;
  const setHash = (hash: string) => history.replaceState(null, "", location.pathname + location.search + hash);

  function openBoard() {
    if (!board || !world || introOn || boardTo) return;
    hideTip();
    boardTo = 1;
    // Carry on from the peek instead of starting the turn again.
    boardRaw = Math.max(boardRaw, Math.cbrt((pullShown * PEEK) / 4));
    pull = 0;
    backPull = 0;
    wheelArmed = false;
    // The first visit unlocks an "All projects" bubble in the menu; it stays from then on.
    root!.classList.add("is-board", "is-found");
    const menu = nav.querySelector("nav")!;
    menu.scrollTo({ left: menu.scrollWidth, behavior: reduced.matches ? "auto" : "smooth" });
    html.classList.add("desk-hold");
    setHash("#more");
    wake(2500);
  }

  // On phones the menu scrolls sideways: follow the bubble while it grows, so it ends fully in view.
  const pill = nav.querySelector<HTMLElement>(".nav-all");
  if (pill) {
    const follow = () => {
      const menu = nav.querySelector("nav")!;
      if (boardTo) menu.scrollLeft = menu.scrollWidth;
    };
    new ResizeObserver(follow).observe(pill);
    pill.addEventListener("animationend", follow);
  }

  function closeBoard(keepHash = false) {
    if (!board || !boardTo) return;
    const hadFocus = board.contains(document.activeElement);
    boardTo = 0;
    wheelArmed = false;
    board.inert = true;
    board.classList.remove("is-open");
    root!.classList.remove("is-board");
    if (hadFocus) root!.querySelector<HTMLElement>(".desk-brand")?.focus({ preventScroll: true });
    const i = stateAt(uCur).i;
    if (!keepHash) setHash(i ? `#${ids[i]}` : "");
    wake(2500);
  }

  function addPull(amount: number) {
    pull = clamp(pull + amount, 0, 1);
    lastPull = performance.now();
    if (pull >= 1) openBoard();
    else wake();
  }

  function stepBoard(dt: number) {
    if (performance.now() - lastPull > 600) pull = pull < 0.01 ? 0 : pull * Math.exp(-dt * 6);
    pullShown += (pull - pullShown) * (1 - Math.exp(-dt * 12));
    if (!pull && pullShown < 0.003) pullShown = 0;
    if (reduced.matches) boardRaw = boardTo;
    else if (boardTo) boardRaw = Math.min(1, boardRaw + dt / 1.5);
    else boardRaw = Math.max(0, boardRaw - dt / 1.1);
    // Hold the page until the camera is back, so leftover scroll goes nowhere.
    if (!boardTo && !boardRaw) html.classList.remove("desk-hold");
    boardShown = Math.max(ease(boardRaw), boardTo || reduced.matches ? 0 : pullShown * PEEK);
    pullTag?.style.setProperty("--pull", pullShown.toFixed(3));
    pullTag?.classList.toggle("is-on", !boardTo && pull > 0.04);
    if (board && boardTo && boardShown > 0.99 && !board.classList.contains("is-open")) {
      board.scrollTop = 0;
      board.inert = false;
      board.classList.add("is-open");
      board.querySelector<HTMLElement>("#more-title")?.focus({ preventScroll: true });
    }
  }

  // Only a fresh gesture counts, so the momentum of the scroll that reached
  // the end (or the top of the board) never carries through by accident.
  window.addEventListener(
    "wheel",
    (ev) => {
      if (!world || introOn || ev.ctrlKey) return;
      const now = performance.now();
      const fresh = now - lastWheel > 180;
      lastWheel = now;
      const dy = ev.deltaY * (ev.deltaMode === 1 ? 30 : ev.deltaMode === 2 ? vh : 1);
      if (boardTo) {
        if (!board!.classList.contains("is-open") || board!.scrollTop > 0 || dy >= 0) {
          wheelArmed = false;
          backPull = 0;
          return;
        }
        if (fresh) wheelArmed = true;
        if (wheelArmed) backPull -= dy;
        if (backPull > PULL_PX * 0.6) closeBoard();
        return;
      }
      if (!atEnd() || dy <= 0) {
        wheelArmed = false;
        pull = 0;
        return;
      }
      if (fresh) wheelArmed = true;
      if (wheelArmed) addPull(dy / PULL_PX);
    },
    { passive: true },
  );
  let touchY: number | null = null;
  window.addEventListener("touchstart", (ev) => {
    touchY = !boardTo && !introOn && ev.touches.length === 1 && atEnd() ? ev.touches[0].clientY : null;
  }, { passive: true });
  window.addEventListener("touchmove", (ev) => {
    if (touchY === null || boardTo) return;
    const want = clamp((touchY - ev.touches[0].clientY - 16) / (vh * 0.26), 0, 1);
    addPull(want - pull);
  }, { passive: true });
  const endTouch = () => {
    touchY = null;
    lastPull = -Infinity;
    if (pull) wake();
  };
  window.addEventListener("touchend", endTouch, { passive: true });
  window.addEventListener("touchcancel", endTouch, { passive: true });
  window.addEventListener("keydown", (ev) => {
    if (boardTo) {
      if (ev.key === "Escape") closeBoard();
      return;
    }
    if (!world || introOn || ev.repeat || ev.metaKey || ev.ctrlKey || ev.altKey || !atEnd()) return;
    const onControl = ev.target instanceof Element && !!ev.target.closest("a, button");
    if (["ArrowDown", "PageDown", "End"].includes(ev.key) || (ev.key === " " && !ev.shiftKey && !onControl)) addPull(0.36);
  });
  board?.querySelector(".board-close")?.addEventListener("click", () => closeBoard());

  function introNow() {
    if (!introOn) return INTRO_LEN;
    return elapsed + (startedAt === null ? 0 : (performance.now() - startedAt) / 1000);
  }

  if (!baking) {
    history.scrollRestoration = "manual";
    html.classList.add("desk-lock");
    stage.inert = nav.inert = true;
  }

  const compact = () => vw < 760 || vw / vh < 0.9;

  function region(scene: DeskScene): Region {
    const top = compact() ? 56 : 72;
    if (scene.kind === "hero") {
      if (compact()) return { x: 0, y: vh * 0.26, w: vw, h: vh * 0.74 };
      return { x: vw * 0.29, y: vh * 0.15, w: vw * 0.71, h: vh * 0.85 };
    }
    if (scene.kind === "contact") {
      if (compact()) return { x: 0, y: top, w: vw, h: vh * 0.45 - top };
      return { x: 0, y: top, w: vw * 0.55, h: vh - top };
    }
    if (scene.kind === "card") {
      if (compact()) return { x: 8, y: top, w: vw - 16, h: vh * 0.5 - top };
      const cardW = Math.min(440, vw * 0.38);
      return { x: 24, y: top, w: vw - cardW - 80, h: vh - top - 24 };
    }
    if (compact()) return { x: 8, y: top + 8, w: vw - 16, h: vh - top - 60 };
    return { x: 24, y: top + 8, w: vw - 48, h: vh - top - 72 };
  }

  function scrollUnits(): number {
    if (introOn) return 0;
    return clamp((window.scrollY - trackTop) / unit, 0, total);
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

    if (world)
      world.resize(
        vw,
        vh,
        scenes.map((s) => region(s)),
      );
    scenes.forEach((s, i) => {
      // In 3D the experience lives on the monitors; its HTML stays for screen readers.
      if (s.kind === "screen") panels[i]?.classList.toggle("is-in-world", !!world);
      if (s.kind === "screen") panels[i]?.classList.toggle("is-card", !world);
    });
    trackTop = track.getBoundingClientRect().top + window.scrollY;
    uTarget = scrollUnits();
    uCur = uTarget;
    wake();
  }

  function stateAt(u: number): State {
    for (let i = scenes.length - 1; i >= 0; i--) {
      if (u >= starts[i]) {
        const into = u - starts[i];
        const hold = scenes[i].hold;
        if (into <= hold || i === scenes.length - 1) return { i, t: 0, raw: 0, hold: hold > 0 ? clamp(into / hold, 0, 1) : 0 };
        const raw = clamp(into - hold, 0, 1);
        return { i, t: reduced.matches ? (raw < 0.5 ? 0 : 1) : ease(raw), raw, hold: 1 };
      }
    }
    return { i: 0, t: 0, raw: 0, hold: 0 };
  }

  function setStep(idx: number, step: number) {
    if (lastStep[idx] === step) return;
    lastStep[idx] = step;
    world?.setStep(scenes[idx].id, step);
    const p = panels[idx];
    if (!p) return;
    p.querySelectorAll<HTMLElement>("[data-step]").forEach((el) => el.classList.toggle("is-active", Number(el.dataset.step) === step));
    p.querySelectorAll<HTMLElement>("[data-goto-step]").forEach((el) => {
      const on = Number(el.dataset.gotoStep) === step;
      el.classList.toggle("is-active", on);
      el.setAttribute("aria-selected", String(on));
    });
    const body = p.querySelector<HTMLElement>(".desk-window-body");
    const active = p.querySelector<HTMLElement>(`.xp-job[data-step="${step}"]`);
    if (body && active && (!world || p.matches(":focus-within"))) {
      const target = active.offsetTop - body.clientHeight * 0.18;
      body.scrollTo({ top: Math.max(0, target), behavior: reduced.matches ? "auto" : "smooth" });
    }
  }

  function render(time: number) {
    const st = stateAt(uCur);
    const ia = st.i;
    const ib = Math.min(st.i + 1, scenes.length - 1);

    scenes.forEach((s, idx) => {
      const p = panels[idx];
      if (!p) return;
      let vis = 0;
      if (idx === ia) vis = st.raw === 0 ? 1 : 1 - smooth(0.0, 0.28, st.raw);
      if (idx === ib && ib !== ia && st.raw > 0) vis = Math.max(vis, smooth(0.72, 1, st.raw));
      vis *= 1 - smooth(0.12, 0.45, boardShown);
      vis = vis * vis; // fade out fast so a half-faded card doesn't hang over the scene
      if (reduced.matches) vis = vis > 0.5 ? 1 : 0;
      p.style.opacity = String(vis);
      p.style.visibility = vis > 0.02 ? "visible" : "hidden";
      p.toggleAttribute("inert", vis < 0.5);
      p.classList.toggle("is-on", vis > 0.5);

      if (s.kind === "card" || (s.kind === "screen" && !world)) {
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

    if (world) {
      const it = introNow();
      world.draw({
        ia, ib, t: st.t, hold: st.raw === 0 ? st.hold : 1, time, px, py,
        reduced: reduced.matches, intro: it, board: boardShown,
        scrolling: !introOn && Math.abs(uTarget - uCur) * unit > 1,
      });
      if (introOn) {
        if (it >= INTRO_UI_AT && root!.classList.contains("is-intro")) {
          root!.classList.remove("is-intro");
          root!.classList.add("intro-reveal");
        }
        if (it >= INTRO_LEN) endIntro();
      }
    }

    if (progress) progress.style.transform = `scaleX(${total ? uCur / total : 0})`;

    const here = st.raw > 0.5 ? ib : ia;
    const scene = scenes[here];
    pages.hidden = !world || boardTo === 1 || st.raw !== 0 || scene.steps < 2 || scene.id === "experience";
    if (!pages.hidden) {
      const label = scene.label + "  ·  " + (lastStep[here] + 1) + " / " + scene.steps;
      if (pageLabel.textContent !== label) pageLabel.textContent = label;
    }
    if (here !== lastHud) {
      lastHud = here;
      let k = here;
      while (k > 0 && !navIds.has(scenes[k].id)) k--;
      root!.querySelectorAll<HTMLElement>("[data-goto]").forEach((el) => {
        el.classList.toggle("is-active", el.dataset.goto === scenes[k].id);
      });
      root!.dataset.stop = scenes[here].id;
      root!.querySelector<HTMLAnchorElement>(".desk-utils a")!.href = "?read#" + scenes[here].id;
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
    // Cap stationary ambience at 30 fps. Input, travel and the pour keep the
    // display's native cadence.
    if (!introOn && now > wakeUntil && uCur === uTarget && now - lastT < 32) {
      requestAnimationFrame(loop);
      return;
    }
    const dt = Math.min(0.1, Math.max(0, (now - lastT) / 1000));
    lastT = now;
    // A short filter takes the edge off wheel steps without leaving the
    // camera drifting long after the trackpad stops.
    const k = reduced.matches ? 1 : 1 - Math.exp(-dt * 18);
    uCur += (uTarget - uCur) * k;
    if (Math.abs(uTarget - uCur) * unit < 0.5) uCur = uTarget;
    const kp = 1 - Math.exp(-dt * 4);
    px += (pxT - px) * kp;
    py += (pyT - py) * kp;
    stepBoard(dt);
    render(now / 1000);
    // Let the browser present the first frame before starting audio. GPU setup
    // can keep the main thread busy even after the first draw call returns.
    if (firstFrame) {
      firstFrame = false;
      requestAnimationFrame(playIntro);
    }
    const turning = boardRaw !== boardTo || pullShown > 0;
    const moving = turning || uCur !== uTarget || Math.abs(pxT - px) + Math.abs(pyT - py) > 0.002;
    const keepGoing = !document.hidden && (introOn
      ? startedAt !== null
      : moving || now < wakeUntil || (!low && !reduced.matches && !!world && boardRaw < 1)); // the board covers the canvas
    if (keepGoing) requestAnimationFrame(loop);
    else running = false;
  }

  // ---------- Opening shot ----------
  function pauseIntro() {
    elapsed = introNow();
    startedAt = null;
    ++playRequest;
    clearTimeout(audioTimeout);
    soundtrack.pause();
  }

  function playIntro() {
    if (!introOn || document.hidden || startedAt !== null) return;
    enter.hidden = true;
    const request = ++playRequest;
    // A missing or stalled media file must never trap visitors on the opening frame.
    function startClock() {
      if (request !== playRequest || startedAt !== null) return;
      clearTimeout(audioTimeout);
      const audioLead = Math.max(0, soundtrack.currentTime - elapsed);
      startedAt = performance.now() - audioLead * 1000;
      wake();
    }
    audioTimeout = window.setTimeout(() => {
      if (soundtrack.currentTime <= elapsed) soundtrack.pause();
      startClock();
    }, 4000);
    soundtrack.play().then(startClock, (error) => {
      if (request !== playRequest) return;
      if (error.name === "NotAllowedError") {
        clearTimeout(audioTimeout);
        enter.hidden = false;
        enter.focus({ preventScroll: true });
      } else startClock();
    });
  }
  enter.addEventListener("click", playIntro);

  function startIntro() {
    hideTip();
    introOn = true;
    elapsed = 0;
    soundtrack.currentTime = 0;
    root!.classList.add("is-intro");
    html.classList.add("desk-lock");
    stage.inert = nav.inert = true;
    window.scrollTo({ top: 0, behavior: "instant" });
    uTarget = uCur = 0;
    firstFrame = true;
    wake();
  }

  function endIntro() {
    pauseIntro();
    introOn = false;
    root!.classList.remove("is-intro", "intro-reveal");
    html.classList.remove("desk-lock");
    stage.inert = nav.inert = false;
    if (location.hash) goHash(false);
    wake();
  }

  function scrollToScene(idx: number, step = 0, smoothScroll = true) {
    const s = scenes[idx];
    const within = s.id === "experience" ? ((step + 0.035) / s.steps) * s.hold : s.steps > 1 ? ((step + 0.5) / s.steps) * s.hold : s.hold * 0.4;
    window.scrollTo({
      top: trackTop + (starts[idx] + within) * unit,
      behavior: smoothScroll && !reduced.matches ? "smooth" : "auto",
    });
  }

  root.addEventListener("click", (ev) => {
    const target = ev.target as HTMLElement;
    if (target.closest('[href="#more"]') && world) {
      ev.preventDefault();
      openBoard();
      return;
    }
    const go = target.closest<HTMLElement>("[data-goto]");
    if (go) {
      const idx = ids.indexOf(go.dataset.goto || "");
      if (idx >= 0) {
        ev.preventDefault();
        closeBoard(true);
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
  const onDesk = (el: EventTarget | null) => el instanceof Element && !el.closest(".desk-board, .desk-panel, .desk-nav, .desk-pages, a, button");
  const stageXY = (ev: PointerEvent | MouseEvent) => {
    const r = stage.getBoundingClientRect();
    return [ev.clientX - r.left, ev.clientY - r.top] as const;
  };
  function hideTip() {
    tip?.classList.remove("is-on");
    stage.style.cursor = "";
  }
  stage.addEventListener("pointermove", (ev) => {
    if (boardTo) return;
    pxT = clamp((ev.clientX / vw) * 2 - 1, -1, 1);
    pyT = clamp((ev.clientY / vh) * 2 - 1, -1, 1);
    wake(600);
    if (introOn || Math.abs(uTarget - uCur) > .01 || !world || ev.pointerType !== "mouse" || !onDesk(ev.target)) return hideTip();
    const [x, y] = stageXY(ev);
    const id = world.hover(x, y);
    if (id === "cup" && reduced.matches) return hideTip();
    if (id && TIPS[id] && tip) {
      tip.textContent = TIPS[id];
      const left = Math.min(x + 16, vw - tip.offsetWidth - 12);
      const top = Math.min(y + 18, vh - tip.offsetHeight - 12);
      tip.style.transform = `translate3d(${Math.round(left)}px,${Math.round(top)}px,0)`;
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
    if (!world || introOn || boardTo || !onDesk(ev.target)) return;
    const [x, y] = stageXY(ev);
    const id = world.poke(x, y);
    wake(4500);
    if (!id) return;
    if (id === "cup") {
      if (location.hash) history.replaceState(null, "", location.pathname + location.search);
      startIntro();
      return;
    }
    if (id === "board") return openBoard();
    // Buttons drawn on the cards and the phone open real links.
    if (id.startsWith("open:")) {
      const url = id.slice(5);
      if (/^https:\/\//.test(url)) window.open(url, "_blank", "noopener");
      return;
    }
    // Clicking a card at the back brings it forward.
    if (id.startsWith("step:")) {
      const [, sid, n] = id.split(":");
      const si = ids.indexOf(sid);
      if (si >= 0) scrollToScene(si, Number(n));
      return;
    }
    const idx = ids.indexOf(id);
    if (idx >= 0 && idx !== stateAt(uCur).i) scrollToScene(idx);
  });

  const onScroll = () => {
    uTarget = scrollUnits();
    if (tip?.classList.contains("is-on")) hideTip();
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
    if (introOn && !firstFrame && enter.hidden) {
      if (document.hidden) pauseIntro();
      else playIntro();
    }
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
    if (hash === "more") return openBoard();
    closeBoard(true);
    const start = ids.indexOf(hash);
    if (start >= 0) scrollToScene(start, 0, smoothJump);
  };
  window.addEventListener("hashchange", () => {
    if (world && !introOn) goHash(true);
  });

  // Load the 3D world.
  (async () => {
    try {
      const mod = await import("../../desk3d/world");
      const w = await mod.createWorld(canvas, ids, {
        lowPower: low,
        goatSrc: "/desk/goat-toon.webp",
        content: data.world,
        onProgress: setLoad,
      });
      world = w;
      doneLoad();
      canvas.addEventListener(
        "webglcontextlost",
        () => {
          location.replace("?read" + location.hash);
        },
        { once: true },
      );
      lastStep.fill(-1);
      layout();
      if (!baking) {
        // Pay the remaining first-use GPU costs behind the loader, then give
        // the GPU two frames to finish before the clock starts.
        w.warm();
        const frame = () => new Promise((r) => requestAnimationFrame(r));
        const audioReady = new Promise<void>((r) => {
          if (soundtrack.readyState >= 4 || soundtrack.error) return r();
          soundtrack.addEventListener("canplaythrough", () => r(), { once: true });
          soundtrack.addEventListener("error", () => r(), { once: true });
          setTimeout(r, 2500);
        });
        await Promise.all([frame().then(frame), audioReady]);
      }
      if (baking) goHash(false);
      else startIntro();
      root.classList.add("is-3d");
      wake();
    } catch (err) {
      console.error("Desk 3D failed to load", err);
      location.replace("?read" + location.hash);
    }
  })();
}

if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
else init();
