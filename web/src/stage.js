import * as THREE from 'three'
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js'
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js'
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js'
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js'
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js'
import { clock, charge, environment } from './glass.js'
import { createDragon } from './dragon.js'
import { createPhone, KEYPAD } from './phone.js'
import { createTv, PHOTO, QUERY } from './tv.js'
import { createFloor, createMotes } from './floor.js'

const TAU = Math.PI * 2
const clamp = (t, a = 0, b = 1) => Math.min(b, Math.max(a, t))
const smooth = t => { t = clamp(t); return t * t * (3 - 2 * t) }
const outQuint = t => 1 - Math.pow(1 - clamp(t), 5)
const outCubic = t => 1 - Math.pow(1 - clamp(t), 3)

// One art-directed composition per chapter. `n` overrides it on narrow screens.
// `shift` moves the picture on the page: right and up are positive.
const TVZ = -3.5
const show = { cam: [0, 1, 10], look: [0, .5, -3], fov: 36, shift: [-.035, -.15], tv: 1, tvY: .75, explode: 0, glow: .55, pool: [0, -1.6], row: 0, screen: 'remote' }
const tall = { cam: [0, 2.7, 11.4], look: [0, .1, -3], fov: 53, shift: [0, -.045] }
const home = [
  { // Your TV. One remote.
    cam: [0, .25, 9.6], look: [0, .05, 0], fov: 28, shift: [0, -.165], phone: [.13, .05, 0], rot: [-.04, -.26, -.07],
    explode: 0, tv: 0, tvY: -5.5, glow: 1, pool: [0, 0], row: 0, screen: 'remote',
    n: { fov: 44, shift: [0, -.05] },
  },
  { ...show, phone: [3.05, .02, .5], rot: [-.03, -.4, .04], screen: 'keyboard', // Type it.
    n: { ...tall, phone: [.78, -.2, 2.3], rot: [-.1, -.28, .05] } },
  { ...show, phone: [-3.05, .02, .5], rot: [-.03, .42, -.04], screen: 'cast', shift: [.035, -.15], // Cast it.
    n: { ...tall, phone: [-.78, -.2, 2.3], rot: [-.1, .28, -.05] } },
  { ...show, cam: [0, 1.25, 11], phone: [2.95, -.05, 1.1], rot: [-.03, -.36, .04], screen: 'saved', row: 1, // Switch it.
    n: { ...tall, phone: [.78, -.2, 2.3], rot: [-.1, -.28, .05] } },
  { ...show, cam: [.4, 1.5, 9.8], phone: [2.85, .42, .9], rot: [-.5, -.42, -.05], explode: 1, shift: [-.05, -.145], pool: [1.6, .6], // Right under your thumb.
    n: { ...tall, cam: [0, 3, 11.4], phone: [.1, -.15, 2.6], rot: [-.62, -.2, -.04] } },
  { ...show, cam: [0, 1.1, 10.4], phone: [2.9, .2, 1.5], rot: [-.06, -.36, .04], screen: 'channels', // Change the channel.
    n: { ...tall, phone: [.78, -.2, 2.3], rot: [-.1, -.28, .05] } },
  { // A remote app without the catch.
    cam: [0, .2, 10.4], look: [0, 0, 0], fov: 28, shift: [0, -.02], phone: [0, 0, 0], rot: [-.02, .3, 0],
    explode: 0, tv: 0, tvY: -5.5, glow: .5, pool: [0, 0], row: 0, screen: 'remote', n: { fov: 38 },
  },
  { ...show, cam: [0, .95, 9.6], phone: [0, -6, 1], rot: [0, 0, 0], fov: 47, shift: [0, -.022], // Find your TV.
    n: { ...tall, cam: [0, 1, 13], phone: [0, -6, 1], shift: [0, .085] } },
  { ...show, phone: [3.05, .02, .5], rot: [-.03, -.4, .04], fov: 47, shift: [-.035, -.015], screen: 'saved', // Get connected.
    n: { ...tall, phone: [.78, -.2, 2.3], rot: [-.1, -.28, .05], shift: [0, .05] } },
  { // Get the remote.
    cam: [0, .1, 9.6], look: [0, .05, 0], fov: 28, shift: [0, -.165], phone: [.13, .05, 0], rot: [-.04, .24, -.05],
    explode: 0, tv: 0, tvY: -5.5, glow: 1, pool: [0, 0], row: 0, screen: 'remote',
    n: { fov: 44, shift: [0, -.05] },
  },
]
const channels = [
  { ...home[0], screen: 'channels', cam: [0, .1, 12.4], shift: [0, -.12], n: { fov: 40, shift: [0, -.03] } }, // Change the channel.
  { ...show, cam: [0, 1, 10], phone: [2.62, .56, 2.6], rot: [-.1, -.32, .03], shift: [-.03, -.16], screen: 'channels', // Press a number.
    n: { ...tall, phone: [.44, 1.2, 6.25], rot: [-.2, -.12, .02] } },
  { ...home[7], screen: 'channels' }, // Got a set-top box?
  { ...home[8], screen: 'channels' }, // Pass the keys on.
  { ...home[9], screen: 'channels', cam: [0, .1, 12.4], shift: [0, -.12], n: { fov: 40, shift: [0, -.03] } },
]
// Where each page's special scenes are. A scene the page does not have sits far off the route.
const none = { type: -9, cast: -9, swap: -9, pad: -9, why: -9, picker: -9, setup: -9, steps: -9, keypad: -9, cec: -9, flip: -9 }
export const routes = {
  home: { poses: home, at: { ...none, type: 1, cast: 2, swap: 3, pad: 4, flip: 5, why: 6, picker: 7, setup: 8, steps: 8 }, pick: 'sony' },
  channels: { poses: channels, at: { ...none, keypad: 1, picker: 2, cec: 3, steps: 3 }, pick: 'live' },
}
const rooms = [ // The names shown in the app's own Saved TVs screen
  { name: 'Living room', brand: 'BRAVIA', hue: 158 }, { name: 'Bedroom', brand: 'Google TV', hue: 212 }, { name: 'Kitchen', brand: 'Samsung', hue: 28 },
]

const Grade = {
  uniforms: { tDiffuse: { value: null }, uTime: clock, uFlash: { value: 0 }, uAspect: { value: 1 } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }',
  fragmentShader: `uniform sampler2D tDiffuse; uniform float uTime, uFlash; varying vec2 vUv;
    float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
    void main(){
      vec2 c = vUv - .5; float r = dot(c, c);
      vec3 col = texture2D(tDiffuse, vUv).rgb;
      col = min(col, vec3(6.)) * (1. - smoothstep(.12, .75, r) * .75);
      col += vec3(.1, 1., .5) * uFlash * exp(-r * 9.) * .07;
      col += (h(gl_FragCoord.xy + fract(uTime) * 61.) - .5) * .0045;
      gl_FragColor = vec4(max(col, 0.), 1.);
    }`,
}

export function createStage(canvas, images, { onDial = () => {}, page = 'home' } = {}) {
  const { poses, at: AT, pick: firstPick } = routes[page]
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
  const dragon = createDragon(images.dragon, images.map, page)
  const phone = createPhone(images, renderer.capabilities.getMaxAnisotropy())
  const tv = createTv(renderer.capabilities.getMaxAnisotropy())
  Object.assign(tv.state, rooms[0])
  const sets = [tv, ...rooms.slice(1).map((room, i) => {
    const other = createTv(4, { stand: i ? 'feet' : 'blade', detail: small ? .6 : 1, light: false })
    Object.assign(other.state, room, { mode: 'named' })
    scene.add(other.group)
    return other
  })]
  // The photo in flight between the two screens
  const photo = new THREE.CanvasTexture(PHOTO)
  photo.colorSpace = THREE.SRGBColorSpace
  const card = new THREE.Mesh(new THREE.PlaneGeometry(1, .5625, 40, 1), new THREE.MeshBasicMaterial({ map: photo, side: THREE.DoubleSide }))
  const flat = card.geometry.attributes.position.array.slice()
  card.visible = false
  scene.add(card)
  const floor = createFloor(!small, [768, 432])
  const motes = createMotes(small ? 36 : 70)
  scene.add(dragon.group, phone.group, tv.group, floor, motes)
  // The mirror is drawn before the multisampled pass, never nested inside it.
  const reflect = small ? null : floor.onBeforeRender
  floor.onBeforeRender = () => {}
  let odd = false
  function mirror() {
    odd = !odd
    if (odd && !view.calm) return // reflections refresh every other frame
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

  // Never render below the display's own resolution (up to 1.5x): text on the screens must stay crisp.
  const sharpest = () => small ? Math.min(devicePixelRatio, 2) : Math.min(Math.max(devicePixelRatio, 1.5), 2)
  const softest = () => Math.max(1, Math.min(devicePixelRatio, 1.5))
  let width = 1, height = 1, narrow = false, ratio = sharpest()
  function resize() {
    width = canvas.clientWidth || innerWidth
    height = canvas.clientHeight || innerHeight
    narrow = width / height < .95
    renderer.setPixelRatio(ratio)
    renderer.setSize(width, height, false)
    composer.setPixelRatio(ratio)
    composer.setSize(width, height)
    bloom.setSize(width, height)
    motes.material.uniforms.uSize.value = height * ratio / 420
  }

  const view = { at: 0, want: 0, intro: 0, calm: false, x: 0, y: 0, px: 0, py: 0, skip: false, locals: poses.map(() => 0), wantLocals: poses.map(() => 0) }
  const look = new THREE.Vector3(), eye = new THREE.Vector3(), spot = new THREE.Vector3(), turn = new THREE.Quaternion(), rest = new THREE.Quaternion(), point = new THREE.Vector3()
  const pick = (i, k) => (narrow && poses[i].n && poses[i].n[k] !== undefined ? poses[i].n[k] : poses[i][k])
  let time = 4, pulse = null
  const waiting = []

  function blend(k) {
    const i = Math.min(poses.length - 2, Math.floor(view.at)), t = smooth(view.at - i)
    const a = pick(i, k), b = pick(i + 1, k)
    return Array.isArray(a) ? a.map((v, j) => v + (b[j] - v) * t) : a + (b - a) * t
  }

  // Each scene's own progress: 0 before it starts, 1 once passed.
  const during = i => view.locals[i]
  function carousel(dt) {
    const row = blend('row')
    const steps = during(AT.swap) * 2.999, whole = Math.floor(steps)
    let c = view.calm ? 0 : view.at > AT.swap + .5 ? 3 : Math.min(2, whole + smooth((steps - whole - .55) / .45))
    if (!view.calm && view.at > AT.swap && view.at < AT.swap + .5) c = 2 + smooth((view.at - AT.swap) * 2)
    sets.forEach((set, i) => {
      const rel = ((i - c + 4.5) % 3) - 1.5, away = Math.abs(rel)
      const extra = i > 0
      if (extra) set.group.visible = row > .01
      const keep = row > .01 ? rel : 0
      set.group.position.set(keep * 7.1 * (extra ? 1 : row), (extra ? .75 - (1 - row) * 6.5 : blend('tvY')), TVZ - away * 2.6 * row)
      set.group.rotation.y = -keep * .5 * row
      if (extra) { set.state.on = row * (1 - away * .62); set.update(dt, view.calm) }
    })
    return smooth((blend('tv') - .55) * 2.4) * (1 - Math.min(1, Math.abs(((4.5 - c) % 3) - 1.5)) * .62 * row)
  }
  function throwPhoto() {
    const q = view.at > AT.cast - .5 && view.at < AT.cast + .5 && !view.calm ? smooth((during(AT.cast) - .08) / .5) : 0
    card.visible = q > .001 && q < .999
    if (!card.visible) return
    phone.group.updateMatrixWorld()
    point.set(0, .15, .04).applyMatrix4(phone.group.matrixWorld)
    spot.copy(tv.group.position); spot.z += .03
    card.position.lerpVectors(point, spot, q)
    card.position.y += Math.sin(q * Math.PI) * .75
    card.position.z += Math.sin(q * Math.PI) * 1.5
    phone.group.getWorldQuaternion(turn)
    card.quaternion.slerpQuaternions(turn, rest, smooth(q * 1.15))
    card.rotateY(Math.sin(q * Math.PI) * -.35)
    card.scale.setScalar(1.02 + (6.4 - 1.02) * Math.pow(q, 1.35))
    const array = card.geometry.attributes.position.array, bend = Math.sin(q * Math.PI) * .13
    for (let i = 0; i < array.length; i += 3) array[i + 2] = flat[i + 2] + (Math.cos(flat[i] * 6.2 + q * 5) - .5) * bend
    card.geometry.attributes.position.needsUpdate = true
  }
  // What the television shows follows the story, except where a visitor chooses.
  function programme() {
    const near = Math.round(view.at)
    if (near === AT.type) tv.type(clamp((during(AT.type) - .06) / .8) * QUERY.length)
    else if (near === AT.cast) tv.show(view.calm || during(AT.cast) > .575 ? 'photo' : 'home')
    else if (near === AT.swap) tv.show('named')
    else if (near === AT.setup) tv.show(during(AT.setup) < .34 && !view.calm ? 'off' : during(AT.setup) < .67 && !view.calm ? 'sony' : 'ready')
    else if (near === AT.pad) { if (view.shown !== near) tv.show('home') }
    else if (near === AT.picker) { if (view.shown !== near) tv.show(view.brand || firstPick) }
    else if (near === AT.flip) tv.flip(view.calm ? .6 : during(AT.flip))
    else if (near === AT.keypad) { if (view.shown !== near) tv.show('live') }
    else if (near === AT.cec) tv.show(view.calm || during(AT.cec) >= .67 ? 'cec' : during(AT.cec) < .34 ? 'boxmenu' : 'tuningkeys')
    view.shown = near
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
    // One slow full turn beside the comparison, showing the back and edges.
    const spin = view.calm ? 0 : view.at > AT.why - 1 && view.at < AT.why + 1 ? smooth(view.at - AT.why + 1) * TAU * during(AT.why) : 0
    phone.group.position.set(p[0], p[1] - (1 - outQuint((intro - .16) / .72)) * 3.9 + Math.sin(time * .8) * .035 * drift, p[2])
    phone.group.rotation.set(
      r[0] - view.py * .06 + Math.sin(time * .6) * .012 * drift,
      r[1] - (1 - settle) * TAU * 1.25 + view.px * .13 + spin,
      r[2] + (1 - settle) * .5, 'YXZ')
    phone.group.visible = p[1] > -5.4
    phone.state.explode = blend('explode')
    key.intensity = 1.7 - phone.state.explode * 1.7 // no hot spot on the tilted glass
    const index = Math.min(poses.length - 2, Math.floor(view.at))
    Object.assign(phone.state, { from: poses[index].screen, to: poses[index + 1].screen, mix: smooth((view.at - index - .3) / .4) })
    phone.state.light = .15 + .85 * smooth((intro - .42) / .2)
    phone.update(dt)

    programme()
    tv.group.visible = blend('tv') > .01
    tv.state.on = carousel(dt)
    tv.update(dt, view.calm)
    throwPhoto()
    // Light sweeps slowly across metal and glass.
    scene.environmentRotation.y = Math.sin(time * .16) * .55 * drift
    const flying = card.visible ? 1 - smooth((during(AT.cast) - .08) / .5) : 0
    if (!pulse) charge.value = flying

    dragon.update({ at: view.at, intro, calm: view.calm, narrow, x: view.px, y: view.py })

    const u = floor.material.uniforms
    u.uGlow.value = blend('glow') * smooth(intro * 2.2)
    const pool = blend('pool')
    u.uCentre.value.set(pool[0], pool[1])
    motes.material.uniforms.uShow.value = smooth(intro * 1.6 - .4)
    grade.uniforms.uFlash.value = intro < 1 ? Math.exp(-Math.pow((intro - .52) * 11, 2)) * 1.4 : 0

    if (pulse) {
      pulse.t += dt / .62
      charge.value = clamp(1 - pulse.t, .0011, .998)
      if (pulse.t >= .8 && !pulse.done) { pulse.done = true; waiting.splice(0).forEach(f => f()) }
      if (pulse.t >= 1) { pulse = null; charge.value = 0 }
    }
  }

  function keypad() {
    phone.group.updateMatrixWorld()
    const list = {}, flat = p => { point.set(...p).applyMatrix4(phone.group.matrixWorld).project(camera); return [(point.x * .5 + .5) * width, (.5 - point.y * .5) * height] }
    for (const [name, box] of Object.entries(KEYPAD)) {
      const [l, r, t, b] = [box.left, box.right, box.top, box.bottom].map(flat)
      list[name] = [(l[0] + r[0]) / 2, (l[1] + r[1]) / 2, Math.hypot(r[0] - l[0], r[1] - l[1]), Math.hypot(b[0] - t[0], b[1] - t[1]), Math.atan2(r[1] - l[1], r[0] - l[0])]
    }
    onDial(list)
  }
  function anchors() {
    if (Math.abs(view.at - AT.keypad) < .4) return keypad()
    if (Math.abs(view.at - AT.pad) > .4) return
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

  // If the device cannot keep up, lower the supersampling, then drop the mirror,
  // then try once to win the resolution back when things have calmed down.
  let samples = -45, spent = 0, last = 0, good = 0, retried = false
  function govern(dt) {
    if (dt > .2) return
    if (samples++ < 0) return
    spent += dt
    if (spent < 1) return
    const mean = spent / samples
    last = mean
    samples = spent = 0
    const mirrored = floor.material.uniforms.uMirror
    good = mean < .0185 ? good + 1 : 0
    if (mean > .024 && ratio > softest()) { ratio = Math.max(softest(), ratio * clamp(Math.sqrt(.0165 / mean), .7, .92)); resize(); samples = -10 }
    else if (mean > .03 && mirrored.value) mirrored.value = 0
    else if (good > 5 && ratio < sharpest() && !retried) { retried = true; ratio = sharpest(); resize(); samples = -10 }
  }

  function frame(dt) {
    const slow = Math.min(dt, .05)
    if (view.calm) { view.at = Math.round(view.want); view.locals.fill(1); view.intro = 1; view.px = view.py = 0 }
    else {
      time += slow
      const k = 1 - Math.exp(-slow * 5.5)
      view.at += (view.want - view.at) * k
      if (Math.abs(view.want - view.at) < .0004) view.at = view.want
      view.locals.forEach((v, i) => { view.locals[i] = v + (view.wantLocals[i] - v) * (1 - Math.exp(-slow * 7)) })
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
    const tuner = AT.keypad > 0
    if (!tuner) phone.press(name)
    let result = ''
    const land = () => { result = tuner ? tv.tune(name) : tv.key(name); tv.flash() }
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
    quality: () => ({ at: +view.at.toFixed(2), local: +(view.locals[Math.round(view.at)] ?? 0).toFixed(2), tv: { mode: tv.state.mode, x: tv.state.x, y: tv.state.y, open: tv.state.wantOpen, channel: tv.state.channel, guide: tv.state.guide }, gpu: renderer.getContext().getParameter(renderer.getContext().RENDERER), ratio, small, samples: composer.readBuffer.samples, frame: last, mirror: floor.material.uniforms.uMirror.value }),
  }
}
