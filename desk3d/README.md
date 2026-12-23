# Portfolio desk

Run `pnpm dev` from the project root. Astro loads the scene from
`desk3d/world.ts` on demand and bundles it with Three.js during `pnpm build`.
The HTML and the surface textures both use the content in `src/config/index.ts`.

The coffee opening plays on each 3D page load. Browsers that block audible
autoplay show “Enter portfolio” first. Click the mug to replay the opening.
`?lite` skips the postprocessing and live shadows. `?read` opens the HTML
portfolio without downloading Three.js.

## The cork board

"Everything I have built" is the last stop before contact, after the diplomas,
and the menu's Projects link goes there. Its cards come from `moreProjects` and
`projects` in `src/config/index.ts`: add one there and it gets pinned. `tag` is
the short label on the small phone cards.

The ball and the phone each pop up one highlight on the way down: the project
with `deskSpot: "ball"` or `deskSpot: "phone"`. They aren't in the menu.

The cards are ordinary HTML. `src/desk/paint.ts` copies them, exactly as laid
out for the current screen, onto the 3D board, and the camera lands square to it
at one CSS pixel per pixel. The live HTML then takes over in the same place. If
you change how a card looks in `desk.css`, check that `paint.ts` still draws it
the same way. On phones, `src/desk/cards.ts` lets you pick a card up.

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
