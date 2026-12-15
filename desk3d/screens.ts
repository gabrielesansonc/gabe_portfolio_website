// Everything the desk draws on its own screens, phone, diplomas and the
// section titles that fly past the camera. All canvas-drawn.
import * as THREE from "three";

export const FONT_UI = `"Be Vietnam Pro", system-ui, sans-serif`;
export const FONT_DISPLAY = `"Gabarito Variable", "Gabarito", "Be Vietnam Pro", system-ui, sans-serif`;
export const FONT_MONO = `"JetBrains Mono", "SFMono-Regular", Menlo, Consolas, monospace`;

export type Job = { company: string; position: string; dates: string; points: string[] };
export type PhoneItem = { name: string; summary: string; image: string; url: string; source: string };
export type About = { name: string; role: string; text: string; lines: string[] };
export type Degree = { school: string; degree: string; field: string; years: string; dates: string; gpa: string; location: string; logo: string; primary: string; secondary: string };

export function makeCanvas(w: number, h: number) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  return { c, g: c.getContext("2d")! };
}
export function texFrom(c: HTMLCanvasElement, wrap = false) {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 16;
  if (wrap) t.wrapT = THREE.RepeatWrapping;
  return t;
}

function rr(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  g.beginPath();
  g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r);
  g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r);
  g.arcTo(x, y, x + w, y, r);
  g.closePath();
}

/** Wraps text into lines that fit maxW. */
export function wrap(g: CanvasRenderingContext2D, text: string, maxW: number): string[] {
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let line = "";
  for (const w of words) {
    const t = line ? `${line} ${w}` : w;
    if (g.measureText(t).width > maxW && line) {
      lines.push(line);
      line = w;
    } else line = t;
  }
  if (line) lines.push(line);
  return lines;
}

// ---------- Code ----------
export const CODE = `import numpy as np
import pandas as pd
from sklearn.linear_model import LogisticRegression
from sklearn.model_selection import cross_val_score

# Expected goals: how likely is a shot to go in?
shots = pd.read_parquet("shots_2024.parquet")
shots["dist"] = np.hypot(105 - shots.x, 34 - shots.y)
shots["angle"] = np.arctan2(7.32 * (105 - shots.x),
                            (105 - shots.x) ** 2 + (34 - shots.y) ** 2)

features = ["dist", "angle", "header", "big_chance"]
xg = LogisticRegression(max_iter=500)
print(cross_val_score(xg, shots[features], shots.goal).mean())

def simulate_match(home, away, n=10_000):
    """Monte Carlo a match from each side's expected goals."""
    h = np.random.poisson(home.xg, n)
    a = np.random.poisson(away.xg, n)
    return {"home": (h > a).mean(),
            "draw": (h == a).mean(),
            "away": (h < a).mean()}

def world_cup(groups, rounds=7, runs=50_000):
    wins = {team: 0 for g in groups for team in g}
    for _ in range(runs):
        champion = play_tournament(groups, rounds)
        wins[champion] += 1
    return pd.Series(wins).div(runs).sort_values()

# Portfolio: risk vs return
returns = prices.pct_change().dropna()
mu, cov = returns.mean() * 252, returns.cov() * 252
w = np.random.dirichlet(np.ones(len(mu)), 5_000)
risk = np.sqrt(np.einsum("ij,jk,ik->i", w, cov, w))
sharpe = (w @ mu) / risk
best = w[sharpe.argmax()]

# Churn drivers from customer comments
topics = llm.extract(comments, schema=Issues)
model = LogisticRegression().fit(topics, churned)
drivers = pd.Series(model.coef_[0], topics.columns)
print(drivers.sort_values(ascending=False).head(5))
`;
export const KW = new Set(["import", "from", "as", "def", "return", "for", "in", "if", "else", "print", "True", "False", "None", "lambda", "with"]);
export const C = { text: "#d7e0f5", kw: "#ff7ab8", str: "#b8f06a", num: "#ffcf5c", com: "#6b7a99", fn: "#6cb6ff", op: "#9fb0d0", ln: "#3d4a66" };

function drawCodeLine(g: CanvasRenderingContext2D, line: string, x: number, y: number) {
  if (line.trim().startsWith("#")) {
    g.fillStyle = C.com;
    g.fillText(line, x, y);
    return;
  }
  const re = /("[^"]*"|'[^']*'|\b\d[\d_.]*\b|\b[A-Za-z_]\w*\b|\s+|.)/g;
  let m: RegExpExecArray | null;
  let cx = x;
  while ((m = re.exec(line))) {
    const tok = m[0];
    let col = C.text;
    if (tok[0] === '"' || tok[0] === "'") col = C.str;
    else if (/^\d/.test(tok)) col = C.num;
    else if (KW.has(tok)) col = C.kw;
    else if (/^[A-Za-z_]/.test(tok) && line[re.lastIndex] === "(") col = C.fn;
    else if (/^[^\w\s]/.test(tok)) col = C.op;
    g.fillStyle = col;
    g.fillText(tok, cx, y);
    cx += g.measureText(tok).width;
  }
}

/** A tall, seamlessly repeating page of code (scrolled with the texture offset). */
export function codeColumn(w: number, size: number, gutter = true) {
  const lh0 = size * 1.55;
  const h = Math.round(CODE.split("\n").length * lh0);
  const { c, g } = makeCanvas(w, h);
  g.fillStyle = "#0d1322";
  g.fillRect(0, 0, w, h);
  g.font = `500 ${size}px ${FONT_MONO}`;
  g.textBaseline = "top";
  const lines = CODE.split("\n");
  const lh = lh0;
  const n = lines.length;
  const x0 = gutter ? size * 3.6 : size;
  for (let i = 0; i < n; i++) {
    const line = lines[i % lines.length];
    const y = i * lh + size * 0.3;
    if (gutter) {
      g.fillStyle = C.ln;
      g.textAlign = "right";
      g.fillText(String((i % lines.length) + 1), size * 2.6, y);
      g.textAlign = "left";
    }
    drawCodeLine(g, line, x0, y);
  }
  return c;
}

/** The wide editor on the curved monitor: file tree, code, and a little live chart. */
export function editorChrome(w: number, h: number, accent: string, t: number) {
  const { c, g } = makeCanvas(w, h);
  paintEditor(g, w, h, accent, t);
  return c;
}
export function paintEditor(g: CanvasRenderingContext2D, w: number, h: number, accent: string, t: number) {
  g.clearRect(0, 0, w, h);
  // side bar
  const sb = w * 0.16;
  g.fillStyle = "#0a0f1c";
  g.fillRect(0, 0, sb, h);
  g.font = `600 ${h * 0.035}px ${FONT_UI}`;
  g.textBaseline = "middle";
  g.fillStyle = "#7f8db0";
  g.fillText("EXPLORER", sb * 0.12, h * 0.08);
  const files = ["xg_model.py", "world_cup.py", "portfolio.py", "churn.ipynb", "README.md"];
  files.forEach((f, i) => {
    const y = h * (0.16 + i * 0.07);
    if (i === Math.floor(t / 6) % files.length) {
      g.fillStyle = "rgba(43,106,245,0.25)";
      g.fillRect(0, y - h * 0.03, sb, h * 0.06);
    }
    g.fillStyle = i === Math.floor(t / 6) % files.length ? "#ffffff" : "#8c98b8";
    g.font = `500 ${h * 0.032}px ${FONT_MONO}`;
    g.fillText(f, sb * 0.14, y);
  });
  // tab bar
  g.fillStyle = "#0a0f1c";
  g.fillRect(sb, 0, w - sb, h * 0.08);
  g.fillStyle = "#121a2e";
  g.fillRect(sb, 0, w * 0.15, h * 0.08);
  g.fillStyle = accent;
  g.fillRect(sb, h * 0.074, w * 0.15, h * 0.006);
  g.fillStyle = "#e6ecff";
  g.font = `500 ${h * 0.032}px ${FONT_MONO}`;
  g.fillText(files[Math.floor(t / 6) % files.length], sb + w * 0.015, h * 0.04);
  // chart panel on the right
  const px = w * 0.68;
  g.fillStyle = "#0a0f1c";
  g.fillRect(px, h * 0.08, w - px, h);
  g.fillStyle = "#8c98b8";
  g.font = `600 ${h * 0.032}px ${FONT_UI}`;
  g.fillText("simulate_match()", px + w * 0.02, h * 0.15);
  const bars = [
    ["home", 0.46 + Math.sin(t * 0.7) * 0.05, "#2B6AF5"],
    ["draw", 0.27 + Math.sin(t * 0.9 + 1) * 0.03, "#FFE600"],
    ["away", 0.27 - Math.sin(t * 0.7) * 0.05, "#FF7400"],
  ] as const;
  bars.forEach(([name, v, col], i) => {
    const y = h * (0.26 + i * 0.12);
    g.fillStyle = "#1a2440";
    rr(g, px + w * 0.02, y, w * 0.26, h * 0.06, h * 0.015);
    g.fill();
    g.fillStyle = col;
    rr(g, px + w * 0.02, y, w * 0.26 * v * 1.6, h * 0.06, h * 0.015);
    g.fill();
    g.fillStyle = "#e6ecff";
    g.font = `600 ${h * 0.03}px ${FONT_MONO}`;
    g.fillText(`${name} ${(v * 100).toFixed(1)}%`, px + w * 0.02, y - h * 0.025);
  });
  // sparkline
  g.strokeStyle = "#9FD800";
  g.lineWidth = h * 0.008;
  g.beginPath();
  for (let i = 0; i <= 40; i++) {
    const x = px + w * 0.02 + (i / 40) * w * 0.27;
    const y = h * 0.84 - (Math.sin(i * 0.5 + t) * 0.5 + Math.sin(i * 0.17 + t * 0.4) * 0.5 + 1) * h * 0.06;
    if (i) g.lineTo(x, y);
    else g.moveTo(x, y);
  }
  g.stroke();
  g.fillStyle = "#6b7a99";
  g.font = `500 ${h * 0.028}px ${FONT_MONO}`;
  g.fillText("sharpe ratio, rolling", px + w * 0.02, h * 0.92);
}

// ---------- Experience ----------
function chrome(g: CanvasRenderingContext2D, w: number, title: string, s: number) {
  g.fillStyle = "#0a0f1c";
  g.fillRect(0, 0, w, s * 2.2);
  ["#ff5f57", "#febc2e", "#28c840"].forEach((col, i) => {
    g.fillStyle = col;
    g.beginPath();
    g.arc(s * (1.2 + i * 1.1), s * 1.1, s * 0.36, 0, Math.PI * 2);
    g.fill();
  });
  g.fillStyle = "#8c98b8";
  g.font = `500 ${s * 0.8}px ${FONT_MONO}`;
  g.textBaseline = "middle";
  g.textAlign = "center";
  g.fillText(title, w / 2, s * 1.1);
  g.textAlign = "left";
}

function bg(g: CanvasRenderingContext2D, w: number, h: number) {
  const gr = g.createLinearGradient(0, 0, 0, h);
  gr.addColorStop(0, "#0f1a33");
  gr.addColorStop(1, "#0a1226");
  g.fillStyle = gr;
  g.fillRect(0, 0, w, h);
}

/** The list of jobs, the active one lit up. */
export function paintXpList(g: CanvasRenderingContext2D, w: number, h: number, jobs: Job[], active: number, accent: string) {
  bg(g, w, h);
  const s = w / 24;
  chrome(g, w, "~/experience", s);
  g.textBaseline = "alphabetic";
  g.fillStyle = "#7f8db0";
  g.font = `700 ${s * 0.85}px ${FONT_UI}`;
  g.fillText("WHERE I'VE WORKED", s * 1.2, s * 4.2);
  const top = s * 5.4;
  const rowH = Math.min(s * 6.2, (h - top - s) / jobs.length);
  jobs.forEach((j, i) => {
    const y = top + i * rowH;
    const on = i === active;
    // timeline
    g.strokeStyle = "#26324f";
    g.lineWidth = s * 0.12;
    g.beginPath();
    g.moveTo(s * 1.9, y);
    g.lineTo(s * 1.9, y + rowH);
    g.stroke();
    g.fillStyle = on ? accent : "#3a4766";
    g.beginPath();
    g.arc(s * 1.9, y + s * 1.5, on ? s * 0.55 : s * 0.38, 0, Math.PI * 2);
    g.fill();
    if (on) {
      g.fillStyle = "rgba(43,106,245,0.16)";
      rr(g, s * 3, y + s * 0.2, w - s * 4, rowH - s * 0.6, s * 0.6);
      g.fill();
      g.strokeStyle = accent;
      g.lineWidth = s * 0.1;
      g.stroke();
    }
    g.fillStyle = on ? "#ffffff" : "#9aa7c7";
    g.font = `800 ${s * (on ? 1.55 : 1.35)}px ${FONT_DISPLAY}`;
    g.fillText(j.company, s * 3.8, y + s * 2.1);
    g.fillStyle = on ? "#d7e0f5" : "#6f7d9e";
    g.font = `500 ${s * 0.95}px ${FONT_UI}`;
    g.fillText(j.position, s * 3.8, y + s * 3.5);
    g.fillStyle = on ? accent : "#56637f";
    g.font = `600 ${s * 0.8}px ${FONT_MONO}`;
    g.fillText(j.dates, s * 3.8, y + s * 4.7);
  });
}

/** One job in full, sized to fit. */
export function paintXpDetail(g: CanvasRenderingContext2D, w: number, h: number, jobs: Job[], active: number, accent: string, tall: boolean) {
  bg(g, w, h);
  const j = jobs[Math.max(0, Math.min(jobs.length - 1, active))];
  const s = tall ? w / 22 : h / 22;
  chrome(g, w, `${j.company.toLowerCase().replace(/\s+/g, "_")}.md`, s);
  g.textBaseline = "alphabetic";
  const x = s * 1.4;
  const maxW = w - s * 2.8;
  g.fillStyle = accent;
  g.font = `700 ${s * 0.85}px ${FONT_MONO}`;
  g.fillText(`${String(active + 1).padStart(2, "0")} / ${String(jobs.length).padStart(2, "0")}   ${j.dates.toUpperCase()}`, x, s * 4.2);
  g.fillStyle = "#ffffff";
  g.font = `800 ${s * 2.4}px ${FONT_DISPLAY}`;
  g.fillText(j.company, x, s * 7);
  g.fillStyle = "#c9d4f0";
  g.font = `500 ${s * 1.15}px ${FONT_UI}`;
  g.fillText(j.position, x, s * 8.7);
  // bullets, shrinking until they fit
  let size = s * 0.98;
  const top = s * 10.4;
  const bottom = h - s * (tall ? 2.6 : 1.2);
  for (let tries = 0; tries < 12; tries++) {
    g.font = `400 ${size}px ${FONT_UI}`;
    let total = 0;
    for (const p of j.points) total += wrap(g, p, maxW - size * 1.4).length * size * 1.38 + size * 0.7;
    if (top + total <= bottom) break;
    size *= 0.92;
  }
  let y = top;
  for (const p of j.points) {
    const lines = wrap(g, p, maxW - size * 1.4);
    g.fillStyle = accent;
    g.beginPath();
    g.arc(x + size * 0.35, y + size * 0.62, size * 0.2, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = "#dfe6f7";
    for (const l of lines) {
      y += size * 1.38;
      g.fillText(l, x + size * 1.2, y - size * 0.3);
    }
    y += size * 0.7;
  }
  if (tall) {
    // job dots at the bottom
    jobs.forEach((_, i) => {
      g.fillStyle = i === active ? accent : "#33405f";
      g.beginPath();
      g.arc(w / 2 + (i - (jobs.length - 1) / 2) * s * 1.4, h - s * 1.3, s * 0.32, 0, Math.PI * 2);
      g.fill();
    });
  }
}

// ---------- Phone ----------
export type Rect = [number, number, number, number];
export type Buttons = { open?: Rect; source?: Rect };

function buttons(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, accent: string, it: PhoneItem, size: number): Buttons {
  const out: Buttons = {};
  const gap = h * 0.3;
  const both = !!it.source && !!it.url;
  const ow = both ? w * 0.6 - gap / 2 : w;
  g.textAlign = "center";
  g.textBaseline = "middle";
  if (it.url) {
    g.fillStyle = accent;
    rr(g, x, y, ow, h, h / 2);
    g.fill();
    g.fillStyle = "#0A192F";
    g.font = `700 ${size}px ${FONT_UI}`;
    g.fillText("Open project  ↗", x + ow / 2, y + h / 2 + 1);
    out.open = [x, y, ow, h];
  }
  if (it.source) {
    const sx = it.url ? x + ow + gap : x;
    const sw = x + w - sx;
    g.strokeStyle = "rgba(255,255,255,0.85)";
    g.lineWidth = Math.max(3, h * 0.05);
    rr(g, sx, y, sw, h, h / 2);
    g.stroke();
    g.fillStyle = "#ffffff";
    g.font = `600 ${size}px ${FONT_UI}`;
    g.fillText("Source", sx + sw / 2, y + h / 2 + 1);
    out.source = [sx, y, sw, h];
  }
  g.textAlign = "left";
  g.textBaseline = "alphabetic";
  return out;
}

function cover(g: CanvasRenderingContext2D, img: HTMLImageElement | null, x: number, y: number, w: number, h: number, r: number) {
  g.save();
  rr(g, x, y, w, h, r);
  g.clip();
  g.fillStyle = "#1b2747";
  g.fillRect(x, y, w, h);
  if (img) {
    const k = Math.max(w / img.width, h / img.height);
    g.drawImage(img, x + (w - img.width * k) / 2, y + (h - img.height * k) / 2, img.width * k, img.height * k);
  }
  g.restore();
}

export function paintPhone(g: CanvasRenderingContext2D, w: number, h: number, items: PhoneItem[], imgs: (HTMLImageElement | null)[], active: number, accent: string): Buttons {
  const it = items[active];
  const s = w / 20;
  const gr = g.createLinearGradient(0, 0, 0, h);
  gr.addColorStop(0, "#16264a");
  gr.addColorStop(1, "#0A192F");
  g.fillStyle = gr;
  g.fillRect(0, 0, w, h);
  // status bar
  g.fillStyle = "#e6ecff";
  g.font = `600 ${s * 1}px ${FONT_UI}`;
  g.textBaseline = "middle";
  g.fillText("9:41", s * 1.6, s * 1.6);
  g.fillRect(w - s * 4, s * 1.25, s * 2.2, s * 0.75);
  g.fillStyle = "#000";
  rr(g, w / 2 - s * 3, s * 0.7, s * 6, s * 1.7, s * 0.85);
  g.fill();
  // app header with page dots
  g.textBaseline = "alphabetic";
  g.fillStyle = accent;
  g.font = `700 ${s * 0.9}px ${FONT_MONO}`;
  g.fillText("FINANCE", s * 1.4, s * 4.6);
  for (let i = 0; i < items.length; i++) {
    g.fillStyle = i === active ? accent : "rgba(255,255,255,0.3)";
    rr(g, w - s * 1.4 - (items.length - i) * s * 1.5 + s * 0.3, s * 4.0, i === active ? s * 1.2 : s * 0.6, s * 0.6, s * 0.3);
    g.fill();
  }
  g.fillStyle = "#ffffff";
  g.font = `800 ${s * 1.75}px ${FONT_DISPLAY}`;
  let y = s * 6.8;
  for (const l of wrap(g, it.name, w - s * 2.8).slice(0, 3)) {
    g.fillText(l, s * 1.4, y);
    y += s * 2;
  }
  const cy = y + s * 0.2;
  const ch = h * 0.38;
  cover(g, imgs[active], s * 1.4, cy, w - s * 2.8, ch, s * 1.2);
  y = cy + ch + s * 2;
  g.fillStyle = "#c9d4f0";
  g.font = `400 ${s * 1}px ${FONT_UI}`;
  for (const l of wrap(g, it.summary, w - s * 2.8).slice(0, 4)) {
    g.fillText(l, s * 1.4, y);
    y += s * 1.45;
  }
  const b = buttons(g, s * 1.4, h - s * 5.4, w - s * 2.8, s * 2.6, accent, it, s * 1.0);
  // home bar
  g.fillStyle = "rgba(255,255,255,0.6)";
  rr(g, w / 2 - s * 3, h - s * 1.3, s * 6, s * 0.3, s * 0.15);
  g.fill();
  return b;
}

// ---------- Project cards that float over the ball ----------
export function paintProjectCard(g: CanvasRenderingContext2D, w: number, h: number, it: PhoneItem, img: HTMLImageElement | null, idx: number, n: number, accent: string, label: string): Buttons {
  g.clearRect(0, 0, w, h);
  const pad = w * 0.055;
  const r = w * 0.06;
  // glass body
  const gr = g.createLinearGradient(0, 0, w, h);
  gr.addColorStop(0, "rgba(28,48,92,0.97)");
  gr.addColorStop(1, "rgba(10,25,47,0.97)");
  g.fillStyle = gr;
  rr(g, 6, 6, w - 12, h - 12, r);
  g.fill();
  // accent rim and an inner hairline
  g.strokeStyle = accent;
  g.lineWidth = 8;
  rr(g, 6, 6, w - 12, h - 12, r);
  g.stroke();
  g.strokeStyle = "rgba(255,255,255,0.18)";
  g.lineWidth = 2;
  rr(g, 20, 20, w - 40, h - 40, r * 0.8);
  g.stroke();
  // header
  g.textBaseline = "alphabetic";
  g.fillStyle = accent;
  g.font = `700 ${w * 0.036}px ${FONT_MONO}`;
  g.fillText(label.toUpperCase(), pad, pad + w * 0.05);
  g.textAlign = "right";
  g.fillStyle = "rgba(255,255,255,0.75)";
  g.fillText(`${String(idx + 1).padStart(2, "0")} / ${String(n).padStart(2, "0")}`, w - pad, pad + w * 0.05);
  g.textAlign = "left";
  const iy = pad + w * 0.09;
  const ih = h * 0.38;
  cover(g, img, pad, iy, w - pad * 2, ih, r * 0.6);
  let y = iy + ih + w * 0.1;
  g.fillStyle = "#ffffff";
  let size = w * 0.068;
  g.font = `800 ${size}px ${FONT_DISPLAY}`;
  let lines = wrap(g, it.name, w - pad * 2);
  while (lines.length > 2 && size > w * 0.05) {
    size -= 2;
    g.font = `800 ${size}px ${FONT_DISPLAY}`;
    lines = wrap(g, it.name, w - pad * 2);
  }
  for (const l of lines.slice(0, 2)) {
    g.fillText(l, pad, y);
    y += size * 1.12;
  }
  y += w * 0.02;
  g.fillStyle = "#c9d4f0";
  g.font = `400 ${w * 0.038}px ${FONT_UI}`;
  for (const l of wrap(g, it.summary, w - pad * 2).slice(0, 3)) {
    g.fillText(l, pad, y);
    y += w * 0.054;
  }
  return buttons(g, pad, h - pad - w * 0.12, w - pad * 2, w * 0.12, accent, it, w * 0.04);
}

// ---------- Experience as one long document that scrolls on the monitor ----------
export const DOC_BG = "#0c162d";
export type XpDoc = { c: HTMLCanvasElement; starts: number[]; headerH: number };

/** Header bar of the scrolling document (stays put while the page scrolls). */
export function paintDocHeader(g: CanvasRenderingContext2D, w: number, h: number, s: number, title: string) {
  g.fillStyle = DOC_BG;
  g.fillRect(0, 0, w, h);
  chrome(g, w, title, s);
  return s * 2.2;
}

/** All jobs stacked in one tall canvas, like a README you scroll through. */
export function paintXpDoc(jobs: Job[], w: number, viewH: number, tall: boolean, accent: string, maxH: number): XpDoc {
  let s = tall ? w / 22 : w / 46;
  const scratch = makeCanvas(8, 8).g;
  const layout = (sz: number, g: CanvasRenderingContext2D, draw: boolean) => {
    const x = sz * 1.6;
    const maxW = w - sz * 3.4;
    let y = sz * 1.4;
    const starts: number[] = [];
    if (draw) {
      g.fillStyle = "#7f8db0";
      g.font = `700 ${sz * 0.85}px ${FONT_MONO}`;
      g.textBaseline = "alphabetic";
    }
    y += sz * 1.2;
    if (draw) g.fillText("# WHERE I'VE WORKED", x, y);
    y += sz * 1.6;
    jobs.forEach((j, i) => {
      starts.push(y - sz * 0.6);
      y += sz * 1.1;
      if (draw) {
        // timeline rail and node
        g.fillStyle = accent;
        g.beginPath();
        g.arc(x - sz * 0.75, y - sz * 0.3, sz * 0.3, 0, Math.PI * 2);
        g.fill();
        g.fillStyle = accent;
        g.font = `700 ${sz * 0.85}px ${FONT_MONO}`;
        g.fillText(`${String(i + 1).padStart(2, "0")} / ${String(jobs.length).padStart(2, "0")}   ${j.dates.toUpperCase()}`, x, y);
      }
      y += sz * 2.8;
      if (draw) {
        g.fillStyle = "#ffffff";
        g.font = `800 ${sz * 2.3}px ${FONT_DISPLAY}`;
        g.fillText(j.company, x, y);
      }
      y += sz * 1.7;
      if (draw) {
        g.fillStyle = "#c9d4f0";
        g.font = `500 ${sz * 1.15}px ${FONT_UI}`;
        g.fillText(j.position, x, y);
      }
      y += sz * 1.0;
      const fs = sz * 1.0;
      g.font = `400 ${fs}px ${FONT_UI}`;
      for (const p of j.points) {
        const lines = wrap(g, p, maxW - fs * 1.4);
        if (draw) {
          g.fillStyle = accent;
          g.beginPath();
          g.arc(x + fs * 0.35, y + fs * 0.98, fs * 0.2, 0, Math.PI * 2);
          g.fill();
          g.fillStyle = "#dfe6f7";
        }
        for (const l of lines) {
          y += fs * 1.42;
          if (draw) g.fillText(l, x + fs * 1.2, y);
        }
        y += fs * 0.7;
      }
      y += sz * 1.4;
      if (draw && i < jobs.length - 1) {
        g.strokeStyle = "rgba(127,141,176,0.25)";
        g.lineWidth = Math.max(2, sz * 0.06);
        g.setLineDash([sz * 0.5, sz * 0.4]);
        g.beginPath();
        g.moveTo(x, y);
        g.lineTo(w - x, y);
        g.stroke();
        g.setLineDash([]);
      }
      y += sz * 1.4;
    });
    if (draw) {
      g.fillStyle = "#56637f";
      g.font = `600 ${sz * 0.8}px ${FONT_MONO}`;
      g.fillText("-- end of file --", x, y + sz);
    }
    // room so the last job can scroll up into full view
    y += Math.max(sz * 3, viewH * 0.35);
    return { h: Math.ceil(y), starts };
  };
  let m = layout(s, scratch, false);
  if (m.h > maxH) {
    s *= (maxH / m.h) * 0.98;
    m = layout(s, scratch, false);
  }
  const { c, g } = makeCanvas(w, Math.min(maxH, m.h));
  g.fillStyle = DOC_BG;
  g.fillRect(0, 0, w, c.height);
  // a faint timeline down the left
  g.fillStyle = "rgba(43,106,245,0.18)";
  g.fillRect(s * 0.85 - s * 0.05, s * 4, s * 0.1, c.height - s * 8);
  const out = layout(s, g, true);
  return { c, starts: out.starts, headerH: 0 };
}

// ---------- About me card that rises out of the photo frame ----------
export function paintAboutCard(g: CanvasRenderingContext2D, w: number, h: number, a: About, accent: string) {
  g.clearRect(0, 0, w, h);
  const pad = w * 0.06;
  const r = w * 0.05;
  const gr = g.createLinearGradient(0, 0, w, h);
  gr.addColorStop(0, "rgba(28,48,92,0.97)");
  gr.addColorStop(1, "rgba(10,25,47,0.97)");
  g.fillStyle = gr;
  rr(g, 6, 6, w - 12, h - 12, r);
  g.fill();
  g.strokeStyle = accent;
  g.lineWidth = 8;
  rr(g, 6, 6, w - 12, h - 12, r);
  g.stroke();
  g.strokeStyle = "rgba(255,255,255,0.18)";
  g.lineWidth = 2;
  rr(g, 20, 20, w - 40, h - 40, r * 0.8);
  g.stroke();
  g.textBaseline = "alphabetic";
  g.fillStyle = accent;
  g.font = `700 ${w * 0.03}px ${FONT_MONO}`;
  g.fillText("ABOUT ME", pad, pad + w * 0.04);
  let y = pad + w * 0.13;
  g.fillStyle = "#ffffff";
  g.font = `800 ${w * 0.075}px ${FONT_DISPLAY}`;
  g.fillText(a.name, pad, y);
  // role chip
  y += w * 0.03;
  g.font = `700 ${w * 0.03}px ${FONT_UI}`;
  const rw = g.measureText(a.role).width + w * 0.05;
  g.fillStyle = "#FFE600";
  rr(g, pad, y, rw, w * 0.052, w * 0.026);
  g.fill();
  g.fillStyle = "#0A192F";
  g.fillText(a.role, pad + w * 0.025, y + w * 0.037);
  y += w * 0.052 + w * 0.065;
  // the paragraph, shrinking until everything fits
  const lineGap = 1.42;
  let fs = w * 0.034;
  const maxW = w - pad * 2;
  const fits = (size: number) => {
    g.font = `400 ${size}px ${FONT_UI}`;
    let hh = wrap(g, a.text, maxW).length * size * lineGap + size * 0.9;
    g.font = `500 ${size * 0.9}px ${FONT_UI}`;
    for (const l of a.lines) hh += wrap(g, l, maxW - size * 1.4).length * size * 0.9 * lineGap + size * 0.4;
    return y + hh <= h - pad;
  };
  while (!fits(fs) && fs > w * 0.02) fs *= 0.95;
  g.fillStyle = "#e3e9f8";
  g.font = `400 ${fs}px ${FONT_UI}`;
  for (const l of wrap(g, a.text, maxW)) {
    g.fillText(l, pad, y);
    y += fs * lineGap;
  }
  y += fs * 0.5;
  g.strokeStyle = "rgba(127,141,176,0.3)";
  g.lineWidth = 2;
  g.beginPath();
  g.moveTo(pad, y - fs * 0.6);
  g.lineTo(w - pad, y - fs * 0.6);
  g.stroke();
  y += fs * 0.4;
  const ls = fs * 0.9;
  a.lines.forEach((line) => {
    g.fillStyle = accent;
    g.beginPath();
    g.arc(pad + ls * 0.35, y - ls * 0.35, ls * 0.22, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = "#aebbd9";
    g.font = `500 ${ls}px ${FONT_UI}`;
    for (const l of wrap(g, line, maxW - fs * 1.4)) {
      g.fillText(l, pad + fs * 1.2, y);
      y += ls * lineGap;
    }
    y += fs * 0.4;
  });
}

// ---------- School emblems (drawn, not the official artwork) ----------
function emblemGT(g: CanvasRenderingContext2D, x: number, y: number, s: number) {
  g.save();
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.lineJoin = "round";
  g.font = `900 ${s}px Georgia, "Times New Roman", serif`;
  const layer = (ch: string, cx: number) => {
    g.strokeStyle = "#003057";
    g.lineWidth = s * 0.17;
    g.strokeText(ch, cx, y);
    g.strokeStyle = "#ffffff";
    g.lineWidth = s * 0.08;
    g.strokeText(ch, cx, y);
    const gr = g.createLinearGradient(0, y - s / 2, 0, y + s / 2);
    gr.addColorStop(0, "#d6c58a");
    gr.addColorStop(1, "#a8954f");
    g.fillStyle = gr;
    g.fillText(ch, cx, y);
  };
  layer("G", x - s * 0.24);
  layer("T", x + s * 0.27);
  g.restore();
}

function emblemPSU(g: CanvasRenderingContext2D, x: number, y: number, s: number) {
  g.save();
  const w = s * 0.82;
  const h = s;
  const shield = () => {
    g.beginPath();
    g.moveTo(x - w / 2, y - h / 2);
    g.quadraticCurveTo(x, y - h / 2 - h * 0.08, x + w / 2, y - h / 2);
    g.lineTo(x + w / 2, y + h * 0.05);
    g.quadraticCurveTo(x + w / 2, y + h * 0.36, x, y + h / 2);
    g.quadraticCurveTo(x - w / 2, y + h * 0.36, x - w / 2, y + h * 0.05);
    g.closePath();
  };
  shield();
  g.fillStyle = "#1E407C";
  g.fill();
  g.lineWidth = s * 0.035;
  g.strokeStyle = "#0b2350";
  g.stroke();
  g.save();
  g.translate(x, y);
  g.scale(0.86, 0.86);
  g.translate(-x, -y);
  shield();
  g.strokeStyle = "rgba(255,255,255,0.9)";
  g.lineWidth = s * 0.025;
  g.stroke();
  g.restore();
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.fillStyle = "#ffffff";
  g.font = `800 ${s * 0.4}px Georgia, "Times New Roman", serif`;
  g.fillText("PS", x, y - h * 0.04);
  g.font = `700 ${s * 0.1}px ${FONT_UI}`;
  g.fillText("1855", x, y + h * 0.24);
  g.restore();
}

// ---------- Diploma ----------
export function diplomaTex(d: Degree, logo?: HTMLImageElement | null) {
  const w = 2048;
  const h = 1536;
  const { c, g } = makeCanvas(w, h);
  const ink = "#2a2620";
  const soft = "#5b5346";
  const deep = d.logo === "georgia-tech" ? "#003057" : d.logo === "penn-state" ? "#1E407C" : d.secondary;
  const gold = d.logo === "georgia-tech" ? "#8f7d3c" : d.primary;
  // paper
  const gr = g.createRadialGradient(w / 2, h / 2, h * 0.2, w / 2, h / 2, w * 0.7);
  gr.addColorStop(0, "#fffbf2");
  gr.addColorStop(1, "#efe3c8");
  g.fillStyle = gr;
  g.fillRect(0, 0, w, h);
  // borders
  g.strokeStyle = deep;
  g.lineWidth = 34;
  g.strokeRect(56, 56, w - 112, h - 112);
  g.strokeStyle = gold;
  g.lineWidth = 8;
  g.strokeRect(112, 112, w - 224, h - 224);
  g.lineWidth = 3;
  g.strokeRect(128, 128, w - 256, h - 256);
  // emblem
  if (logo && logo.naturalWidth) {
    // The school's own logo, fitted in the emblem's space.
    const k = Math.min(500 / logo.naturalWidth, 290 / logo.naturalHeight);
    const lw = logo.naturalWidth * k;
    const lh = logo.naturalHeight * k;
    g.drawImage(logo, w / 2 - lw / 2, 290 - lh / 2, lw, lh);
  } else if (d.logo === "georgia-tech") emblemGT(g, w / 2, 290, 230);
  else if (d.logo === "penn-state") emblemPSU(g, w / 2, 290, 250);
  g.textAlign = "center";
  g.textBaseline = "alphabetic";
  g.fillStyle = deep;
  let size = 92;
  g.font = `800 ${size}px ${FONT_DISPLAY}`;
  while (g.measureText(d.school).width > w - 420) {
    size -= 4;
    g.font = `800 ${size}px ${FONT_DISPLAY}`;
  }
  g.fillText(d.school, w / 2, 520);
  g.fillStyle = soft;
  g.font = `italic 400 46px Georgia, serif`;
  g.fillText("has conferred upon", w / 2, 610);
  g.fillStyle = ink;
  g.font = `italic 700 128px Georgia, serif`;
  g.fillText("Gabriel Sanson", w / 2, 750);
  g.fillStyle = soft;
  g.font = `italic 400 46px Georgia, serif`;
  g.fillText("the degree of", w / 2, 830);
  g.fillStyle = deep;
  g.font = `800 84px ${FONT_DISPLAY}`;
  g.fillText(d.degree, w / 2, 935);
  g.fillStyle = gold;
  g.font = `700 70px ${FONT_DISPLAY}`;
  g.fillText(d.field, w / 2, 1022);
  // GPA ribbon
  if (d.gpa) {
    const label = `GPA ${d.gpa}`;
    g.font = `800 60px ${FONT_DISPLAY}`;
    const tw = g.measureText(label).width + 110;
    g.fillStyle = deep;
    rr(g, w / 2 - tw / 2, 1068, tw, 96, 48);
    g.fill();
    g.fillStyle = "#ffffff";
    g.textBaseline = "middle";
    g.fillText(label, w / 2, 1118);
    g.textBaseline = "alphabetic";
  }
  // seal in the middle of the bottom row
  const sx = w / 2;
  const sy = 1290;
  g.fillStyle = gold;
  g.beginPath();
  for (let i = 0; i < 48; i++) {
    const a = (i / 48) * Math.PI * 2;
    const r = i % 2 ? 92 : 106;
    g.lineTo(sx + Math.cos(a) * r, sy + Math.sin(a) * r);
  }
  g.closePath();
  g.fill();
  g.strokeStyle = "rgba(255,255,255,0.75)";
  g.lineWidth = 4;
  g.beginPath();
  g.arc(sx, sy, 72, 0, Math.PI * 2);
  g.stroke();
  g.fillStyle = "#ffffff";
  g.textAlign = "center";
  g.font = `800 46px ${FONT_DISPLAY}`;
  g.fillText(d.years.split(" ").pop() ?? "", sx, sy + 16);
  // signature lines with the dates and place under them
  g.strokeStyle = "#8b8170";
  g.lineWidth = 3;
  const cols = [w * 0.24, w * 0.76];
  for (const x of cols) {
    g.beginPath();
    g.moveTo(x - 260, 1300);
    g.lineTo(x + 260, 1300);
    g.stroke();
  }
  g.strokeStyle = "#3b4a7a";
  g.lineWidth = 5;
  for (const x of cols) {
    g.beginPath();
    for (let i = 0; i <= 36; i++) {
      const px = x - 200 + i * 11;
      const py = 1262 + Math.sin(i * 0.85 + x) * 22 * Math.sin((i / 36) * Math.PI);
      if (i) g.lineTo(px, py);
      else g.moveTo(px, py);
    }
    g.stroke();
  }
  g.fillStyle = ink;
  g.font = `600 44px ${FONT_UI}`;
  g.fillText(d.dates, cols[0], 1365);
  g.fillText(d.location || d.years, cols[1], 1365);
  return texFrom(c);
}

// ---------- Section titles ----------
export function titleTex(text: string, num: string, accent: string) {
  const w = 3072;
  const h = 768;
  const { c, g } = makeCanvas(w, h);
  g.textAlign = "center";
  g.textBaseline = "middle";
  const t = text.toUpperCase();
  let size = 300;
  g.font = `800 ${size}px ${FONT_DISPLAY}`;
  while (g.measureText(t).width > w * 0.86) {
    size -= 10;
    g.font = `800 ${size}px ${FONT_DISPLAY}`;
  }
  const tw = g.measureText(t).width;
  // number tag in a small accent pill
  g.font = `800 84px ${FONT_MONO}`;
  const nw = g.measureText(num).width + 70;
  g.fillStyle = accent;
  rr(g, w / 2 - nw / 2, h * 0.1, nw, 120, 60);
  g.fill();
  g.fillStyle = "#0A192F";
  g.fillText(num, w / 2, h * 0.1 + 64);
  // soft drop shadow, then a cream face
  g.font = `800 ${size}px ${FONT_DISPLAY}`;
  g.shadowColor = "rgba(10,25,47,0.6)";
  g.shadowBlur = 36;
  g.shadowOffsetY = 18;
  g.fillStyle = "#FFF4E0";
  g.fillText(t, w / 2, h * 0.58);
  g.shadowColor = "transparent";
  g.shadowBlur = 0;
  g.shadowOffsetY = 0;
  g.fillText(t, w / 2, h * 0.58);
  // accent bar under the words
  g.fillStyle = accent;
  rr(g, w / 2 - Math.min(tw, w * 0.5) * 0.18, h * 0.58 + size * 0.5, Math.min(tw, w * 0.5) * 0.36, 22, 11);
  g.fill();
  const tex = texFrom(c);
  // A soft dark plate that sits behind the title once it docks in the corner,
  // so it reads on a light wall or a busy screen.
  const pw = Math.min(w, Math.max(tw, nw) + 220);
  const { c: pc, g: pg } = makeCanvas(1024, 256);
  const grad = pg.createLinearGradient(0, 0, 1024, 0);
  grad.addColorStop(0, "rgba(10,25,47,0.78)");
  grad.addColorStop(0.75, "rgba(10,25,47,0.6)");
  grad.addColorStop(1, "rgba(10,25,47,0.0)");
  pg.fillStyle = grad;
  rr(pg, 0, 0, 1024, 256, 64);
  pg.fill();
  const plate = texFrom(pc);
  return { tex, aspect: w / h, frac: pw / w, plate };
}
