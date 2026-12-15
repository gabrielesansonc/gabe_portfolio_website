// Canvas-drawn textures, so the desk needs no image files besides the goat photo.
import * as THREE from "three";

type Draw = (g: CanvasRenderingContext2D, w: number, h: number) => void;

let seed = 7;
export const rnd = () => {
  seed = (seed * 16807) % 2147483647;
  return (seed - 1) / 2147483646;
};

export function canvasTex(w: number, h: number, draw: Draw, srgb = true): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const g = c.getContext("2d")!;
  draw(g, w, h);
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 16;
  return t;
}

export const woodTop = () =>
  canvasTex(2048, 1024, (g, w, h) => {
    const boards = 5;
    for (let b = 0; b < boards; b++) {
      const y0 = (b * h) / boards;
      const bh = h / boards;
      const tone = 0.85 + rnd() * 0.3;
      g.fillStyle = `rgb(${Math.round(132 * tone)},${Math.round(84 * tone)},${Math.round(46 * tone)})`;
      g.fillRect(0, y0, w, bh);
      // grain
      for (let i = 0; i < 90; i++) {
        const y = y0 + rnd() * bh;
        g.strokeStyle = rnd() < 0.5 ? `rgba(70,40,18,${0.08 + rnd() * 0.18})` : `rgba(190,130,80,${0.05 + rnd() * 0.12})`;
        g.lineWidth = 1 + rnd() * 3;
        g.beginPath();
        g.moveTo(0, y);
        for (let x = 0; x <= w; x += 64) g.lineTo(x, y + Math.sin(x * 0.004 + i) * (3 + rnd() * 5));
        g.stroke();
      }
      // knots
      for (let k = 0; k < 2; k++) {
        const kx = rnd() * w;
        const ky = y0 + bh * (0.25 + rnd() * 0.5);
        for (let r = 4; r > 0; r--) {
          g.strokeStyle = `rgba(60,32,14,${0.12 * r})`;
          g.lineWidth = 2;
          g.beginPath();
          g.ellipse(kx, ky, 34 * r * 0.5, 9 * r * 0.5, 0, 0, Math.PI * 2);
          g.stroke();
        }
      }
      // weathering
      for (let i = 0; i < 40; i++) {
        g.fillStyle = `rgba(30,18,8,${rnd() * 0.07})`;
        g.fillRect(rnd() * w, y0 + rnd() * bh, 60 + rnd() * 200, 2 + rnd() * 8);
      }
      g.fillStyle = "rgba(35,20,10,0.75)";
      g.fillRect(0, y0, w, 3);
    }
  });

export const floorTex = () => {
  const t = canvasTex(1024, 1024, (g, w, h) => {
    const rows = 8;
    for (let r = 0; r < rows; r++) {
      const y0 = (r * h) / rows;
      let x = -rnd() * 400;
      while (x < w) {
        const len = 300 + rnd() * 400;
        const v = 92 + rnd() * 26;
        g.fillStyle = `rgb(${v},${v - 4},${v - 9})`;
        g.fillRect(x, y0, len, h / rows);
        for (let i = 0; i < 18; i++) {
          g.strokeStyle = `rgba(40,36,32,${rnd() * 0.15})`;
          g.lineWidth = 1 + rnd() * 2;
          const yy = y0 + rnd() * (h / rows);
          g.beginPath();
          g.moveTo(x, yy);
          g.lineTo(x + len, yy + (rnd() - 0.5) * 6);
          g.stroke();
        }
        g.fillStyle = "rgba(20,18,16,0.7)";
        g.fillRect(x, y0, 3, h / rows);
        x += len;
      }
      g.fillStyle = "rgba(20,18,16,0.8)";
      g.fillRect(0, y0, w, 3);
    }
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(5, 5);
  return t;
};

export const plaster = () => {
  const t = canvasTex(512, 512, (g, w, h) => {
    g.fillStyle = "#e9e4dc";
    g.fillRect(0, 0, w, h);
    for (let i = 0; i < 6000; i++) {
      const v = rnd() < 0.5 ? 0 : 255;
      g.fillStyle = `rgba(${v},${v},${v},${rnd() * 0.035})`;
      g.fillRect(rnd() * w, rnd() * h, 2, 2);
    }
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(6, 3);
  return t;
};

export const ballTex = () =>
  canvasTex(1024, 512, (g, w, h) => {
    g.fillStyle = "#f4f2ee";
    g.fillRect(0, 0, w, h);
    const cols = ["#1d9a52", "#d8342b", "#2b6af5", "#1d9a52", "#d8342b", "#2b6af5"];
    for (let i = 0; i < 6; i++) {
      const cx = (i + 0.5) * (w / 6);
      const cy = i % 2 ? h * 0.3 : h * 0.7;
      g.save();
      g.translate(cx, cy);
      g.beginPath();
      g.ellipse(0, 0, 70, 95, (i * 0.7) % Math.PI, 0, Math.PI * 2);
      g.clip();
      g.fillStyle = cols[i];
      g.fillRect(-120, -120, 240, 240);
      g.strokeStyle = "rgba(0,0,0,0.35)";
      g.lineWidth = 5;
      for (let k = -140; k < 140; k += 14) {
        g.beginPath();
        g.moveTo(k, -120);
        g.lineTo(k + 60, 120);
        g.stroke();
      }
      g.restore();
      g.strokeStyle = "#c9a23a";
      g.lineWidth = 6;
      g.beginPath();
      g.ellipse(cx, cy, 72, 97, (i * 0.7) % Math.PI, 0, Math.PI * 2);
      g.stroke();
    }
    g.strokeStyle = "rgba(120,120,120,0.5)";
    g.lineWidth = 3;
    for (let i = 0; i < 7; i++) {
      g.beginPath();
      g.moveTo((i * w) / 6, 0);
      g.bezierCurveTo((i * w) / 6 + 60, h * 0.35, (i * w) / 6 - 60, h * 0.65, (i * w) / 6, h);
      g.stroke();
    }
  });

export const cupTex = () =>
  canvasTex(1024, 256, (g, w, h) => {
    g.fillStyle = "#f3f1ec";
    g.fillRect(0, 0, w, h);
    g.fillStyle = "#1f3f9a";
    for (let i = 0; i < 1600; i++) {
      const y = rnd() * h * 0.45;
      g.globalAlpha = 0.4 + rnd() * 0.6;
      g.beginPath();
      g.arc(rnd() * w, y, 1 + rnd() * 3, 0, Math.PI * 2);
      g.fill();
    }
    g.globalAlpha = 1;
    g.strokeStyle = "#1f3f9a";
    g.lineWidth = 7;
    for (let x = 0; x < w; x += 64) {
      g.beginPath();
      g.arc(x + 32, h * 0.72, 22, Math.PI, Math.PI * 2.6);
      g.stroke();
      g.beginPath();
      g.arc(x, h * 0.72, 12, 0, Math.PI * 1.6);
      g.stroke();
    }
    g.fillStyle = "#1f3f9a";
    g.fillRect(0, h * 0.5, w, 8);
    g.fillRect(0, h - 18, w, 18);
  });

export const label = (text: string[], color: string, bg: string, w = 512, h = 128, size = 64) =>
  canvasTex(w, h, (g) => {
    g.fillStyle = bg;
    g.fillRect(0, 0, w, h);
    g.fillStyle = color;
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.font = `800 ${size}px "Gabarito Variable", "Be Vietnam Pro", sans-serif`;
    text.forEach((line, i) => g.fillText(line, w / 2, (h / (text.length + 1)) * (i + 1) + 2));
  });

export const neonTex = (text: string) =>
  canvasTex(2048, 1024, (g, w, h) => {
    g.clearRect(0, 0, w, h);
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.font = `700 460px "Gabarito Variable", "Be Vietnam Pro", sans-serif`;
    g.fillStyle = "#ffffff";
    for (const [blur, a] of [[80, 0.45], [36, 0.6], [10, 0.9]] as const) {
      g.shadowColor = `rgba(255,255,255,${a})`;
      g.shadowBlur = blur;
      g.fillText(text, w / 2, h / 2);
    }
    g.shadowBlur = 0;
    g.fillText(text, w / 2, h / 2);
  });

export const glowTex = () =>
  canvasTex(256, 256, (g, w, h) => {
    const gr = g.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
    gr.addColorStop(0, "rgba(255,255,255,1)");
    gr.addColorStop(0.35, "rgba(255,255,255,0.45)");
    gr.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = gr;
    g.fillRect(0, 0, w, h);
  });
