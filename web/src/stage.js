import * as THREE from 'three'
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js'
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js'
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js'
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js'
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js'
import { clock, charge, environment } from './glass.js'
import { createDragon } from './dragon.js'
import { createPhone } from './phone.js'
import { createTv } from './tv.js'
import { createFloor, createMotes } from './floor.js'

const TAU = Math.PI * 2
const clamp = (t, a = 0, b = 1) => Math.min(b, Math.max(a, t))
const smooth = t => { t = clamp(t); return t * t * (3 - 2 * t) }
const outQuint = t => 1 - Math.pow(1 - clamp(t), 5)
const outCubic = t => 1 - Math.pow(1 - clamp(t), 3)

// One art-directed composition per chapter. `n` overrides it on narrow screens.
const poses = [
  { // Your TV. One remote.
    cam: [0, .2, 9.6], look: [0, .08, 0], fov: 30.5, shift: [.2, -.015], phone: [.12, .03, 0], rot: [-.05, -.36, -.17],
    explode: 0, tv: 0, tvY: -5.5, dragon: 'coil', glow: 1, pool: [0, 0],
    n: { fov: 47, shift: [-.01, -.195], cam: [0, .3, 9.6] },
  },
  { // Right under your thumb.
    cam: [-3.1, 1.75, 8.3], look: [.1, .55, -2.6], fov: 37, shift: [.21, -.02], phone: [.15, .12, 1.3], rot: [-.62, -.5, -.1],
    explode: 1, tv: 1, tvY: .75, dragon: 'signal', glow: .6, pool: [.3, 1],
    n: { cam: [-1.9, 2.2, 10.4], look: [.05, .55, -2.6], fov: 48, shift: [0, .165], phone: [.1, -.15, 1.9], rot: [-.66, -.3, -.06] },
  },
  { // Type it. Cast it. Switch it.
    cam: [.6, .1, 8.8], look: [0, .06, 0], fov: 32, shift: [-.19, -.02], phone: [0, .02, .3], rot: [0, .3, .04],
    explode: 0, tv: 0, tvY: -5.5, dragon: 'orbit', glow: .8, pool: [0, .2],
    n: { fov: 44, shift: [0, .17] },
  },
  { // Find your TV.
    cam: [1.9, 1, 4.4], look: [-.1, 1.5, -8], fov: 35, shift: [-.23, -.01], phone: [-6, -3, 2], rot: [0, 1.2, .3],
    explode: 0, tv: 1, tvY: .75, dragon: 'drape', glow: .55, pool: [0, -7],
    n: { cam: [1.1, 1.3, 7.4], fov: 42, shift: [0, .2] },
  },
  { // Get connected.
    cam: [-.8, .75, 8.2], look: [-.2, .4, 0], fov: 34, shift: [-.235, -.01], phone: [.55, -.05, -.3], rot: [-.03, -.42, -.1],
    explode: 0, tv: .8, tvY: .75, dragon: 'home', glow: 1, pool: [0, .3],
    n: { fov: 49, shift: [0, .215], cam: [-.6, .8, 9] },
  },
]

const Grade = {
  uniforms: { tDiffuse: { value: null }, uTime: clock, uFlash: { value: 0 }, uAspect: { value: 1 } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }',
  fragmentShader: `uniform sampler2D tDiffuse; uniform float uTime, uFlash; varying vec2 vUv;
    float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
    void main(){
      vec2 c = vUv - .5; float r = dot(c, c);
      vec2 s = c * r * .009;
      vec3 col = vec3(texture2D(tDiffuse, vUv + s).r, texture2D(tDiffuse, vUv).g, texture2D(tDiffuse, vUv - s).b);
      col *= 1. - smoothstep(.12, .75, r) * .75;
      col += vec3(.1, 1., .5) * uFlash * exp(-r * 9.) * .07;
      col += (h(gl_FragCoord.xy + fract(uTime) * 61.) - .5) * .0045;
      gl_FragColor = vec4(max(col, 0.), 1.);
    }`,
}

export function createStage(canvas, images, { onDial = () => {} } = {}) {
  const small = matchMedia('(hover: none) and (pointer: coarse)').matches || Math.min(screen.width, screen.height) < 500
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' })
  if (!renderer.capabilities.isWebGL2) throw new Error('WebGL 2 is required')
  renderer.toneMapping = THREE.NeutralToneMapping
  renderer.toneMappingExposure = 1.06
  renderer.setClearColor('#010604')
  const scene = new THREE.Scene()
  scene.background = new THREE.Color('#010604')
  scene.environment = environment(renderer)
  scene.environmentIntensity = 1
  const key = new THREE.DirectionalLight('#e9fff4', 1.7)
  key.position.set(-4, 6, 6)
  const rim = new THREE.DirectionalLight('#2fffa4', 2.4)
  rim.position.set(5, 2, -5)
  scene.add(key, rim)

  const camera = new THREE.PerspectiveCamera(30, 1, .8, 70)
  const dragon = createDragon()
  const phone = createPhone(images)
  const tv = createTv(small ? 4 : 8)
  tv.group.position.set(0, .75, -8)
  const floor = createFloor(!small, [768, 432])
  const motes = createMotes(small ? 90 : 210)
  scene.add(dragon.group, phone.group, tv.group, floor, motes)
  // The mirror is drawn before the multisampled pass, never nested inside it.
  const reflect = small ? null : floor.onBeforeRender
  floor.onBeforeRender = () => {}
  function mirror() {
    if (!reflect || !floor.material.uniforms.uMirror.value) return
    motes.visible = false
    reflect.call(floor, renderer, scene, camera)
    motes.visible = true
  }

  const target = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 })
  const composer = new EffectComposer(renderer, target)
  const bloom = new UnrealBloomPass(new THREE.Vector2(4, 4), .3, .62, 1.05)
  const grade = new ShaderPass(Grade)
  composer.addPass(new RenderPass(scene, camera))
  composer.addPass(bloom)
  composer.addPass(grade)
  composer.addPass(new OutputPass())

  let width = 1, height = 1, narrow = false, ratio = small ? Math.min(devicePixelRatio, 1.7) : Math.min(Math.max(devicePixelRatio, 1.35), 1.6)
  function resize() {
    width = canvas.clientWidth || innerWidth
    height = canvas.clientHeight || innerHeight
    narrow = width / height < .95
    renderer.setPixelRatio(ratio)
    renderer.setSize(width, height, false)
    composer.setPixelRatio(ratio)
    composer.setSize(width, height)
    bloom.resolution.set(width / 2, height / 2)
    motes.material.uniforms.uSize.value = height * ratio / 420
  }

  const view = { at: 0, want: 0, step: 0, wantStep: 0, intro: 0, calm: false, x: 0, y: 0, px: 0, py: 0, skip: false }
  const look = new THREE.Vector3(), eye = new THREE.Vector3(), point = new THREE.Vector3()
  const pick = (i, k) => (narrow && poses[i].n && poses[i].n[k] !== undefined ? poses[i].n[k] : poses[i][k])
  let time = 4, pulse = null
  const waiting = []

  function blend(k) {
    const i = Math.min(poses.length - 2, Math.floor(view.at)), t = smooth(view.at - i)
    const a = pick(i, k), b = pick(i + 1, k)
    if (k === 'dragon') return dragon.marks[a] + (dragon.marks[b] - dragon.marks[a]) * t
    return Array.isArray(a) ? a.map((v, j) => v + (b[j] - v) * t) : a + (b - a) * t
  }

  function pose(dt) {
    const intro = view.intro, settle = outQuint((intro - .1) / .9)
    const cam = blend('cam'), at = blend('look'), shift = blend('shift')
    const between = Math.sin((view.at % 1) * Math.PI)
    const drift = view.calm ? 0 : 1
    eye.set(...cam)
    eye.x += Math.sin(time * .21) * .1 * drift + view.px * .55
    eye.y += Math.sin(time * .17 + 1) * .06 * drift - view.py * .28 + between * .35
    eye.z += between * .9
    // Opening move: low and close to the floor, then out to the full composition.
    const open = 1 - outCubic(intro)
    eye.y -= open * 1.35; eye.z -= open * 3.1; eye.x += open * 2.4
    look.set(at[0], at[1] - open * .9, at[2])
    camera.position.copy(eye)
    camera.fov = blend('fov') * (1 + open * .22)
    camera.aspect = width / height
    camera.up.set(Math.sin(open * .18), 1, 0)
    camera.lookAt(look)
    const free = 1 - open * .55
    camera.setViewOffset(width, height, -shift[0] * width * free, shift[1] * height * free, width, height)
    camera.updateProjectionMatrix()
    camera.updateMatrixWorld()

    const p = blend('phone'), r = blend('rot')
    phone.group.position.set(p[0], p[1] - (1 - outQuint((intro - .16) / .72)) * 3.9 + Math.sin(time * .8) * .035 * drift, p[2])
    // In the third chapter the phone turns over each time it changes screen.
    const spin = view.at > 1.5 ? view.step : 0
    const whole = Math.floor(spin + .0001), part = smooth((spin - whole - .15) / .7)
    const turn = (whole + part) * TAU * (view.at < 3 ? 1 : 0)
    const passage = view.at < 1 ? 0 : view.at < 2 ? smooth(view.at - 1) * TAU : 0
    phone.group.rotation.set(
      r[0] - view.py * .06 + Math.sin(time * .6) * .012 * drift,
      r[1] - (1 - settle) * TAU * 1.25 + turn + passage + view.px * .13,
      r[2] + (1 - settle) * .5, 'YXZ')
    phone.group.visible = view.at < 2.98 || view.at > 3.02
    phone.state.explode = blend('explode')
    const screens = ['type', 'cast', 'switch']
    phone.show(view.at > 1.5 && view.at < 2.6 ? screens[Math.min(2, Math.round(spin))] : 'remote')
    phone.update(dt)
    phone.screenMaterial.emissiveIntensity = .15 + .85 * smooth((intro - .42) / .2)

    tv.group.visible = blend('tv') > .01
    tv.state.on = smooth((blend('tv') - .55) * 2.4)
    tv.group.position.y = blend('tvY')
    tv.update(dt, view.calm)

    const flightIn = outQuint(intro) * .88 + outCubic(intro) * .12
    const distance = view.at === 0 || intro < 1 ? dragon.marks.start + (blend('dragon') - dragon.marks.start) * flightIn : blend('dragon')
    dragon.update(distance + (view.calm ? 0 : Math.sin(time * .35) * .16), time, view.calm ? 1 : 0, { x: view.px, y: view.py })

    const u = floor.material.uniforms
    u.uGlow.value = blend('glow') * smooth(intro * 2.2)
    const pool = blend('pool')
    u.uCentre.value.set(pool[0], pool[1])
    motes.material.uniforms.uShow.value = smooth(intro * 1.6 - .4)
    grade.uniforms.uFlash.value = Math.exp(-Math.pow((intro - .52) * 11, 2)) * 1.4

    if (pulse) {
      pulse.t += dt / .62
      charge.value = clamp(1 - pulse.t, .0011, .998)
      if (pulse.t >= .8 && !pulse.done) { pulse.done = true; waiting.splice(0).forEach(f => f()) }
      if (pulse.t >= 1) { pulse = null; charge.value = 0 }
    }
  }

  function anchors() {
    if (view.at < .7 || view.at > 1.35) return
    phone.group.updateMatrixWorld()
    const list = {}
    for (const [name, get] of Object.entries(phone.anchors)) {
      point.set(...get()).applyMatrix4(phone.group.matrixWorld)
      const depth = point.distanceTo(camera.position)
      point.project(camera)
      list[name] = [(point.x * .5 + .5) * width, (.5 - point.y * .5) * height, phone.radius * .56 / depth / Math.tan(camera.fov * Math.PI / 360) * height]
    }
    onDial(list)
  }

  // Lower the resolution, then the mirror, if the device cannot keep up.
  let samples = -12, spent = 0
  let last = 0
  function govern(dt) {
    if (dt > .2) return
    if (samples++ < 0) return
    spent += dt
    if (spent < .7) return
    const mean = spent / samples
    last = mean
    samples = spent = 0
    if (mean > .022 && ratio > .8) { ratio = Math.max(.8, ratio * clamp(Math.sqrt(.0165 / mean), .6, .92)); resize() }
    else if (mean > .03 && floor.material.uniforms.uMirror.value) {
      floor.material.uniforms.uMirror.value = 0
    }
  }

  function frame(dt) {
    const slow = Math.min(dt, .05)
    if (view.calm) { view.at = Math.round(view.want); view.step = Math.round(view.wantStep); view.intro = 1; view.px = view.py = 0 }
    else {
      time += slow
      const k = 1 - Math.exp(-slow * 5.5)
      view.at += (view.want - view.at) * k
      if (Math.abs(view.want - view.at) < .0004) view.at = view.want
      view.step += (view.wantStep - view.step) * k
      view.px += (view.x - view.px) * (1 - Math.exp(-slow * 3))
      view.py += (view.y - view.py) * (1 - Math.exp(-slow * 3))
      if (view.intro < 1) view.intro = Math.min(1, view.intro + slow / (view.skip || view.want > .04 ? .7 : 4.2))
      govern(dt)
    }
    clock.value = time
    pose(slow)
    anchors()
    mirror()
    composer.render(slow)
  }

  function press(name) {
    phone.press(name)
    let result = ''
    const land = () => { result = tv.key(name); tv.flash() }
    if (view.calm) land()
    else { waiting.splice(0).forEach(f => f()); waiting.push(land); pulse = { t: 0 } }
    return result
  }

  resize()
  const ready = renderer.compileAsync(scene, camera)
  return {
    view, frame, resize, press, tv, ready,
    get narrow() { return narrow },
    settled: () => view.intro >= 1 && view.at === view.want,
    quality: () => ({ tv: { mode: tv.state.mode, x: tv.state.x, y: tv.state.y, open: tv.state.wantOpen }, gpu: renderer.getContext().getParameter(renderer.getContext().RENDERER), ratio, small, samples: composer.readBuffer.samples, frame: last, mirror: floor.material.uniforms.uMirror.value }),
  }
}
