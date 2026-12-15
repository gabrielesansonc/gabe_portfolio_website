# Portfolio desk

Run `pnpm dev` from the project root. Astro loads the scene from
`desk3d/world.ts` on demand and bundles it with Three.js during `pnpm build`.
The HTML and the surface textures both use the content in `src/config/index.ts`.

Use `?intro` to replay the opening or `?intro=3.6` to inspect a frame.
`?lite` skips the postprocessing and live shadows. `?read` opens the HTML
portfolio without downloading Three.js.

## Optional asset generation

Generated assets are checked in. These commands run from the repository root.

- `python3 desk3d/ball-trionda.py public/desk/ball-trionda.webp 2048` draws
  the ball maps with NumPy and Pillow. Install Arial Black or DejaVu Sans Bold
  for the print.
- `python3 desk3d/score.py` renders the stereo soundtrack with NumPy, SciPy
  and ffmpeg. Match its length to `src/desk/timing.ts` and the pour in
  `desk3d/intro.ts`.
- To rebuild room lighting after moving props, start the dev server with
  `PUBLIC_DESK_BAKE=1 pnpm dev`. Use
  `node desk3d/bake/export.mjs 'http://localhost:4321/?lite#top' desk.glb`
  with Puppeteer installed, adjusting the port as needed. Then run
  `python3 desk3d/bake/bake.py desk.glb /tmp/desk-light 200` with Blender's
  bpy and `python3 desk3d/bake/encode.py /tmp/desk-light public/desk3d/bake`.
