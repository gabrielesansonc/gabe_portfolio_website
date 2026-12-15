// Everything the desk draws on its own screens, phone, diplomas and the
// section titles that fly past the camera. All canvas-drawn.
import * as THREE from "three";

export const FONT_UI = `"Be Vietnam Pro", system-ui, sans-serif`;
export const FONT_DISPLAY = `"Gabarito Variable", "Gabarito", "Be Vietnam Pro", system-ui, sans-serif`;
export const FONT_MONO = `"JetBrains Mono", "SFMono-Regular", Menlo, Consolas, monospace`;

export type Job = { company: string; position: string; dates: string; points: string[] };
export type PhoneItem = { name: string; summary: string; image: string; url: string };
export type Degree = { school: string; degree: string; field: string; years: string; primary: string; secondary: string };

export function makeCanvas(w: number, h: number) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  return { c, g: c.getContext("2d")! };
}
export function texFrom(c: HTMLCanvasElement, wrap = false) {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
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
const CODE = `import numpy as np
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
const KW = new Set(["import", "from", "as", "def", "return", "for", "in", "if", "else", "print", "True", "False", "None", "lambda", "with"]);
const C = { text: "#d7e0f5", kw: "#ff7ab8", str: "#b8f06a", num: "#ffcf5c", com: "#6b7a99", fn: "#6cb6ff", op: "#9fb0d0", ln: "#3d4a66" };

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
export function paintPhone(g: CanvasRenderingContext2D, w: number, h: number, items: PhoneItem[], imgs: (HTMLImageElement | null)[], active: number, accent: string) {
  const it = items[active];
  const s = w / 20;
  const gr = g.createLinearGradient(0, 0, 0, h);
  gr.addColorStop(0, "#14213f");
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
  // app header
  g.textBaseline = "alphabetic";
  g.fillStyle = accent;
  g.font = `700 ${s * 0.9}px ${FONT_MONO}`;
  g.fillText(`FINANCE  ${active + 1}/${items.length}`, s * 1.4, s * 4.6);
  g.fillStyle = "#ffffff";
  g.font = `800 ${s * 1.75}px ${FONT_DISPLAY}`;
  let y = s * 6.8;
  for (const l of wrap(g, it.name, w - s * 2.8)) {
    g.fillText(l, s * 1.4, y);
    y += s * 2;
  }
  // screenshot card
  const img = imgs[active];
  const cy = y + s * 0.4;
  const ch = h * 0.42;
  g.save();
  rr(g, s * 1.4, cy, w - s * 2.8, ch, s * 1.2);
  g.clip();
  g.fillStyle = "#1b2747";
  g.fillRect(0, cy, w, ch);
  if (img) {
    const cw = w - s * 2.8;
    const k = Math.max(cw / img.width, ch / img.height);
    g.drawImage(img, s * 1.4 + (cw - img.width * k) / 2, cy, img.width * k, img.height * k);
  }
  g.restore();
  y = cy + ch + s * 2;
  g.fillStyle = "#c9d4f0";
  g.font = `400 ${s * 1}px ${FONT_UI}`;
  for (const l of wrap(g, it.summary, w - s * 2.8).slice(0, 4)) {
    g.fillText(l, s * 1.4, y);
    y += s * 1.45;
  }
  // button
  g.fillStyle = accent;
  rr(g, s * 1.4, h - s * 5.2, w - s * 2.8, s * 2.6, s * 1.3);
  g.fill();
  g.fillStyle = "#1A1A00";
  g.font = `700 ${s * 1.05}px ${FONT_UI}`;
  g.textAlign = "center";
  g.fillText("Open project", w / 2, h - s * 3.5);
  g.textAlign = "left";
  // home bar
  g.fillStyle = "rgba(255,255,255,0.6)";
  rr(g, w / 2 - s * 3, h - s * 1.1, s * 6, s * 0.3, s * 0.15);
  g.fill();
}

// ---------- Diploma ----------
export function diplomaTex(d: Degree) {
  const w = 1400;
  const h = 1000;
  const { c, g } = makeCanvas(w, h);
  // paper
  const gr = g.createRadialGradient(w / 2, h / 2, h * 0.2, w / 2, h / 2, w * 0.7);
  gr.addColorStop(0, "#fffaf0");
  gr.addColorStop(1, "#f1e6cf");
  g.fillStyle = gr;
  g.fillRect(0, 0, w, h);
  // borders in school colors
  g.strokeStyle = d.secondary;
  g.lineWidth = 26;
  g.strokeRect(40, 40, w - 80, h - 80);
  g.strokeStyle = d.primary;
  g.lineWidth = 8;
  g.strokeRect(84, 84, w - 168, h - 168);
  g.textAlign = "center";
  g.textBaseline = "alphabetic";
  g.fillStyle = d.secondary;
  g.font = `700 64px ${FONT_DISPLAY}`;
  const schoolLines = wrap(g, d.school, w - 300);
  let y = 230;
  for (const l of schoolLines) {
    g.fillText(l, w / 2, y);
    y += 74;
  }
  g.fillStyle = "#5b5346";
  g.font = `italic 400 34px Georgia, serif`;
  g.fillText("has conferred upon", w / 2, y + 30);
  g.fillStyle = "#2a2620";
  g.font = `italic 700 78px Georgia, serif`;
  g.fillText("Gabriel Sanson", w / 2, y + 140);
  g.fillStyle = "#5b5346";
  g.font = `italic 400 34px Georgia, serif`;
  g.fillText("the degree of", w / 2, y + 205);
  g.fillStyle = d.secondary;
  g.font = `700 54px ${FONT_DISPLAY}`;
  g.fillText(`${d.degree}`, w / 2, y + 285);
  g.fillStyle = d.primary === "#B3A369" ? "#8a7a3c" : d.primary;
  g.font = `700 46px ${FONT_DISPLAY}`;
  g.fillText(d.field, w / 2, y + 350);
  // seal
  const sx = w - 250;
  const sy = h - 220;
  g.fillStyle = d.primary;
  g.beginPath();
  for (let i = 0; i < 40; i++) {
    const a = (i / 40) * Math.PI * 2;
    const r = i % 2 ? 92 : 104;
    g.lineTo(sx + Math.cos(a) * r, sy + Math.sin(a) * r);
  }
  g.fill();
  g.strokeStyle = "rgba(255,255,255,0.7)";
  g.lineWidth = 4;
  g.beginPath();
  g.arc(sx, sy, 70, 0, Math.PI * 2);
  g.stroke();
  g.fillStyle = "#ffffff";
  g.font = `800 40px ${FONT_DISPLAY}`;
  g.fillText(d.years.split(" ").pop() ?? "", sx, sy + 14);
  // signature lines
  g.strokeStyle = "#8b8170";
  g.lineWidth = 3;
  for (const x of [260, 620]) {
    g.beginPath();
    g.moveTo(x - 140, h - 160);
    g.lineTo(x + 140, h - 160);
    g.stroke();
  }
  // scribbled signatures (no names)
  g.strokeStyle = "#3b4a7a";
  g.lineWidth = 4;
  for (const x of [260, 620]) {
    g.beginPath();
    for (let i = 0; i <= 30; i++) {
      const px = x - 110 + i * 7.5;
      const py = h - 182 + Math.sin(i * 0.9 + x) * 16 * Math.sin((i / 30) * Math.PI);
      if (i) g.lineTo(px, py);
      else g.moveTo(px, py);
    }
    g.stroke();
  }
  g.fillStyle = "#8b8170";
  g.font = `400 24px ${FONT_UI}`;
  g.fillText(d.years, 440, h - 110);
  return texFrom(c);
}

// ---------- Section titles ----------
export function titleTex(text: string, num: string, accent: string) {
  const w = 2048;
  const h = 512;
  const { c, g } = makeCanvas(w, h);
  g.textAlign = "center";
  g.textBaseline = "middle";
  let size = 220;
  g.font = `800 ${size}px ${FONT_DISPLAY}`;
  while (g.measureText(text.toUpperCase()).width > w * 0.9) {
    size -= 8;
    g.font = `800 ${size}px ${FONT_DISPLAY}`;
  }
  const t = text.toUpperCase();
  // soft navy scrim behind the words
  const sc = g.createRadialGradient(w / 2, h * 0.55, 10, w / 2, h * 0.55, w * 0.45);
  sc.addColorStop(0, "rgba(10,25,47,0.55)");
  sc.addColorStop(1, "rgba(10,25,47,0)");
  g.save();
  g.scale(1, 0.32);
  g.fillStyle = sc;
  g.fillRect(0, 0, w, h / 0.32);
  g.restore();
  g.fillStyle = sc;
  // number tag
  g.font = `700 64px ${FONT_MONO}`;
  g.fillStyle = "#ffffff";
  g.fillText(`${num}`, w / 2, h * 0.2);
  // glow pass
  g.font = `800 ${size}px ${FONT_DISPLAY}`;
  g.shadowColor = accent;
  g.shadowBlur = 50;
  g.fillStyle = accent;
  g.fillText(t, w / 2, h * 0.6);
  // crisp face: accent fill, navy outline
  g.shadowBlur = 0;
  g.lineJoin = "round";
  g.lineWidth = 18;
  g.strokeStyle = "#0A192F";
  g.strokeText(t, w / 2, h * 0.6);
  g.fillStyle = accent;
  g.fillText(t, w / 2, h * 0.6);
  const tex = texFrom(c);
  return { tex, aspect: w / h };
}
