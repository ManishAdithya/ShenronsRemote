import * as THREE from 'three'
import { clock, charge } from './glass.js'

// The Jade Orbit artwork, given depth: a fine mesh pushes the near half of the
// coil towards the camera and the far half behind whatever it wraps around.
const ART = 1254
const clamp = t => Math.min(1, Math.max(0, t))
const ease = t => { t = clamp(t); return t * t * (3 - 2 * t) }

// One resting place per chapter. `n` overrides it on narrow screens.
const perches = [
  { p: [-.38, .08, 0], size: 4.6, turn: 0, relief: 1, flip: 1, n: { size: 4.1, p: [-.32, .1, 0] } },
  { p: [.3, 1.05, -9.4], size: 8.9, turn: -.06, relief: .5, flip: 1, n: {} },
  { p: [.44, .1, .2], size: 4.1, turn: .04, relief: 1, flip: -1, n: { size: 4.1 } },
  { p: [-.35, 1.05, -9.4], size: 8.7, turn: .06, relief: .5, flip: -1, n: {} },
  { p: [0, .14, -.3], size: 4.7, turn: 0, relief: 1, flip: 1, n: { size: 4.3 } },
]

const vertex = /* glsl */`
uniform sampler2D uMap; uniform float uTime, uRelief, uSway; uniform vec2 uGaze;
varying vec2 vUv;
void main() {
  vUv = uv;
  vec3 p = position;
  vec2 px = vec2(uv.x, 1. - uv.y) * ${ART}.;
  // The neck carries the head: it breathes, and leans towards the pointer.
  float neck = smoothstep(520., 210., px.y) * smoothstep(760., 560., px.x);
  float a = neck * (sin(uTime * .9) * .035 * uSway + uGaze.y * -.05);
  vec2 hinge = vec2(.27 - .5, .5 - .36), q = p.xy - hinge;
  p.xy = hinge + mat2(cos(a), sin(a), -sin(a), cos(a)) * q;
  p.x += neck * uGaze.x * .012;
  // A slow swell runs through the coil.
  p.y += sin(p.x * 5. - uTime * 1.1) * .006 * uSway;
  p.x += sin(p.y * 6. + uTime * .8) * .005 * uSway;
  float depth = (texture2D(uMap, uv).g * 2. - 1.) * uRelief * .213;
  p.z += depth + neck * sin(uTime * .7) * .012 * uSway;
  p.xy *= 1. - depth * .42; // keep the drawn silhouette when seen from the front
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.);
}`
const fragment = /* glsl */`
uniform sampler2D uArt, uMap; uniform float uTime, uCharge, uShow, uSway;
varying vec2 vUv;
void main() {
  vec3 map = texture2D(uMap, vUv).rgb;
  // Four taps hide the 8-bit steps along the body.
  const float e = 2.5 / 627.;
  float s = (texture2D(uMap, vUv + vec2(e, e)).r + texture2D(uMap, vUv + vec2(-e, e)).r + texture2D(uMap, vUv + vec2(e, -e)).r + texture2D(uMap, vUv - e).r) * .25;
  // Drawn from tail to head, and leaves the same way.
  float cut = uShow > 0. ? s - (1. - uShow) * 1.12 + .06 : (1. + uShow) * 1.12 - .06 - s;
  float whole = smoothstep(0., .05, cut);
  if (whole * map.b < .002) discard;
  vec3 art = texture2D(uArt, vUv).rgb;
  float light = max(art.g, art.r);
  float wave = pow(.5 + .5 * sin(s * 17. + uTime * 1.15), 14.) + .6 * pow(.5 + .5 * sin(s * 9. - uTime * .6 + 2.), 22.);
  vec3 col = art * (1.12 + wave * 1.1 * uSway);
  float d = s - uCharge;
  float pulse = exp(-d * d * 260.) * step(.001, uCharge) * step(uCharge, .999);
  col += art * pulse * 4. + vec3(.05, .5, .26) * pulse * map.b * .5;
  float front = exp(-cut * cut * 900.) * step(abs(uShow), .995);
  col += (art * 3. + vec3(.12, .8, .42) * map.b) * front;
  gl_FragColor = vec4(col * whole, clamp(map.b, 0., 1.) * whole);
}`

export function createDragon(art, map, anisotropy = 8) {
  const texture = (image, colour) => {
    const t = new THREE.Texture(image)
    if (colour) t.colorSpace = THREE.SRGBColorSpace
    else t.generateMipmaps = false, t.minFilter = THREE.LinearFilter
    t.anisotropy = anisotropy
    t.needsUpdate = true
    return t
  }
  const uniforms = {
    uArt: { value: texture(art, true) }, uMap: { value: texture(map) }, uTime: clock, uCharge: charge,
    uShow: { value: 1 }, uSway: { value: 1 }, uRelief: { value: 1 }, uGaze: { value: new THREE.Vector2() },
  }
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1, 110, 110), new THREE.ShaderMaterial({
    uniforms, vertexShader: vertex, fragmentShader: fragment, side: THREE.DoubleSide, transparent: true, depthWrite: false,
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
  }))
  mesh.frustumCulled = false
  mesh.renderOrder = 7
  const group = new THREE.Group()
  group.add(mesh)

  function update({ at, intro, calm, narrow, x, y }) {
    const i = Math.min(perches.length - 2, Math.floor(at)), t = at - i
    // Leave the old perch completely before appearing at the next.
    const next = t > .5
    const base = perches[next ? i + 1 : i], perch = narrow ? { ...base, ...base.n } : base
    const away = next ? 1 - t : t
    let show = 1
    if (next) show = ease((t - .5) / .4)
    else if (t > 0) show = -ease(1 - (t - .06) / .4)
    if (show === -1) show = 1
    if (at === 0 && intro < 1) show = ease((intro - .12) / .7)
    uniforms.uShow.value = show
    group.visible = Math.abs(show) > .002
    const lift = ease(away * 2)
    group.position.set(perch.p[0] + (next ? -1 : 1) * lift * .35 * perch.flip, perch.p[1] + (next ? -.3 : .5) * lift, perch.p[2])
    group.rotation.set(0, (next ? -.5 : .5) * lift + (calm ? 0 : Math.sin(clock.value * .33) * .05) + x * .1, perch.turn + (calm ? 0 : Math.sin(clock.value * .5) * .012))
    group.scale.set(perch.size * perch.flip, perch.size, perch.size)
    uniforms.uRelief.value = perch.relief
    uniforms.uSway.value = calm ? 0 : 1
    uniforms.uGaze.value.set(x * perch.flip, y)
  }
  return { group, update }
}
