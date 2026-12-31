import * as THREE from 'three'
import { crisp } from './glass.js'

const W = 1280, H = 720
const font = (size, weight = 600) => `${weight} ${size}px "Hanken Grotesk", Arial, sans-serif`
const tiles = ['Films', 'Shows', 'Music', 'Photos', 'Live', 'Search', 'Radio', 'Games', 'Kids', 'Inputs']
const hues = [158, 188, 132, 42, 172, 148, 205, 120, 60, 166]

export function createTv(maxAnisotropy = 8) {
  const group = new THREE.Group()
  const w = 6.4, h = 3.6
  const metal = new THREE.MeshPhysicalMaterial({ color: '#3c4a45', metalness: 1, roughness: .3, envMapIntensity: 1.3 })
  const cabinet = new THREE.Mesh(new THREE.BoxGeometry(w + .1, h + .1, .09), metal)
  cabinet.position.z = -.05
  const hump = new THREE.Mesh(new THREE.BoxGeometry(w * .62, h * .5, .16), metal)
  hump.position.set(0, -.5, -.15)
  group.add(cabinet, hump)
  for (const s of [-1, 1]) for (const z of [-1, 1]) {
    const foot = new THREE.Mesh(new THREE.CylinderGeometry(.028, .02, .86, 14), metal)
    foot.position.set(s * 2.3, -h / 2 - .33, z * .26)
    foot.rotation.x = -z * .62
    group.add(foot)
  }
  const canvas = document.createElement('canvas')
  canvas.width = W * 1.5; canvas.height = H * 1.5
  const g = canvas.getContext('2d')
  g.scale(1.5, 1.5)
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.anisotropy = maxAnisotropy
  const material = crisp(new THREE.MeshBasicMaterial({ map: texture }))
  const panel = new THREE.Mesh(new THREE.PlaneGeometry(w, h), material)
  panel.position.z = -.003
  group.add(panel)
  // Light spilling off the panel
  const spill = new THREE.PointLight('#3dffae', 0, 14, 1.6)
  spill.position.set(0, -.4, 2.2)
  group.add(spill)

  const state = { mode: 'home', x: 1, y: 0, fx: 1, fy: 0, open: 0, wantOpen: 0, on: 0 }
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
  const modes = {
    home,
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
  function show(mode) { if (state.mode !== mode) { state.mode = mode; state.open = state.wantOpen = 0; dirty = true } }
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
    spill.intensity = state.on * 9
  }
  document.fonts?.ready.then(() => { dirty = true })
  return { group, state, show, key, update, redraw: () => { dirty = true }, flash: () => { flash = 1 } }
}
