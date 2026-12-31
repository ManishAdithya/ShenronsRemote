import * as THREE from 'three'
import { Reflector } from 'three/examples/jsm/objects/Reflector.js'
import { clock } from './glass.js'

const vertex = /* glsl */`
uniform mat4 textureMatrix;
varying vec4 vR; varying vec3 vW;
void main() {
  vR = textureMatrix * vec4(position, 1.);
  vec4 w = modelMatrix * vec4(position, 1.);
  vW = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
}`
const fragment = /* glsl */`
uniform vec3 color; uniform sampler2D tDiffuse; uniform float uTime, uMirror, uGlow; uniform vec2 uCentre;
varying vec4 vR; varying vec3 vW;
float line(vec2 p, float r, float warp, float phase) {
  float a = atan(p.y, p.x);
  float d = length(p) - r - sin(a * 2. + phase) * warp - sin(a * 5. - phase * 1.4) * warp * .22;
  float w = .012 + .05 * pow(.5 + .5 * sin(a * 3. + phase * 1.7), 3.);
  return exp(-abs(d) / w) * pow(.5 + .5 * sin(a * 2. - phase * .8 + r * 3.), 2.);
}
void main() {
  vec2 p = vW.xz - uCentre;
  float t = uTime * .35;
  vec3 col = vec3(0.);
  if (uMirror > .5) {
    vec2 uv = vR.xy / vR.w;
    vec2 wave = vec2(sin(vW.x * 7. + vW.z * 3. + t) + sin(vW.z * 13. - t * 1.6), sin(vW.x * 5. - vW.z * 9.)) * .0016;
    float total = 0.;
    for (int i = 0; i < 11; i++) {
      float f = float(i) / 10.; float o = (fract(sin(dot(gl_FragCoord.xy, vec2(12.98, 78.23)) + f * 7.) * 43758.5) - .5) * .006;
      float w = 1. - f * .75;
      col += min(texture2D(tDiffuse, uv + wave * (1. + f * 3.) + vec2(o + (f - .5) * .008, f * f * .15)).rgb, vec3(3.)) * w;
      total += w;
    }
    col *= .85 / total;
  }
  vec2 q = p * vec2(1., 1.25);
  float c = line(q, 1.5, .2, t) + line(q + .1, 1.72, .32, 2.1 - t * .8) * .8 + line(q * .9, 2.5, .5, 4. + t * .6) * .45;
  float pool = exp(-dot(q, q) * .6);
  col += vec3(.1, .95, .5) * c * uGlow * .55 + vec3(.75, 1., .6) * c * c * uGlow * .28;
  col += vec3(.0, .1, .055) * pool * uGlow * .5;
  float fade = smoothstep(15., 2.5, length(vW.xz - vec2(0., -3.)));
  gl_FragColor = vec4(col * fade + vec3(.0006, .0035, .0024), 1.);
}`

export function createFloor(mirror, size) {
  const geometry = new THREE.PlaneGeometry(70, 70)
  const uniforms = { color: { value: null }, tDiffuse: { value: null }, textureMatrix: { value: null }, uTime: clock, uMirror: { value: mirror ? 1 : 0 }, uGlow: { value: 0 }, uCentre: { value: new THREE.Vector2() } }
  let mesh
  if (mirror) {
    mesh = new Reflector(geometry, {
      textureWidth: size[0], textureHeight: size[1], multisample: 0, clipBias: .002,
      shader: { name: 'Lake', uniforms, vertexShader: vertex, fragmentShader: fragment },
    })
    // Reflector clones its uniforms.
    mesh.material.uniforms.uTime = clock
  } else mesh = new THREE.Mesh(geometry, new THREE.ShaderMaterial({ uniforms: { ...uniforms, textureMatrix: { value: new THREE.Matrix4() } }, vertexShader: vertex, fragmentShader: fragment }))
  mesh.rotation.x = -Math.PI / 2
  mesh.position.y = -1.78
  return mesh
}

export function createMotes(count) {
  const g = new THREE.BufferGeometry(), p = [], s = []
  for (let i = 0; i < count; i++) { p.push((Math.random() - .5) * 13, Math.random() * 6 - 1.7, 4.5 - Math.random() * 15); s.push(Math.random()) }
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3))
  g.setAttribute('seed', new THREE.Float32BufferAttribute(s, 1))
  const points = new THREE.Points(g, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uTime: clock, uSize: { value: 1 }, uShow: { value: 0 } },
    vertexShader: `attribute float seed; uniform float uTime, uSize; varying float vA;
      void main(){ vec3 p = position; p.y = mod(p.y + 1.7 + uTime * (.03 + seed * .07), 6.) - 1.7; p.x += sin(uTime * .2 + seed * 40.) * .3;
      vec4 m = modelViewMatrix * vec4(p, 1.); vA = (.25 + .75 * pow(.5 + .5 * sin(uTime * (.5 + seed) + seed * 90.), 3.)) * smoothstep(-1.7, -1., p.y) * smoothstep(4.3, 3., p.y) * smoothstep(.6, 2., -m.z);
      gl_PointSize = uSize * (6. + seed * 16.) / -m.z; gl_Position = projectionMatrix * m; }`,
    fragmentShader: `varying float vA; uniform float uShow; void main(){ float d = length(gl_PointCoord - .5) * 2.; gl_FragColor = vec4(vec3(.35, 1., .65) * 1.6, vA * uShow * pow(max(0., 1. - d), 2.2)); }`,
  }))
  points.renderOrder = 9
  points.frustumCulled = false
  return points
}
