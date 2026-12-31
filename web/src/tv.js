import * as THREE from 'three'
import { crisp, sheen } from './glass.js'
import { paintPhoto } from './art.js'

const W = 1280, H = 720
const font = (size, weight = 600) => `${weight} ${size}px "Hanken Grotesk", Arial, sans-serif`
const tiles = ['Films', 'Shows', 'Music', 'Photos', 'Live', 'Search', 'Radio', 'Games', 'Kids', 'Inputs']
const hues = [158, 188, 132, 42, 172, 148, 205, 120, 60, 166]

function slab(w, h, r, depth, bevel) {
  const s = new THREE.Shape(), x = w / 2 - bevel, y = h / 2 - bevel
  s.moveTo(-x + r, -y); s.lineTo(x - r, -y); s.quadraticCurveTo(x, -y, x, -y + r); s.lineTo(x, y - r); s.quadraticCurveTo(x, y, x - r, y)
  s.lineTo(-x + r, y); s.quadraticCurveTo(-x, y, -x, y - r); s.lineTo(-x, -y + r); s.quadraticCurveTo(-x, -y, -x + r, -y)
  const g = new THREE.ExtrudeGeometry(s, { depth: depth - bevel * 2, bevelEnabled: true, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 6, curveSegments: 14 })
  g.translate(0, 0, -depth + bevel)
  return g
}
const PHOTO = document.createElement('canvas')
PHOTO.width = 1600; PHOTO.height = 900
paintPhoto(PHOTO.getContext('2d'), 1600, 900)
export { PHOTO }
export const QUERY = 'tamil songs'
const genres = ['News', 'Sport', 'Films', 'Music', 'Kids', 'Nature']

// `stand` is 'pedestal', 'blade' or 'feet', so a row of televisions reads as different sets.
export function createTv(maxAnisotropy = 8, { stand = 'pedestal', detail = 1.5, light = true } = {}) {
  const group = new THREE.Group()
  const w = 6.4, h = 3.6
  const metal = new THREE.MeshPhysicalMaterial({ color: '#59655f', metalness: .85, roughness: .62, envMapIntensity: .8 })
  const shell = new THREE.MeshPhysicalMaterial({ color: '#0a1512', metalness: .5, roughness: .42, clearcoat: .5, envMapIntensity: .9 })
  const add = (geometry, material, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(geometry, material); m.position.set(x, y, z); group.add(m); return m }
  // Brushed metal band, black glass front and a deeper electronics housing behind
  add(slab(w + .15, h + .15, .06, .12, .034), metal, 0, 0, -.004)
  add(slab(w + .085, h + .085, .035, .012, .003), new THREE.MeshPhysicalMaterial({ color: '#010202', roughness: .08, clearcoat: 1 }), 0, 0, .002)
  add(slab(w * .74, h * .62, .16, .2, .05), shell, 0, -.42, -.1)
  add(slab(.34, .035, .01, .03, .006), shell, 0, -h / 2 - .073, .002)
  const led = add(new THREE.CircleGeometry(.011, 16), new THREE.MeshBasicMaterial({ color: '#41efa6' }), 0, -h / 2 - .073, .004)
  const ground = -h / 2 - .73
  if (stand === 'pedestal') {
    add(slab(.62, .86, .05, .07, .015), metal, 0, -h / 2 - .3, -.13)
    const foot = add(slab(2.5, 1.02, .22, .05, .018), metal, 0, ground + .055, -.06)
    foot.rotation.x = -Math.PI / 2
  } else if (stand === 'blade') {
    for (const s of [-1, 1]) {
      const leg = add(slab(.075, .8, .02, .5, .012), metal, s * 2.15, -h / 2 - .36, .16)
      leg.rotation.z = s * .14
      add(slab(.13, .04, .012, .84, .01), metal, s * 2.21, ground + .03, .32)
    }
  } else for (const s of [-1, 1]) for (const z of [-1, 1]) {
    const foot = add(new THREE.CylinderGeometry(.034, .02, .84, 20), metal, s * 2.35, -h / 2 - .36, z * .23)
    foot.rotation.x = -z * .55
  }
  const canvas = document.createElement('canvas')
  canvas.width = W * detail; canvas.height = H * detail
  const g = canvas.getContext('2d')
  g.scale(detail, detail)
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.anisotropy = maxAnisotropy
  const material = crisp(new THREE.MeshBasicMaterial({ map: texture }))
  const panel = new THREE.Mesh(new THREE.PlaneGeometry(w, h), material)
  panel.position.z = .006
  group.add(panel)
  // Only the reflections of the front glass are drawn, added over the picture.
  const glass = add(new THREE.PlaneGeometry(w, h), sheen(), 0, 0, .009)
  glass.renderOrder = 1
  // Light spilling off the panel
  const spill = new THREE.PointLight('#3dffae', 0, 14, 1.6)
  spill.position.set(0, -1.1, 1.5)
  if (light) group.add(spill)

  const state = { name: '', brand: '', hue: 158, typed: 0, mode: 'home', x: 1, y: 0, fx: 1, fy: 0, open: 0, wantOpen: 0, on: 0, channel: 12, entry: '', guide: false }
  let dirty = true

  function wallpaper() {
    const b = g.createLinearGradient(0, 0, W, H)
    b.addColorStop(0, '#03130f'); b.addColorStop(1, '#010605')
    g.fillStyle = b; g.fillRect(0, 0, W, H)
    g.globalCompositeOperation = 'lighter'
    for (const [x, y, r, c] of [[950, 60, 620, 'rgba(10,150,95,.55)'], [300, 760, 560, 'rgba(0,90,80,.6)'], [1240, 460, 380, 'rgba(120,220,90,.2)']]) {
      const q = g.createRadialGradient(x, y, 0, x, y, r)
      q.addColorStop(0, c); q.addColorStop(1, 'rgba(0,0,0,0)')
      g.fillStyle = q; g.fillRect(0, 0, W, H)
    }
    g.lineWidth = 2
    for (let i = 0; i < 26; i++) {
      g.strokeStyle = `rgba(90,255,180,${.02 + .1 * Math.pow(Math.sin(i / 26 * Math.PI), 2)})`
      g.beginPath()
      for (let x = 0; x <= W; x += 20) {
        const y = 250 + i * 7 + Math.sin(x * .0045 + i * .09) * (90 - i * 2) + Math.sin(x * .011 - i * .05) * 18
        x ? g.lineTo(x, y) : g.moveTo(x, y)
      }
      g.stroke()
    }
    g.globalCompositeOperation = 'source-over'
  }
  const pill = (x, y, a, b, r) => { g.beginPath(); g.roundRect(x, y, a, b, r) }
  function art(i, x, y, a, b) {
    const hue = hues[i]
    const q = g.createLinearGradient(x, y, x + a, y + b)
    q.addColorStop(0, `hsl(${hue} 62% 34%)`); q.addColorStop(1, `hsl(${hue + 22} 70% 9%)`)
    g.save(); pill(x, y, a, b, 18 * a / 210); g.clip()
    g.fillStyle = q; g.fillRect(x, y, a, b)
    g.strokeStyle = `hsl(${hue} 90% 75% / .4)`; g.lineWidth = 2
    for (let k = 0; k < 5; k++) { g.beginPath(); g.arc(x + a * (.25 + (i % 3) * .25), y + b * 1.05, b * (.3 + k * .22), 0, 7); g.stroke() }
    g.restore()
  }
  function home() {
    wallpaper()
    g.textAlign = 'left'; g.textBaseline = 'alphabetic'
    g.fillStyle = '#fff'; g.font = font(54, 700); g.fillText('Good evening', 76, 128)
    g.fillStyle = 'rgba(220,240,230,.65)'; g.font = font(24, 500); g.fillText('Living Room TV', 78, 168)
    g.textAlign = 'right'; g.fillText('11:37', W - 76, 126)
    const at = (c, r) => [76 + c * 230, 292 + r * 190]
    const dist = i => Math.max(0, 1 - Math.hypot(i % 5 - state.fx, Math.floor(i / 5) - state.fy))
    for (const i of tiles.map((_, k) => k).sort((a, b) => dist(a) - dist(b))) {
      const [x, y] = at(i % 5, Math.floor(i / 5)), f = dist(i), s = f * 13
      if (f > .02) { g.shadowColor = 'rgba(60,255,170,.6)'; g.shadowBlur = 46 * f; g.fillStyle = '#000'; pill(x - s, y - s, 210 + 2 * s, 140 + 2 * s, 18); g.fill(); g.shadowBlur = 0 }
      art(i, x - s, y - s, 210 + 2 * s, 140 + 2 * s)
      if (f > .02) { g.strokeStyle = `rgba(235,255,245,${f})`; g.lineWidth = 5; pill(x - s, y - s, 210 + 2 * s, 140 + 2 * s, 19); g.stroke() }
      g.fillStyle = '#fff'; g.textAlign = 'left'; g.font = font(24, 650); g.fillText(tiles[i], x + 16, y + 122)
    }
    if (state.open > .01) {
      const o = state.open, i = state.y * 5 + state.x, [x, y] = at(state.x, state.y)
      const m = (a, b) => a + (b - a) * o
      art(i, m(x, 0), m(y, 0), m(210, W), m(140, H))
      g.globalAlpha = Math.max(0, o * 2 - 1)
      g.fillStyle = '#fff'; g.font = font(110, 750); g.fillText(tiles[i], 84, H - 150)
      g.font = font(28, 500); g.fillStyle = 'rgba(255,255,255,.7)'; g.fillText('Press OK to go back', 90, H - 92)
      g.globalAlpha = 1
    }
  }
  function centred(title, line, brand) {
    wallpaper()
    g.fillStyle = 'rgba(1,8,6,.72)'; g.fillRect(0, 0, W, H)
    g.textAlign = 'center'
    g.fillStyle = '#5dffb4'; g.font = font(28, 650); g.fillText(brand, W / 2, 132)
    g.fillStyle = '#fff'; g.font = font(58, 700); g.fillText(title, W / 2, 226)
    if (line) { g.fillStyle = 'rgba(220,240,230,.72)'; g.font = font(28, 500); g.fillText(line, W / 2, 282) }
  }
  function code(brand, value) {
    centred('Pair your phone', 'Enter this code in Shenron’s Remote', brand)
    const a = 104, gap = 20, all = value.length * a + (value.length - 1) * gap
    ;[...value].forEach((c, i) => {
      const x = W / 2 - all / 2 + i * (a + gap)
      g.fillStyle = '#0d2a20'; pill(x, 366, a, 142, 22); g.fill()
      g.strokeStyle = '#2f8f68'; g.lineWidth = 2; g.stroke()
      g.fillStyle = '#fff'; g.font = font(78, 700); g.fillText(c, x + a / 2, 465)
    })
  }
  function allow(brand) {
    centred('Allow this phone?', 'Shenron’s Remote wants to connect', brand)
    ;['Allow', 'Deny'].forEach((t, i) => {
      const x = W / 2 + (i ? 14 : -294)
      g.fillStyle = i ? '#12241e' : '#41efa6'; pill(x, 390, 280, 92, 46); g.fill()
      g.fillStyle = i ? '#fff' : '#02150d'; g.font = font(34, 700); g.fillText(t, x + 140, 448)
    })
  }
  function typing() {
    const n = Math.min(QUERY.length, Math.floor(state.typed)), next = QUERY[Math.min(QUERY.length - 1, Math.max(0, n - 1))]
    wallpaper()
    g.fillStyle = 'rgba(1,8,6,.62)'; g.fillRect(0, 0, W, H)
    g.textAlign = 'left'; g.textBaseline = 'alphabetic'
    g.fillStyle = 'rgba(10,34,26,.95)'; pill(76, 62, W - 152, 104, 20); g.fill()
    g.strokeStyle = '#41efa6'; g.lineWidth = 3; g.stroke()
    g.font = font(52, 600); g.fillStyle = n ? '#fff' : 'rgba(210,235,224,.6)'
    const text = n ? QUERY.slice(0, n) : 'Search'
    g.fillText(text, 112, 132)
    if (n < QUERY.length) { g.fillStyle = '#41efa6'; g.fillRect(n ? 118 + g.measureText(QUERY.slice(0, n).replace(/ $/, '\u00a0')).width : 104, 86, 4, 56) }
    const keys = [...'ABCDEFGHIJKLMNOPQRSTUVWXYZ', 'Space'], a = 150, b = 96, gap = 13
    keys.forEach((k, i) => {
      const x = 76 + (i % 7) * (a + gap), y = 212 + Math.floor(i / 7) * (b + gap), wide = k === 'Space' ? a * 2 + gap : a
      const hit = n > 0 && (k === 'Space' ? next === ' ' : k.toLowerCase() === next)
      if (hit) { g.shadowColor = 'rgba(70,255,175,.8)'; g.shadowBlur = 44 }
      g.fillStyle = hit ? '#eafff5' : 'rgba(18,54,42,.92)'; pill(x, y, wide, b, 16); g.fill(); g.shadowBlur = 0
      g.fillStyle = hit ? '#02150d' : '#d5e8df'; g.font = font(38, 650); g.textAlign = 'center'; g.fillText(k, x + wide / 2, y + 62)
    })
  }
  function named() {
    const q = g.createLinearGradient(0, 0, W, H)
    q.addColorStop(0, `hsl(${state.hue} 72% 24%)`); q.addColorStop(1, `hsl(${state.hue + 24} 80% 4%)`)
    g.fillStyle = q; g.fillRect(0, 0, W, H)
    g.lineWidth = 2
    for (let i = 0; i < 15; i++) { g.strokeStyle = `hsl(${state.hue} 90% 76% / ${.3 - i * .018})`; g.beginPath(); g.arc(W * .86, H * 1.02, 110 + i * 62, 0, 7); g.stroke() }
    g.textAlign = 'left'; g.fillStyle = '#fff'; g.font = font(112, 750); g.fillText(state.name, 84, 326)
    g.font = font(44, 550); g.fillStyle = 'rgba(255,255,255,.82)'; g.fillText(state.brand, 90, 396)
  }
  // A made-up channel. The number appears as it is typed, then the picture changes.
  function live(source) {
    const hue = hues[state.channel % 10], name = genres[state.channel % 6]
    const q = g.createLinearGradient(0, 0, W, H)
    q.addColorStop(0, `hsl(${hue} 70% 27%)`); q.addColorStop(1, `hsl(${hue + 26} 80% 5%)`)
    g.fillStyle = q; g.fillRect(0, 0, W, H)
    g.lineWidth = 2
    for (let i = 0; i < 15; i++) { g.strokeStyle = `hsl(${hue} 90% 76% / ${.32 - i * .019})`; g.beginPath(); g.arc(W * (.2 + (state.channel % 5) * .16), H * 1.02, 110 + i * 62, 0, 7); g.stroke() }
    g.textBaseline = 'alphabetic'; g.textAlign = 'left'
    if (source) { g.fillStyle = 'rgba(1,10,7,.7)'; pill(W - 468, 62, 392, 66, 33); g.fill(); g.fillStyle = '#5dffb4'; g.font = font(30, 650); g.fillText(source, W - 436, 106) }
    if (state.guide) {
      g.fillStyle = 'rgba(1,10,7,.84)'; g.fillRect(0, 0, W, H)
      g.fillStyle = '#fff'; g.font = font(54, 700); g.fillText('Guide', 76, 122)
      const first = Math.max(1, state.channel - 2)
      for (let i = 0; i < 5; i++) {
        const n = first + i, on = n === state.channel, y = 170 + i * 98
        g.fillStyle = on ? '#e9fff4' : 'rgba(24,62,48,.85)'; pill(76, y, W - 152, 84, 18); g.fill()
        g.fillStyle = on ? '#02150d' : '#d5e8df'; g.font = font(38, 700); g.fillText(n, 112, y + 56); g.fillText(genres[n % 6], 260, y + 56)
      }
      return
    }
    g.fillStyle = '#fff'; g.font = font(120, 750); g.fillText(name, 80, H - 142)
    g.font = font(40, 550); g.fillStyle = 'rgba(255,255,255,.82)'; g.fillText(`Channel ${state.channel}`, 88, H - 78)
    const text = state.entry ? state.entry + '–' : String(state.channel)
    g.font = font(170, 750)
    g.fillStyle = state.entry ? '#5dffb4' : '#fff'; g.fillText(text, 78, 200)
  }
  // Scrolling types 104, tunes it, then steps up one.
  function flip(d) {
    show('live')
    const [channel, entry] = d < .16 ? [12, ''] : d < .28 ? [12, '1'] : d < .4 ? [12, '10'] : d < .54 ? [12, '104'] : d < .8 ? [104, ''] : [105, '']
    if (state.channel !== channel || state.entry !== entry) { Object.assign(state, { channel, entry }); dirty = true }
  }
  function choose(title, brand, rows, selected) {
    wallpaper()
    g.fillStyle = 'rgba(1,8,6,.72)'; g.fillRect(0, 0, W, H)
    g.textAlign = 'left'
    g.fillStyle = '#5dffb4'; g.font = font(30, 650); g.fillText(brand, 80, 118)
    g.fillStyle = '#fff'; g.font = font(64, 700); g.fillText(title, 78, 200)
    rows.forEach((t, i) => {
      const y = 282 + i * 112, on = i === selected
      g.fillStyle = on ? '#41efa6' : '#12241e'; pill(78, y, 620, 92, 24); g.fill()
      g.fillStyle = on ? '#02150d' : '#d5e8df'; g.font = font(36, 700); g.fillText(t, 114, y + 58)
    })
  }
  let tuning
  function commit() {
    clearTimeout(tuning)
    if (+state.entry) state.channel = +state.entry
    state.entry = ''; dirty = true
  }
  function tune(name) {
    show('live')
    if (/^\d$/.test(name)) {
      state.guide = false
      state.entry = (state.entry.length > 3 ? '' : state.entry) + name
      clearTimeout(tuning); tuning = setTimeout(commit, 1300)
    } else {
      if (name === 'Up' || name === 'Down') { state.entry = ''; clearTimeout(tuning); state.channel = Math.min(9999, Math.max(1, state.channel + (name === 'Up' ? 1 : -1))) }
      if (name === 'Guide') { commit(); state.guide = !state.guide }
      if (name === 'OK') { commit(); state.guide = false }
      if (name === 'Back') { clearTimeout(tuning); state.entry = ''; state.guide = false }
    }
    dirty = true
  }
  const modes = {
    live: () => live(''), cec: () => live('HDMI 1: set-top box'),
    ignored: () => centred('No response', 'This box only listens to its own remote', 'HDMI 1: set-top box'),
    boxmenu: () => choose('HDMI-CEC', 'Set-top box settings', ['Off', 'On'], 1),
    tuningkeys: () => choose('Device Control Keys', 'Sony BRAVIA', ['None', 'Normal', 'Tuning Keys'], 2),
    home, typing, named,
    photo: () => g.drawImage(PHOTO, 0, 0, W, H),
    off: () => { g.fillStyle = '#000'; g.fillRect(0, 0, W, H) },
    sony: () => code('Sony BRAVIA', '4827'),
    android: () => code('Android TV & Google TV', '7C4A1F'),
    samsung: () => allow('Samsung'),
    lg: () => allow('LG webOS'),
    dlna: () => {
      art(3, 0, 0, W, H)
      g.textAlign = 'left'; g.fillStyle = '#fff'; g.font = font(64, 750); g.fillText('Playing from your phone', 84, H - 176)
      g.fillStyle = 'rgba(255,255,255,.25)'; pill(86, H - 116, W - 172, 10, 5); g.fill()
      g.fillStyle = '#5dffb4'; pill(86, H - 116, (W - 172) * .38, 10, 5); g.fill()
    },
    ready: () => {
      centred('Connected', 'This phone is remembered', 'Shenron’s Remote')
      g.strokeStyle = '#41efa6'; g.lineWidth = 16; g.lineCap = g.lineJoin = 'round'
      g.beginPath(); g.arc(W / 2, 450, 94, 0, 7); g.stroke()
      g.beginPath(); g.moveTo(W / 2 - 42, 452); g.lineTo(W / 2 - 10, 484); g.lineTo(W / 2 + 46, 420); g.stroke()
    },
  }
  function paint() { modes[state.mode](); texture.needsUpdate = true; dirty = false }
  function show(mode) { if (state.mode !== mode) { state.mode = mode; state.open = state.wantOpen = 0; state.guide = false; dirty = true } }
  function type(n) { show('typing'); if (Math.floor(n) !== Math.floor(state.typed)) dirty = true; state.typed = n }
  function key(name) {
    show('home')
    if (name === 'OK') state.wantOpen = state.wantOpen ? 0 : 1
    else {
      state.wantOpen = 0
      if (name === 'Left') state.x = Math.max(0, state.x - 1)
      if (name === 'Right') state.x = Math.min(4, state.x + 1)
      if (name === 'Up') state.y = 0
      if (name === 'Down') state.y = 1
    }
    return tiles[state.y * 5 + state.x]
  }
  let flash = 0
  function update(dt, instant) {
    const k = instant ? 1 : 1 - Math.exp(-dt * 13)
    for (const [a, b] of [['fx', 'x'], ['fy', 'y'], ['open', 'wantOpen']]) {
      const d = state[b] - state[a]
      if (Math.abs(d) > .002) { state[a] += d * k; dirty = true } else state[a] = state[b]
    }
    if (dirty && group.visible) { paint(); }
    flash *= Math.exp(-dt * 5)
    material.color.setScalar(state.on * (.9 + flash * .35))
    spill.intensity = state.on * 3.2
    led.material.color.set(state.on > .4 ? '#41efa6' : '#b3372b')
  }
  document.fonts?.ready.then(() => { dirty = true })
  return { group, state, show, type, key, tune, flip, update, redraw: () => { dirty = true }, flash: () => { flash = 1 } }
}
