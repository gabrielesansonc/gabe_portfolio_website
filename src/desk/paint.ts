// Paints a laid-out piece of the page onto a canvas, so the paper pinned up in
// the 3D room is the same picture, line for line, as the HTML that replaces it
// once the camera has landed. It only knows the few things the board uses.

/** Empty space around the paint, in CSS pixels, for shadows and pins. */
export const BLEED = 34;

export interface Painted {
  canvas: HTMLCanvasElement;
  /** Centre and size in the board's own pixels, bleed included. */
  x: number;
  y: number;
  w: number;
  h: number;
  /** Radians, clockwise on screen. */
  tilt: number;
}

type Shadow = [dx: number, dy: number, blur: number, color: string];
const SHADOWS: Shadow[] = [
  [0, 1, 2, "rgba(58, 32, 12, 0.4)"],
  [0, 10, 22, "rgba(58, 32, 12, 0.32)"],
];

/** `origin` is the board's top left corner. Call with transforms switched off. */
export function paintElement(el: HTMLElement, origin: DOMRect, scale: number): Painted {
  const box = el.getBoundingClientRect();
  const w = box.width + BLEED * 2;
  const h = box.height + BLEED * 2;
  const canvas = document.createElement("canvas");
  canvas.width = Math.ceil(w * scale);
  canvas.height = Math.ceil(h * scale);
  const g = canvas.getContext("2d")!;
  g.scale(canvas.width / w, canvas.height / h);
  g.translate(BLEED - box.left, BLEED - box.top);

  const css = getComputedStyle(el);
  const round = (x: number, y: number, rw: number, rh: number, r: number) => {
    g.beginPath();
    g.roundRect(x, y, rw, rh, Math.min(r, rw / 2, rh / 2));
  };
  const ratio = canvas.width / w; // canvas shadows ignore the transform
  g.fillStyle = css.backgroundColor;
  for (const [dx, dy, blur, color] of SHADOWS) {
    g.shadowOffsetX = dx * ratio;
    g.shadowOffsetY = dy * ratio;
    g.shadowBlur = blur * ratio;
    g.shadowColor = color;
    round(box.left, box.top, box.width, box.height, parseFloat(css.borderRadius) || 0);
    g.fill();
  }
  g.shadowColor = "transparent";

  for (const img of el.querySelectorAll("img")) {
    const r = img.getBoundingClientRect();
    if (!img.naturalWidth || !r.width) continue;
    // object-fit: cover
    const k = Math.max(r.width / img.naturalWidth, r.height / img.naturalHeight);
    const sw = r.width / k;
    const sh = r.height / k;
    g.drawImage(img, (img.naturalWidth - sw) / 2, (img.naturalHeight - sh) / 2, sw, sh, r.left, r.top, r.width, r.height);
    g.strokeStyle = "rgba(10, 25, 47, 0.14)";
    g.lineWidth = 1;
    g.strokeRect(r.left + 0.5, r.top + 0.5, r.width - 1, r.height - 1);
  }

  // Highlighter strokes sit under the words.
  for (const mark of el.querySelectorAll<HTMLElement>("[data-ink]")) {
    const s = getComputedStyle(mark);
    g.fillStyle = s.backgroundColor;
    for (const r of mark.getClientRects()) g.fillRect(r.left, r.top, r.width, r.height);
  }

  const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
  const range = document.createRange();
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const parent = node.parentElement!;
    const s = getComputedStyle(parent);
    g.font = `${s.fontWeight} ${s.fontSize} ${s.fontFamily}`;
    g.fillStyle = s.color;
    const ascent = g.measureText("x").fontBoundingBoxAscent;
    const text = node.textContent ?? "";
    // One word at a time, each where the browser put it, so wrapping always agrees.
    const parts = s.letterSpacing === "normal" ? /\S+/g : /\S/gu;
    for (const m of text.matchAll(parts)) {
      range.setStart(node, m.index);
      range.setEnd(node, m.index + m[0].length);
      const rects = range.getClientRects();
      if (!rects.length || !rects[0].width) continue;
      if (rects.length === 1) {
        g.fillText(m[0], rects[0].left, rects[0].top + ascent);
        continue;
      }
      // A word broken over two lines (at a hyphen).
      for (let i = 0; i < m[0].length; i++) {
        range.setStart(node, m.index + i);
        range.setEnd(node, m.index + i + 1);
        const r = range.getBoundingClientRect();
        g.fillText(m[0][i], r.left, r.top + ascent);
      }
    }
    if (s.textDecorationLine === "underline" || getComputedStyle(parent.closest("a") ?? parent).textDecorationLine === "underline") {
      range.selectNodeContents(node);
      for (const r of range.getClientRects()) g.fillRect(r.left, r.top + ascent + 3, r.width, 1);
    }
  }

  for (const icon of el.querySelectorAll<SVGElement>("svg.ext")) {
    const r = icon.getBoundingClientRect();
    if (!r.width) continue;
    g.save();
    g.translate(r.left, r.top);
    g.scale(r.width / 16, r.height / 16);
    g.strokeStyle = getComputedStyle(icon).color;
    g.lineWidth = 1.6;
    g.lineCap = g.lineJoin = "round";
    g.stroke(new Path2D("M6 3h7v7M13 3 4 12"));
    g.restore();
  }

  const pin = css.getPropertyValue("--pin").trim();
  if (pin) {
    const cx = box.left + box.width / 2;
    const cy = box.top + 2;
    g.save();
    g.shadowOffsetX = 2 * ratio;
    g.shadowOffsetY = 6 * ratio;
    g.shadowBlur = 5 * ratio;
    g.shadowColor = "rgba(40, 20, 6, 0.42)";
    g.fillStyle = pin;
    g.beginPath();
    g.arc(cx, cy, 9, 0, Math.PI * 2);
    g.fill();
    g.restore();
    const shine = g.createRadialGradient(cx - 2.7, cy - 3.6, 0, cx - 2.7, cy - 3.6, 5.4);
    shine.addColorStop(0, "rgba(255, 255, 255, 0.85)");
    shine.addColorStop(1, "rgba(255, 255, 255, 0)");
    g.fillStyle = shine;
    g.beginPath();
    g.arc(cx, cy, 9, 0, Math.PI * 2);
    g.fill();
  }

  return {
    canvas,
    x: box.left + box.width / 2 - origin.left,
    y: box.top + box.height / 2 - origin.top,
    w,
    h,
    tilt: ((parseFloat(css.getPropertyValue("--tilt")) || 0) * Math.PI) / 180,
  };
}
