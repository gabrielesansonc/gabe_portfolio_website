// Bake build only: the normal desk plus the glTF exporter, so the export
// script can save the scene for Blender. Never shipped.
import * as THREE from "three";
import { GLTFExporter } from "three/examples/jsm/exporters/GLTFExporter.js";
(globalThis as Record<string, unknown>).__bakeKit = { THREE, GLTFExporter };
export * from "../world";
