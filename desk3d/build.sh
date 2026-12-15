#!/bin/sh
# Bundles the 3D desk (and three.js) into public/desk3d/world.js.
# The site loads that file on demand, so three.js isn't a site dependency.
# Run from a scratch folder with three@0.187.0 and esbuild installed:
#   npm i three@0.187.0 esbuild && sh <repo>/desk3d/build.sh <repo>
# Baked lighting (only needed after moving things on the desk):
#   1. bundle desk3d/bake/export-entry.ts with --define:__BAKE__=true over a
#      local build's desk3d/world.js and run desk3d/bake/export.mjs -> desk.glb
#   2. python bake.py desk.glb <dir> 200   (Blender's bpy 5.3.1, Cycles)
#   3. python3 encode.py <dir> public/desk3d/bake
set -e
REPO="${1:?path to the repo}"
npx esbuild "$REPO/desk3d/world.ts" --bundle --format=esm --minify --target=es2020 \
  --define:__BAKE__=false --alias:three="$PWD/node_modules/three" --tsconfig-raw={} --legal-comments=eof --outfile="$REPO/public/desk3d/world.js"
