#!/bin/sh
# Bundles the 3D desk (and three.js) into public/desk3d/world.js.
# The site loads that file on demand, so three.js isn't a site dependency.
# Run from a scratch folder with three@0.187.0 and esbuild installed:
#   npm i three@0.187.0 esbuild && sh <repo>/desk3d/build.sh <repo>
set -e
REPO="${1:?path to the repo}"
npx esbuild "$REPO/desk3d/world.ts" --bundle --format=esm --minify --target=es2020 \
  --alias:three="$PWD/node_modules/three/build/three.module.js" --tsconfig-raw={} --legal-comments=eof --outfile="$REPO/public/desk3d/world.js"
