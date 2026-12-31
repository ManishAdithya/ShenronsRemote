import * as THREE from 'three'
import { crisp, jade } from './glass.js'

// Screen space matches the 1080 x 2400 captures of the app.
const SH = 3.1, SW = SH * 1080 / 2400, K = SH / 2400
const sx = x => (x / 1080 - .5) * SW, sy = y => (.5 - y / 2400) * SH
export const DIAL = { x: 540, y: 1163, r: 453, ok: 177 }

function rounded(w, h, r, x = 0, y = 0) {
  const s = new THREE.Shape(), l = x - w / 2, b = y - h / 2, k = .5523 * r
  s.moveTo(l + r, b)
  s.lineTo(l + w - r, b); s.bezierCurveTo(l + w - r + k, b, l + w, b + r - k, l + w, b + r)
  s.lineTo(l + w, b + h - r); s.bezierCurveTo(l + w, b + h - r + k, l + w - r + k, b + h, l + w - r, b + h)
  s.lineTo(l + r, b + h); s.bezierCurveTo(l + r - k, b + h, l, b + h - r + k, l, b + h - r)
  s.lineTo(l, b + r); s.bezierCurveTo(l, b + r - k, l + r - k, b, l + r, b)
  return s
}
function screenUv(geometry) {
  const p = geometry.attributes.position, uv = geometry.attributes.uv
  for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / SW + .5, p.getY(i) / SH + .5)
  return geometry
}

// Repaint the app background over the parts that become solid objects.
function withoutControls(image) {
  const c = document.createElement('canvas')
  c.width = image.width; c.height = image.height
  const g = c.getContext('2d'), k = image.width / 1080
  g.drawImage(image, 0, 0)
  g.drawImage(image, 8 * k, 560 * k, 6 * k, 1766 * k, 0, 560 * k, c.width, 1766 * k)
  return c
}

export function createPhone(images, anisotropy = 8) {
  const phone = new THREE.Group()
  const texture = source => {
    const t = new THREE.Texture(source)
    t.colorSpace = THREE.SRGBColorSpace
    t.anisotropy = anisotropy
    t.needsUpdate = true
    return t
  }
  const full = texture(images.remote)
  const screens = { remote: texture(withoutControls(images.remote)), type: texture(images.type), cast: texture(images.cast), switch: texture(images.switch) }

  const W = SW + .075, H = SH + .075, D = .13
  const titanium = new THREE.MeshPhysicalMaterial({ color: '#7d8b86', metalness: 1, roughness: .26, clearcoat: .4, clearcoatRoughness: .2, envMapIntensity: 1.25 })
  const frame = new THREE.Mesh(new THREE.ExtrudeGeometry(rounded(W - .03, H - .03, .19), {
    depth: D - .05, bevelEnabled: true, bevelSize: .027, bevelThickness: .025, bevelSegments: 8, curveSegments: 28,
  }), titanium)
  frame.position.z = -D + .025
  phone.add(frame)
  const front = new THREE.Mesh(new THREE.ShapeGeometry(rounded(W - .028, H - .028, .19), 28),
    new THREE.MeshPhysicalMaterial({ color: '#010202', roughness: .12, clearcoat: 1 }))
  front.position.z = .0015
  phone.add(front)

  const screenMaterial = crisp(new THREE.MeshPhysicalMaterial({
    color: '#000000', roughness: .5, specularIntensity: .22, clearcoat: .22, clearcoatRoughness: .05, envMapIntensity: .3,
    emissive: '#ffffff', emissiveMap: screens.remote, emissiveIntensity: 1,
  }))
  const screen = new THREE.Mesh(screenUv(new THREE.ShapeGeometry(rounded(SW, SH, .162), 28)), screenMaterial)
  screen.position.z = .003
  phone.add(screen)
  const lens = new THREE.Mesh(new THREE.CircleGeometry(.022, 32), new THREE.MeshPhysicalMaterial({ color: '#020407', roughness: .05, clearcoat: 1 }))
  lens.position.set(0, sy(66), .005)
  phone.add(lens)

  // Back: satin glass, camera bar and side hardware
  const back = new THREE.Mesh(new THREE.ShapeGeometry(rounded(W - .03, H - .03, .19), 28),
    new THREE.MeshPhysicalMaterial({ color: '#06281c', metalness: .35, roughness: .34, clearcoat: 1, clearcoatRoughness: .12, envMapIntensity: 1.2 }))
  back.rotation.y = Math.PI
  back.position.z = -D - .001
  phone.add(back)
  const island = new THREE.Mesh(new THREE.ExtrudeGeometry(rounded(1.14, .36, .18), { depth: .035, bevelEnabled: true, bevelSize: .014, bevelThickness: .014, bevelSegments: 5, curveSegments: 22 }), titanium)
  island.rotation.y = Math.PI
  island.position.set(0, 1.16, -D - .001)
  phone.add(island)
  const black = new THREE.MeshPhysicalMaterial({ color: '#010303', roughness: .08, clearcoat: 1 })
  for (const x of [-.36, 0, .36]) {
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(.125, .13, .03, 48), titanium)
    barrel.rotation.x = Math.PI / 2
    barrel.position.set(x, 1.16, -D - .06)
    const glassy = new THREE.Mesh(new THREE.SphereGeometry(.108, 36, 12, 0, Math.PI * 2, 0, Math.PI / 2), black)
    glassy.scale.y = .16
    glassy.rotation.x = -Math.PI / 2
    glassy.position.set(x, 1.16, -D - .076)
    phone.add(barrel, glassy)
  }
  const side = (y, h) => {
    const m = new THREE.Mesh(new THREE.CapsuleGeometry(.018, h, 6, 14), titanium)
    m.position.set(W / 2 + .006, y, -D / 2)
    phone.add(m)
  }
  side(.62, .52); side(.1, .24)
  const port = new THREE.Mesh(new THREE.CapsuleGeometry(.022, .12, 6, 12), black)
  port.rotation.z = Math.PI / 2
  port.position.set(0, -H / 2 + .008, -D / 2)
  phone.add(port)
  for (let i = 0; i < 6; i++) for (const s of [-1, 1]) {
    const hole = new THREE.Mesh(new THREE.SphereGeometry(.012, 10, 8), black)
    hole.position.set(s * (.2 + i * .045), -H / 2 + .004, -D / 2)
    phone.add(hole)
  }

  // Every control is a solid piece that can leave the glass.
  const controls = new THREE.Group()
  phone.add(controls)
  const rimMaterial = new THREE.MeshPhysicalMaterial({ color: '#1a5a43', metalness: .55, roughness: .2, clearcoat: 1, emissive: '#04402a', emissiveIntensity: .8, envMapIntensity: 1.6 })
  const pieces = []
  function piece(shape, depth, lift, delay, tilt = 0) {
    const g = screenUv(new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: true, bevelSize: .004, bevelThickness: .004, bevelSegments: 3, curveSegments: 40 }))
    const face = crisp(new THREE.MeshPhysicalMaterial({
      color: '#000000', roughness: .5, specularIntensity: .22, clearcoat: .25, clearcoatRoughness: .06, envMapIntensity: .3,
      emissive: '#ffffff', emissiveMap: full, emissiveIntensity: 1,
    }))
    const mesh = new THREE.Mesh(g, [face, rimMaterial])
    mesh.position.z = .006 - depth - .004
    const holder = new THREE.Group()
    holder.add(mesh)
    controls.add(holder)
    const entry = { holder, mesh, face, lift, delay, tilt, depth, press: 0 }
    pieces.push(entry)
    return entry
  }
  const panel = (x, y, w, h, lift, delay) => piece(rounded(w * K, h * K, 42 * K, sx(x + w / 2), sy(y + h / 2)), .035, lift, delay)
  const keys = {
    back: panel(53, 1840, 175, 220, .3, .16), home: panel(252, 1840, 176, 220, .36, .22),
    input: panel(452, 1840, 176, 220, .3, .28), mute: panel(652, 1840, 176, 220, .36, .34),
    volume: panel(854, 1840, 173, 465, .5, .4), media: panel(53, 2084, 775, 221, .2, .3),
  }
  const cx = sx(DIAL.x), cy = sy(DIAL.y), R = DIAL.r * K
  const disc = new THREE.Shape().absarc(cx, cy, R * .915, 0, Math.PI * 2)
  const pad = piece(disc, .04, .5, .05)
  const button = piece(new THREE.Shape().absarc(cx, cy, DIAL.ok * K, 0, Math.PI * 2), .07, .82, 0)

  // Cut jade ring: chamfered profile with real facets
  const profile = [[.918, -.02], [.905, 0], [.918, .024], [.945, .036], [.978, .03], [1, .008], [1, -.014], [.985, -.03]].map(([r, z]) => new THREE.Vector2(R * r, z * 1.25))
  profile.push(profile[0].clone())
  const ringGeometry = new THREE.LatheGeometry(profile, 180)
  ringGeometry.rotateX(Math.PI / 2)
  const ring = new THREE.Group()
  const ringBack = new THREE.Mesh(ringGeometry, jade({ back: true, glow: .5 }))
  const ringFront = new THREE.Mesh(ringGeometry, jade({ glow: .45, mid: '#06a366', alpha: 1.5 }))
  ringFront.material.side = THREE.DoubleSide
  ringBack.visible = false
  ringFront.renderOrder = 5
  ring.add(ringBack, ringFront)
  ring.position.set(cx, cy, .006)
  controls.add(ring)

  const state = { explode: 0, screen: 'remote', light: 1 }
  const ease = t => { t = Math.min(1, Math.max(0, t)); return t * t * t * (t * (6 * t - 15) + 10) }
  function update(dt) {
    const spread = d => ease(state.explode * 1.45 - d)
    for (const p of pieces) {
      p.press *= Math.exp(-dt * 7)
      const e = spread(p.delay)
      p.holder.position.z = p.lift * e - p.press * .07 * Math.max(.15, e)
      p.face.emissiveIntensity = (1 + p.press * 1.5) * state.light
      p.face.envMapIntensity = .2 + e * .3
    }
    screenMaterial.emissiveIntensity = state.light
    ringFront.material.uniforms.uAlpha.value = 1.5 * state.light
    ringFront.visible = state.light > .02
    const e = spread(.08)
    ring.position.z = .006 + .68 * e
    ring.scale.setScalar(1 + .07 * e)
    ring.rotation.z = e * 1.1
    ringFront.material.uniforms.uGlow.value = .4 + e * .25 + button.press * 1.8
  }
  function show(name) {
    if (state.screen === name) return
    state.screen = name
    screenMaterial.emissiveMap = screens[name]
    controls.visible = name === 'remote'
  }
  // Key centres in phone space, used to line the accessible buttons up with the model.
  const anchors = {
    OK: () => [cx, cy, button.holder.position.z], Up: () => [cx, cy + R * .65, pad.holder.position.z], Down: () => [cx, cy - R * .65, pad.holder.position.z],
    Left: () => [cx - R * .65, cy, pad.holder.position.z], Right: () => [cx + R * .65, cy, pad.holder.position.z],
  }
  function press(name) {
    if (name === 'OK') button.press = 1
    else { pad.press = 1; button.press = .35 }
  }
  return { group: phone, state, update, show, press, anchors, pad, keys, radius: R, screenMaterial, ringFront, textures: [full, ...Object.values(screens)] }
}
