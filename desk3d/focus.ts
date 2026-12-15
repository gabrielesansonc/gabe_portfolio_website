import * as THREE from "three";
import { ShaderPass } from "three/examples/jsm/postprocessing/ShaderPass.js";

// Sample the render pass's own depth buffer. Only the background goes soft,
// so the near edge of the cup never leaks into the stream or the lettering.
export function focusPass(camera: THREE.PerspectiveCamera) {
  return new ShaderPass({
    uniforms: {
      tDiffuse: { value: null },
      depthMap: { value: null },
      range: { value: new THREE.Vector2(camera.near, camera.far) },
      focus: { value: 0 },
      blur: { value: new THREE.Vector2() },
    },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = vec4(position.xy,0.,1.);
      }`,
    fragmentShader: `
      uniform sampler2D tDiffuse, depthMap;
      uniform vec2 range, blur;
      uniform float focus;
      varying vec2 vUv;
      float distanceAt(vec2 uv) {
        float z = texture2D(depthMap,uv).r;
        return range.x * range.y / mix(range.y,range.x,z);
      }
      void main() {
        float depth = distanceAt(vUv);
        float coc = smoothstep(.04,.33,depth-focus);
        vec3 c = texture2D(tDiffuse,vUv).rgb;
        float weight = 1.;
        if (coc > .02) {
          vec2 dir = vec2(1.,0.);
          for(int i=0; i<18; ++i) {
            dir = mat2(-.73737,.67549,-.67549,-.73737)*dir;
            vec2 uv = vUv + dir * sqrt((float(i)+.5)/18.) * blur * coc;
            float w = smoothstep(.015,.09,distanceAt(uv)-focus);
            c += texture2D(tDiffuse,uv).rgb * w;
            weight += w;
          }
        }
        gl_FragColor = vec4(c / weight,1.);
      }`,
  });
}
