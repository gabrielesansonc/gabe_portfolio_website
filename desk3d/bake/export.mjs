// Saves the desk scene as desk.glb for the Blender light bake.
// Usage: node export.mjs <url of a local build made with the bake entry> <out.glb>
// Needs puppeteer; WebGL runs in SwiftShader.
import fs from "node:fs";
const [url, out, pptr] = process.argv.slice(2);
const { default: puppeteer } = await import(pptr ?? "puppeteer");
const browser = await puppeteer.launch({
  headless: true,
  args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist", "--no-sandbox", "--no-proxy-server"],
});
const page = await browser.newPage();
await page.setViewport({ width: 1280, height: 800 });
page.on("pageerror", (e) => console.log("pageerror:", e.message));
await page.goto(url, { waitUntil: "networkidle0", timeout: 120000 });
await page.waitForFunction(() => globalThis.__deskScene && globalThis.__bakeKit, { timeout: 120000 });
await new Promise((r) => setTimeout(r, 3000));
const res = await page.evaluate(async () => {
  const { THREE, GLTFExporter } = globalThis.__bakeKit;
  const scene = globalThis.__deskScene;
  const hidden = [];
  const swapped = [];
  const kept = [];
  scene.traverse((o) => {
    if (o.isLight) {
      if (o.visible) hidden.push(o);
      return;
    }
    if (o.isPoints || o.isLine || o.isSprite) {
      if (o.visible) hidden.push(o);
      return;
    }
    if (!o.isMesh) return;
    if (o.name.startsWith("screen_")) {
      swapped.push([o, o.material]);
      o.material = new THREE.MeshBasicMaterial({ color: "#1d3e8a", name: "bake_screen" });
      return;
    }
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    // Glows, cards, titles and glass let light through; leave them out.
    const skip = mats.some((m) => m.isShaderMaterial || (m.transparent && (m.opacity < 0.5 || m.blending === THREE.AdditiveBlending || !m.depthWrite)));
    if (skip) {
      if (o.visible) hidden.push(o);
    } else kept.push(o.name || o.geometry.type);
  });
  for (const o of hidden) o.visible = false;
  scene.updateMatrixWorld(true);
  const glb = await new GLTFExporter().parseAsync(scene, { binary: true, onlyVisible: true, maxTextureSize: 2048 });
  for (const o of hidden) o.visible = true;
  for (const [o, m] of swapped) o.material = m;
  const bytes = new Uint8Array(glb);
  let bin = "";
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return { b64: btoa(bin), kept: kept.length, hidden: hidden.length };
});
fs.writeFileSync(out, Buffer.from(res.b64, "base64"));
console.log(`wrote ${out}: ${(fs.statSync(out).size / 1e6).toFixed(1)} MB, ${res.kept} meshes kept, ${res.hidden} left out`);
await browser.close();
