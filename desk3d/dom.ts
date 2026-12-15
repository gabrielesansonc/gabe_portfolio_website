// Real HTML text laid onto the 3D objects (monitors, phone, project cards,
// diplomas, about card, section titles). Three's CSS3DRenderer places each
// panel exactly on its object, so the words are true, selectable web text that
// stays sharp at any size. Each panel is sized to about the pixels it covers on
// screen at its stop, and every font size is in container units (cqw), so the
// layout is the same at any size.
import * as THREE from "three";
import { CSS3DObject, CSS3DRenderer } from "three/examples/jsm/renderers/CSS3DRenderer.js";
import { C as CODE_COLORS, CODE, KW } from "./screens";
import type { About, Degree, Job, PhoneItem } from "./screens";

const UI = `"Be Vietnam Pro", system-ui, sans-serif`;
const DISPLAY = `"Gabarito Variable", "Gabarito", "Be Vietnam Pro", system-ui, sans-serif`;
const MONO = `"JetBrains Mono", "SFMono-Regular", Menlo, Consolas, monospace`;

const CSS = `
.dk3{position:absolute;inset:0;z-index:4;pointer-events:none}
.dk3 *{box-sizing:border-box}
.dk-p{container-type:inline-size;overflow:hidden;contain:layout paint;color:#fff;font-family:${UI};-webkit-font-smoothing:antialiased;-moz-osx-font-smoothing:grayscale;text-rendering:geometricPrecision;pointer-events:none;user-select:text}
.dk-p a{pointer-events:auto;text-decoration:none}
.dk-p.is-off a,.dk-p .is-off a{pointer-events:none}
.dk-p p,.dk-p h3,.dk-p ul,.dk-p ol{margin:0;padding:0}
.dk-layer,.dk-in{position:absolute;inset:0}
/* editor bar */
.dk-bar{display:flex;align-items:center;gap:1.1em;height:2.6em;padding:0 1.2em;background:#0a0f1c;color:#7f8db0;font:600 1em/1 ${MONO};border-bottom:1px solid rgba(127,141,176,.16)}
.dk-bar i{width:.8em;height:.8em;border-radius:50%;background:#ff5f57;flex:none}
.dk-bar i+i{background:#febc2e}.dk-bar i+i+i{background:#28c840}
.dk-bar span{margin-left:.6em}
/* code */
.dk-code{background:#0d1322;font:500 var(--cs) / 1.55 ${MONO};color:${CODE_COLORS.text};display:flex;flex-direction:column}
.dk-code .dk-bar{font-size:var(--cs)}
.dk-cbody{flex:1;display:flex;min-height:0}
.dk-tree{width:16%;flex:none;background:#0a0f1c;padding:1.2em 1em;font:600 calc(var(--cs)*.9)/1.9 ${UI};color:#6f7d9e;border-right:1px solid rgba(127,141,176,.14)}
.dk-tree b{display:block;color:#9fb0d0;font-weight:700;letter-spacing:.08em;font-size:.82em;margin-bottom:.6em}
.dk-tree .on{color:#fff;background:rgba(43,106,245,.22);border-radius:.4em;padding:0 .5em;margin:0 -.5em}
.dk-src{flex:1;overflow:hidden;position:relative}
.dk-roll{animation:dk-roll 90s linear infinite;padding-top:.4em}
.dk-roll div{white-space:pre;padding-left:.8em}
.dk-roll div::before{content:attr(data-n);display:inline-block;width:2.4em;margin-right:1.1em;text-align:right;color:${CODE_COLORS.ln}}
@keyframes dk-roll{to{transform:translateY(-50%)}}
@media (prefers-reduced-motion:reduce){.dk-roll{animation:none}}
.k{color:${CODE_COLORS.kw}}.s{color:${CODE_COLORS.str}}.n{color:${CODE_COLORS.num}}.c{color:${CODE_COLORS.com}}.f{color:${CODE_COLORS.fn}}.o{color:${CODE_COLORS.op}}
/* experience document */
.dk-doc{background:#0c162d;display:flex;flex-direction:column}
.dk-doc .dk-bar{font-size:var(--ds)}
.dk-view{flex:1;overflow:hidden;position:relative;min-height:0}
.dk-scroll{padding:1.4em 2em 0 2.6em;font-size:var(--ds);will-change:transform}
.dk-scroll::before{content:"";position:absolute;left:1.15em;top:3em;bottom:0;width:.12em;background:rgba(43,106,245,.22)}
.dk-kick{font:700 .85em/1 ${MONO};color:#7f8db0;letter-spacing:.06em;margin:.6em 0 1.6em!important}
.dk-job{position:relative;padding-bottom:1.6em;margin-bottom:1.6em;border-bottom:1px dashed rgba(127,141,176,.28)}
.dk-job:last-of-type{border-bottom:0}
.dk-job::before{content:"";position:absolute;left:-1.75em;top:.25em;width:.6em;height:.6em;border-radius:50%;background:#2B6AF5;box-shadow:0 0 0 .25em rgba(43,106,245,.2)}
.dk-meta{font:700 .85em/1.2 ${MONO};color:#4f86ff;letter-spacing:.04em}
.dk-job h3{font:800 2.3em/1.1 ${DISPLAY};margin:.35em 0 .2em!important;color:#fff}
.dk-pos{font-weight:500;font-size:1.15em;color:#c9d4f0;margin-bottom:.7em!important}
.dk-job ul{list-style:none}
.dk-job li{position:relative;padding-left:1.3em;line-height:1.48;color:#dfe6f7;margin-bottom:.5em}
.dk-job li::before{content:"";position:absolute;left:.2em;top:.6em;width:.38em;height:.38em;border-radius:50%;background:#2B6AF5}
.dk-eof{font:600 .8em/1 ${MONO};color:#56637f;padding-bottom:40%}
/* job list */
.dk-list{background:#0c162d;display:flex;flex-direction:column;font-size:var(--ls)}
.dk-list .dk-kick{margin:1.4em 1.4em 1em!important}
.dk-list ol{list-style:none;padding:0 1em 0 2.6em!important;position:relative;flex:1;display:flex;flex-direction:column;gap:.5em}
.dk-list ol::before{content:"";position:absolute;left:1.35em;top:0;bottom:0;width:.12em;background:#26324f}
.dk-list li{position:relative;padding:.8em 1em;border-radius:.6em;border:.1em solid transparent;transition:background .35s,border-color .35s}
.dk-list li::before{content:"";position:absolute;left:-1.55em;top:1.15em;width:.75em;height:.75em;border-radius:50%;background:#3a4766;transition:background .35s,transform .35s}
.dk-list li b{display:block;font:800 1.4em/1.15 ${DISPLAY};color:#9aa7c7;transition:color .35s}
.dk-list li span{display:block;font-weight:500;color:#6f7d9e;margin-top:.25em;line-height:1.3}
.dk-list li em{display:block;font:600 .8em/1 ${MONO};font-style:normal;color:#56637f;margin-top:.5em}
.dk-list li.on{background:rgba(43,106,245,.16);border-color:#2B6AF5}
.dk-list li.on::before{background:#2B6AF5;transform:scale(1.35)}
.dk-list li.on b{color:#fff}.dk-list li.on span{color:#d7e0f5}.dk-list li.on em{color:#4f86ff}
/* buttons */
.dk-btns{display:flex;gap:.7em}
.dk-btn{flex:1.5;display:flex;align-items:center;justify-content:center;height:2.7em;border-radius:1.35em;font-weight:700;background:var(--acc);color:#0A192F;transition:filter .2s,transform .2s}
.dk-btn.ghost{flex:1;background:transparent;color:#fff;border:.13em solid rgba(255,255,255,.85);font-weight:600}
.dk-btn:hover{filter:brightness(1.12);transform:translateY(-.08em)}
/* phone */
.dk-phone{background:linear-gradient(#16264a,#0A192F);font-size:5cqw;padding:0 7cqw;display:flex;flex-direction:column;--acc:#FFE600}
.dk-status{display:flex;justify-content:space-between;align-items:center;height:8cqw;font-weight:600;color:#e6ecff}
.dk-status::after{content:"";width:10cqw;height:3.6cqw;border-radius:1cqw;border:.5cqw solid #e6ecff}
.dk-notch{position:absolute;left:50%;top:3cqw;width:30cqw;height:8cqw;margin-left:-15cqw;border-radius:5cqw;background:#000}
.dk-apphead{display:flex;justify-content:space-between;align-items:center;margin:5cqw 0 3cqw;font:700 4.4cqw/1 ${MONO};color:var(--acc);letter-spacing:.06em}
.dk-dots{display:flex;gap:1.6cqw}.dk-dots i{width:3cqw;height:3cqw;border-radius:2cqw;background:rgba(255,255,255,.3);transition:width .3s,background .3s}.dk-dots i.on{width:6cqw;background:var(--acc)}
.dk-pages{position:relative;flex:1}
.dk-page{position:absolute;inset:0;display:flex;flex-direction:column;opacity:0;transform:translateX(8cqw);transition:opacity .45s,transform .45s;pointer-events:none}
.dk-page.on{opacity:1;transform:none}
.dk-page:not(.on) a{pointer-events:none}
.dk-page h3{font:800 8.6cqw/1.1 ${DISPLAY};margin-bottom:4cqw!important}
.dk-shot{width:100%;aspect-ratio:1.35;border-radius:6cqw;background:#1b2747 center/cover no-repeat;margin-bottom:5cqw;box-shadow:0 2cqw 6cqw rgba(0,0,0,.35)}
.dk-page p{color:#c9d4f0;line-height:1.45;font-size:4.9cqw}
.dk-page .dk-btns{margin-top:auto;margin-bottom:9cqw;font-size:4.6cqw}
.dk-home{position:absolute;left:50%;bottom:3cqw;width:30cqw;margin-left:-15cqw;height:1.4cqw;border-radius:1cqw;background:rgba(255,255,255,.6)}
/* project card */
.dk-card{background:linear-gradient(135deg,rgba(28,48,92,.98),rgba(10,25,47,.98));border-radius:6cqw;padding:6.3cqw;display:flex;flex-direction:column;font-size:3.9cqw;--acc:#FF7400;box-shadow:inset 0 0 0 .8cqw var(--acc),inset 0 0 0 1.6cqw rgba(255,255,255,.14)}
.dk-card header{display:flex;justify-content:space-between;font:700 3.6cqw/1 ${MONO};color:var(--acc);letter-spacing:.05em;margin-bottom:4cqw}
.dk-card header span{color:rgba(255,255,255,.75)}
.dk-card .dk-shot{aspect-ratio:auto;height:52cqw;border-radius:3.6cqw;margin-bottom:6cqw}
.dk-card h3{font:800 6.6cqw/1.12 ${DISPLAY};margin-bottom:2.4cqw!important}
.dk-card p{color:#c9d4f0;line-height:1.42;display:-webkit-box;-webkit-line-clamp:4;-webkit-box-orient:vertical;overflow:hidden}
.dk-card .dk-btns{margin-top:auto;font-size:4cqw}
/* about card */
.dk-about{background:linear-gradient(135deg,rgba(28,48,92,.98),rgba(10,25,47,.98));box-shadow:inset 0 0 0 .6cqw #2B6AF5;border-radius:5cqw;padding:6.6cqw;display:flex;flex-direction:column}
.dk-about .dk-kick{font-size:3cqw;color:#2B6AF5;margin:0 0 3cqw!important}
.dk-about h3{font:800 7.5cqw/1.05 ${DISPLAY}}
.dk-chip{align-self:flex-start;margin:3cqw 0 5cqw;padding:1.2cqw 2.6cqw;border-radius:9cqw;background:#FFE600;color:#0A192F;font:700 3cqw/1 ${UI}}
.dk-atext{font-size:var(--as,3.4cqw);line-height:1.45;color:#e3e9f8;flex:1;min-height:0;overflow:hidden}
.dk-atext ul{list-style:none;margin-top:1em!important;padding-top:.9em!important;border-top:1px solid rgba(127,141,176,.3)}
.dk-atext li{position:relative;padding-left:1.4em;color:#aebbd9;font-weight:500;font-size:.9em;margin-bottom:.45em}
.dk-atext li::before{content:"";position:absolute;left:.25em;top:.55em;width:.45em;height:.45em;border-radius:50%;background:#2B6AF5}
/* diploma */
.dk-dip{background:radial-gradient(ellipse at center,#fffbf2 30%,#efe3c8 100%);color:#2a2620;text-align:center;--deep:#1E407C;--gold:#8f7d3c}
.dk-dip::before{content:"";position:absolute;inset:2.7cqw;border:1.66cqw solid var(--deep)}
.dk-dip::after{content:"";position:absolute;inset:5.45cqw;border:.4cqw solid var(--gold);box-shadow:inset 0 0 0 .8cqw #fbf5e8,inset 0 0 0 .95cqw var(--gold)}
.dk-dip>*{position:absolute;left:8cqw;right:8cqw}
.dk-dip img{left:50%;width:auto;max-width:24.4cqw;max-height:14.2cqw;top:14cqw;transform:translate(-50%,-50%)}
.dk-school{top:21.5cqw;font:800 var(--sz,4.5cqw)/1.1 ${DISPLAY};color:var(--deep);white-space:nowrap}
.dk-dip .dk-serif{font:italic 400 2.25cqw/1 Georgia,"Times New Roman",serif;color:#5b5346}
.dk-name{top:32cqw;font:italic 700 6.25cqw/1.1 Georgia,"Times New Roman",serif}
.dk-deg{top:41.2cqw;font:800 4.1cqw/1.1 ${DISPLAY};color:var(--deep)}
.dk-field{top:46.2cqw;font:700 3.4cqw/1.1 ${DISPLAY};color:var(--gold)}
.dk-gpa{left:50%;right:auto;top:52.1cqw;transform:translateX(-50%);padding:0 2.7cqw;height:4.7cqw;display:flex;align-items:center;border-radius:3cqw;background:var(--deep);color:#fff;font:800 2.9cqw/1 ${DISPLAY};white-space:nowrap}
.dk-seal{left:50%;right:auto;top:57.8cqw;width:10.4cqw;height:10.4cqw;transform:translateX(-50%);display:grid;place-items:center;color:#fff;font:800 2.25cqw/1 ${DISPLAY}}
.dk-seal svg{position:absolute;inset:0;width:100%;height:100%}
.dk-seal b{position:relative}
.dk-sig{top:58.5cqw;width:25.4cqw;font:600 2.15cqw/1.2 ${UI}}
.dk-sig svg{display:block;width:100%;height:4.2cqw;border-bottom:.15cqw solid #8b8170;margin-bottom:1cqw}
.dk-sig.l{left:11.8cqw;right:auto}.dk-sig.r{left:auto;right:11.8cqw}
/* section titles */
.dk-title{display:flex;justify-content:center;align-items:center;pointer-events:none}
.dk-tchip{position:relative;display:flex;flex-direction:column;align-items:center;padding:1.2cqw 4cqw 2.4cqw;border-radius:2cqw}
.dk-tchip::before{content:"";position:absolute;inset:0;border-radius:inherit;background:linear-gradient(90deg,rgba(10,25,47,0),rgba(10,25,47,.72) 16%,rgba(10,25,47,.72) 84%,rgba(10,25,47,0));opacity:var(--plate,0)}
.dk-tnum{position:relative;padding:.5cqw 1.6cqw;border-radius:2cqw;background:var(--acc);color:#0A192F;font:800 2.7cqw/1 ${MONO};margin-bottom:1.4cqw}
.dk-tword{position:relative;font:800 var(--tsz,9.6cqw)/1 ${DISPLAY};letter-spacing:.01em;color:#FFF4E0;text-transform:uppercase;white-space:nowrap;text-shadow:0 .5cqw 1.2cqw rgba(10,25,47,.6)}
.dk-tword::after{content:"";display:block;margin:1.4cqw auto 0;width:28%;height:.7cqw;border-radius:.4cqw;background:var(--acc)}
`;

/** el is the sized box (and the container that every cqw size refers to); inner holds the content. */
export type Panel = { obj: CSS3DObject; el: HTMLElement; inner: HTMLElement; w: number; h: number; px: number; op: number; off?: boolean };

function el(tag: string, cls = "", html = ""): HTMLElement {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (html) e.innerHTML = html;
  return e;
}
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
const safeUrl = (u: string) => (/^https:\/\//.test(u) ? u : "");

export function createTextLayer(host: HTMLElement) {
  if (!document.getElementById("dk3-style")) {
    const st = document.createElement("style");
    st.id = "dk3-style";
    st.textContent = CSS;
    document.head.appendChild(st);
  }
  const renderer = new CSS3DRenderer();
  const root = renderer.domElement;
  root.className = "dk3";
  root.setAttribute("aria-hidden", "true");
  host.appendChild(root);
  const panels: Panel[] = [];
  const WORLD = 1000;
  const UP = new THREE.Matrix4().makeScale(WORLD, WORLD, WORLD);
  const saved: THREE.Matrix4[] = [];
  const savedCam = new THREE.Matrix4();

  /** A panel w by h (world units) that sits on `parent` at `pos`. */
  function panel(parent: THREE.Object3D, w: number, h: number, inner: HTMLElement, pos = new THREE.Vector3()): Panel {
    const outer = el("div", "dk-p");
    inner.classList.add("dk-in");
    outer.appendChild(inner);
    inner.querySelectorAll("a").forEach((a) => a.setAttribute("tabindex", "-1"));
    const obj = new CSS3DObject(outer);
    outer.style.pointerEvents = "";
    obj.position.copy(pos);
    obj.visible = false;
    parent.add(obj);
    const p: Panel = { obj, el: outer, inner, w, h, px: 0, op: -1 };
    setPx(p, 600);
    panels.push(p);
    return p;
  }
  /** Lay the panel out at `px` CSS pixels wide (about its size on screen). */
  function setPx(p: Panel, px: number) {
    px = Math.round(Math.min(2600, Math.max(220, px)));
    if (px === p.px) return;
    p.px = px;
    p.el.style.width = `${px}px`;
    p.el.style.height = `${Math.round((px * p.h) / p.w)}px`;
    p.obj.scale.setScalar(p.w / px);
  }
  /** Fades a panel; its links only take clicks while it's mostly shown and active. */
  function show(p: Panel, op: number, active = true) {
    const o = op < 0.01 ? 0 : op > 0.99 ? 1 : Math.round(op * 100) / 100;
    p.obj.visible = o > 0;
    if (o !== p.op) {
      p.op = o;
      p.el.style.opacity = String(o);
    }
    const off = o < 0.6 || !active;
    if (off !== p.off) {
      p.off = off;
      p.el.classList.toggle("is-off", off);
    }
  }
  /** Lets a hidden panel be measured (the renderer hides it again next frame). */
  const camEl = root.firstElementChild!.firstElementChild!;
  function measure(p: Panel) {
    if (p.el.parentNode !== camEl) camEl.appendChild(p.el);
    p.el.style.display = "";
  }
  return {
    renderer,
    panel,
    setPx,
    show,
    measure,
    resize(w: number, h: number) {
      renderer.setSize(w, h);
    },
    render(scene: THREE.Scene, camera: THREE.Camera) {
      // The desk is built in meters, so CSS would see tiny scales (about
      // 0.0004) that some browsers rasterize badly. Draw the text layer in a
      // world blown up 1000 times: same picture, healthy numbers.
      scene.updateMatrixWorld();
      camera.updateMatrixWorld();
      const sAuto = scene.matrixWorldAutoUpdate;
      const cAuto = camera.matrixWorldAutoUpdate;
      scene.matrixWorldAutoUpdate = false;
      camera.matrixWorldAutoUpdate = false;
      for (let i = 0; i < panels.length; i++) {
        const m = panels[i].obj.matrixWorld;
        (saved[i] ??= new THREE.Matrix4()).copy(m);
        m.premultiply(UP);
      }
      savedCam.copy(camera.matrixWorldInverse);
      const e = camera.matrixWorldInverse.elements;
      e[12] *= WORLD; e[13] *= WORLD; e[14] *= WORLD;
      try {
        renderer.render(scene, camera);
      } finally {
        for (let i = 0; i < panels.length; i++) panels[i].obj.matrixWorld.copy(saved[i]);
        camera.matrixWorldInverse.copy(savedCam);
        scene.matrixWorldAutoUpdate = sAuto;
        camera.matrixWorldAutoUpdate = cAuto;
      }
    },
    dispose() {
      root.remove();
    },
  };
}
export type TextLayer = ReturnType<typeof createTextLayer>;

// ---------- Content ----------
function codeLine(line: string) {
  if (line.trim().startsWith("#")) return `<span class="c">${esc(line)}</span>`;
  const re = /("[^"]*"|'[^']*'|\b\d[\d_.]*\b|\b[A-Za-z_]\w*\b|\s+|.)/g;
  let out = "";
  let m: RegExpExecArray | null;
  while ((m = re.exec(line))) {
    const tok = m[0];
    let c = "";
    if (tok[0] === '"' || tok[0] === "'") c = "s";
    else if (/^\d/.test(tok)) c = "n";
    else if (KW.has(tok)) c = "k";
    else if (/^[A-Za-z_]/.test(tok) && line[re.lastIndex] === "(") c = "f";
    else if (/^[^\w\s]/.test(tok)) c = "o";
    out += c ? `<span class="${c}">${esc(tok)}</span>` : esc(tok);
  }
  return out;
}
/** The default view: a code editor. The wide one has a file tree. */
export function codeView(wide: boolean, file: string) {
  const lines = CODE.split("\n");
  const rows = lines.map((l, i) => `<div data-n="${i + 1}">${codeLine(l) || " "}</div>`).join("");
  const tree = wide
    ? `<nav class="dk-tree"><b>PROJECT</b><div>data/</div><div>notebooks/</div><div class="on">model.py</div><div>xg.py</div><div>world_cup.py</div><div>portfolio.py</div><div>churn.py</div><div>README.md</div></nav>`
    : "";
  return el("div", "dk-layer dk-code", `<div class="dk-bar"><i></i><i></i><i></i><span>${esc(file)}</span></div><div class="dk-cbody">${tree}<div class="dk-src"><div class="dk-roll">${rows}${rows}</div></div></div>`);
}
export function xpDoc(jobs: Job[]) {
  const body = jobs
    .map(
      (j, i) =>
        `<article class="dk-job"><p class="dk-meta">${String(i + 1).padStart(2, "0")} / ${String(jobs.length).padStart(2, "0")} &nbsp; ${esc(j.dates.toUpperCase())}</p><h3>${esc(j.company)}</h3><p class="dk-pos">${esc(j.position)}</p><ul>${j.points.map((p) => `<li>${esc(p)}</li>`).join("")}</ul></article>`,
    )
    .join("");
  return el(
    "div",
    "dk-layer dk-doc",
    `<div class="dk-bar"><i></i><i></i><i></i><span>experience.md</span></div><div class="dk-view"><div class="dk-scroll"><p class="dk-kick"># WHERE I'VE WORKED</p>${body}<p class="dk-eof">-- end of file --</p></div></div>`,
  );
}
export function xpList(jobs: Job[]) {
  return el(
    "div",
    "dk-layer dk-list",
    `<div class="dk-bar"><i></i><i></i><i></i><span>~/experience</span></div><p class="dk-kick">WHERE I'VE WORKED</p><ol>${jobs
      .map((j) => `<li><b>${esc(j.company)}</b><span>${esc(j.position)}</span><em>${esc(j.dates)}</em></li>`)
      .join("")}</ol>`,
  );
}
function btns(it: PhoneItem) {
  const u = safeUrl(it.url);
  const s = safeUrl(it.source);
  if (!u && !s) return "";
  return `<div class="dk-btns">${u ? `<a class="dk-btn" href="${esc(u)}" target="_blank" rel="noopener">Open project&nbsp;↗</a>` : ""}${s ? `<a class="dk-btn ghost" href="${esc(s)}" target="_blank" rel="noopener">Source</a>` : ""}</div>`;
}
const shot = (src: string) => `<div class="dk-shot" style="background-image:url('${encodeURI(src).replace(/'/g, "%27")}')"></div>`;
export function phoneView(items: PhoneItem[]) {
  const pages = items.map((it) => `<section class="dk-page"><h3>${esc(it.name)}</h3>${shot(it.image)}<p>${esc(it.summary)}</p>${btns(it)}</section>`).join("");
  return el(
    "div",
    "dk-phone",
    `<div class="dk-notch"></div><div class="dk-status"><span>9:41</span></div><div class="dk-apphead"><span>FINANCE</span><span class="dk-dots">${items.map(() => "<i></i>").join("")}</span></div><div class="dk-pages">${pages}</div><div class="dk-home"></div>`,
  );
}
export function setPhonePage(root: HTMLElement, k: number) {
  root.querySelectorAll(".dk-page").forEach((p, i) => p.classList.toggle("on", i === k));
  root.querySelectorAll(".dk-dots i").forEach((d, i) => d.classList.toggle("on", i === k));
}
export function cardView(it: PhoneItem, i: number, n: number, label: string) {
  return el(
    "div",
    "dk-card",
    `<header><b>${esc(label.toUpperCase())}</b><span>${String(i + 1).padStart(2, "0")} / ${String(n).padStart(2, "0")}</span></header>${shot(it.image)}<h3>${esc(it.name)}</h3><p>${esc(it.summary)}</p>${btns(it)}`,
  );
}
export function aboutView(a: About) {
  return el(
    "div",
    "dk-about",
    `<p class="dk-kick">ABOUT ME</p><h3>${esc(a.name)}</h3><span class="dk-chip">${esc(a.role)}</span><div class="dk-atext"><p>${esc(a.text)}</p><ul>${a.lines.map((l) => `<li>${esc(l)}</li>`).join("")}</ul></div>`,
  );
}
/** Shrinks the about text until it fits its card. */
export function fitAbout(root: HTMLElement) {
  const t = root.querySelector<HTMLElement>(".dk-atext");
  if (!t) return;
  let s = 3.4;
  t.style.setProperty("--as", `${s}cqw`);
  while (t.scrollHeight > t.clientHeight + 1 && s > 2) {
    s -= 0.1;
    t.style.setProperty("--as", `${s.toFixed(2)}cqw`);
  }
}
function squiggle(seed: number) {
  let d = "";
  for (let i = 0; i <= 36; i++) {
    const x = 6 + i * 2.4;
    const y = 50 - Math.sin(i * 0.85 + seed) * 32 * Math.sin((i / 36) * Math.PI);
    d += `${i ? "L" : "M"}${x.toFixed(1)} ${y.toFixed(1)}`;
  }
  return `<svg viewBox="0 0 100 100" preserveAspectRatio="none"><path d="${d}" fill="none" stroke="#3b4a7a" stroke-width="5" vector-effect="non-scaling-stroke" stroke-linecap="round"/></svg>`;
}
function seal() {
  let pts = "";
  for (let i = 0; i < 48; i++) {
    const a = (i / 48) * Math.PI * 2;
    const r = i % 2 ? 43.4 : 50;
    pts += `${(50 + Math.cos(a) * r).toFixed(2)},${(50 + Math.sin(a) * r).toFixed(2)} `;
  }
  return `<svg viewBox="0 0 100 100"><polygon points="${pts}" fill="var(--gold)"/><circle cx="50" cy="50" r="34" fill="none" stroke="rgba(255,255,255,.75)" stroke-width="2"/></svg>`;
}
export function diplomaView(d: Degree) {
  const deep = d.logo === "georgia-tech" ? "#003057" : d.logo === "penn-state" ? "#1E407C" : d.secondary || "#1E407C";
  const gold = d.logo === "georgia-tech" ? "#8f7d3c" : d.primary || "#8f7d3c";
  const e = el(
    "div",
    "dk-dip",
    `${d.logo ? `<img src="/desk/logo-${esc(d.logo)}.webp" alt="">` : ""}<div class="dk-school">${esc(d.school)}</div><div class="dk-serif" style="top:27.2cqw">has conferred upon</div><div class="dk-name">Gabriel Sanson</div><div class="dk-serif" style="top:38.3cqw">the degree of</div><div class="dk-deg">${esc(d.degree)}</div><div class="dk-field">${esc(d.field)}</div>${d.gpa ? `<div class="dk-gpa">GPA ${esc(d.gpa)}</div>` : ""}<div class="dk-seal">${seal()}<b>${esc(d.years.split(" ").pop() ?? "")}</b></div><div class="dk-sig l">${squiggle(1)}${esc(d.dates)}</div><div class="dk-sig r">${squiggle(4)}${esc(d.location || d.years)}</div>`,
  );
  e.style.setProperty("--deep", deep);
  e.style.setProperty("--gold", gold);
  return e;
}
/** The natural one-line width of an element's text. */
function textW(e: HTMLElement) {
  const w0 = e.style.width;
  e.style.width = "max-content";
  const r = e.offsetWidth;
  e.style.width = w0;
  return r;
}
/** Keeps a long school name on one line. */
export function fitDiploma(root: HTMLElement) {
  const s = root.querySelector<HTMLElement>(".dk-school");
  if (!s) return;
  let z = 4.5;
  s.style.setProperty("--sz", `${z}cqw`);
  const avail = s.clientWidth;
  while (textW(s) > avail + 1 && z > 2.4) {
    z -= 0.1;
    s.style.setProperty("--sz", `${z.toFixed(2)}cqw`);
  }
}
export function titleView(text: string, num: string, accent: string) {
  const e = el("div", "dk-title", `<div class="dk-tchip"><span class="dk-tnum">${esc(num)}</span><span class="dk-tword">${esc(text)}</span></div>`);
  e.style.setProperty("--acc", accent);
  return e;
}
/** Fits the title on one line; returns how much of the width its plate covers. */
export function fitTitle(root: HTMLElement) {
  const w = root.querySelector<HTMLElement>(".dk-tword");
  const chip = root.querySelector<HTMLElement>(".dk-tchip");
  if (!w || !chip) return 0.5;
  let z = 9.6;
  root.style.setProperty("--tsz", `${z}cqw`);
  const max = root.clientWidth * 0.86;
  while (textW(w) > max && z > 4) {
    z -= 0.2;
    root.style.setProperty("--tsz", `${z.toFixed(2)}cqw`);
  }
  return Math.min(1, chip.offsetWidth / Math.max(1, root.clientWidth));
}
export { DISPLAY as FONT_DISPLAY_DOM };
