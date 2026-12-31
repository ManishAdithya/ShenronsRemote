import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { jade, charge } from './glass.js'

const V = (x, y, z) => new THREE.Vector3(x, y, z)
const LENGTH = 13.4
const COUNT = 200

// One continuous flight through the whole page. The head sits `distance` along
// it and every vertebra follows the exact same line.
const flight = [
  [-20, 6, -26], [-13, 3.4, -17], [-5, .6, -10], [2.4, -1, -5.4], [3.5, -1.25, -2.4],
  // around the phone
  [1.7, -1.25, -1.5], [-.2, -1, -1.45], [-1.85, -.95, -.35], [-1.35, -1.32, 1], [.25, -1.22, 1.45],
  [1.85, -.55, .62], [1.95, .3, -.65], [.4, .62, -1.35], [-1.3, .55, -.85], [-2.02, 1.02, .05], [-1.66, 1.5, .62],
  { at: 'coil', p: [-.82, 1.6, .9] },
  // leap to the television
  [.5, 2.3, .4], [2, 2.75, -1.6], [2.9, 2.9, -4], [3.9, 3.3, -6.4], [3, 3.9, -8.6], [.2, 3.7, -9.4],
  [-3, 3.4, -8.8], [-3.9, 3.1, -7], { at: 'signal', p: [-2.7, 3.35, -5.7] },
  // back, wide around the phone
  [-4.3, 2.4, -4.7], [-4.7, .4, -3], [-3, -.95, -.9], [-1, -1.42, .95], [.9, -1.3, 1.05], [1.6, -.45, 0], [1.4, .6, -1.2],
  [.2, 1.3, -1.7], [-1.4, 1.5, -1.15], [-2.1, 1.15, -.1], { at: 'orbit', p: [-1.62, 1.05, .8] }, [-.7, 1.5, 1.6], [1, 1.9, 1.3], [3, 1.9, -.8],
  // drape over the television
  [4.4, 1.3, -3.4], [5.3, .3, -6], [4.3, -.4, -8.9], [1, .5, -9.8], [-2.8, 1.8, -9.6], [-4.7, 2.5, -8], [-3.9, 3, -6.6], [-1.6, 3.25, -6.7],
  [.3, 3.4, -8.2], [2.2, 3.45, -9], [3.2, 3.4, -8.2], [3.25, 3.15, -6.8], { at: 'drape', p: [1.9, 2.95, -5.9] },
  // come home for the close-up
  [.8, 3.1, -4], [-1.6, 2.2, -2.8], [-2.9, 1, -1], [-2.2, .1, 1.1], [0, -.55, 1.9], [1.55, -.75, 1.1], [1.95, .1, -.4], [.95, .95, -1.5],
  [-.7, 1.3, -1.35], [-1.9, 1.5, -.1], { at: 'home', p: [-1.35, 1.5, 1.25] }, [0, 1.5, 2.2], [3, 1.4, 3], [8, 1, 3],
]

class Flight {
  constructor() {
    const points = flight.map(w => V(...(w.p || w)))
    const curve = new THREE.CatmullRomCurve3(points, false, 'centripetal')
    this.n = 5000
    this.table = []
    this.lengths = [0]
    let previous
    for (let i = 0; i <= this.n; i++) {
      const p = curve.getPoint(i / this.n)
      if (previous) this.lengths.push(this.lengths[i - 1] + p.distanceTo(previous))
      this.table.push(p)
      previous = p
    }
    this.total = this.lengths[this.n]
    this.marks = { start: 5 }
    flight.forEach((w, i) => { if (w.at) this.marks[w.at] = this.lengths[Math.round(i / (flight.length - 1) * this.n)] })
  }
  // Successive samples walk backwards, so remember the last index.
  at(d, out, hint = { i: this.n >> 1 }) {
    if (d <= 0) {
      const a = this.table[0], b = this.table[20]
      return out.subVectors(a, b).normalize().multiplyScalar(-d).add(a)
    }
    d = Math.min(d, this.total - .001)
    let i = hint.i
    while (i > 0 && this.lengths[i] > d) i--
    while (i < this.n - 1 && this.lengths[i + 1] <= d) i++
    hint.i = i
    const f = (d - this.lengths[i]) / (this.lengths[i + 1] - this.lengths[i])
    return out.lerpVectors(this.table[i], this.table[i + 1], f)
  }
}

const mix = (a, b, t) => a + (b - a) * t
function ramp(stops, x) {
  for (let i = 1; i < stops.length; i++) if (x <= stops[i][0]) {
    const [a, u] = stops[i - 1], [b, v] = stops[i]
    const t = (x - a) / (b - a)
    return mix(u, v, t * t * (3 - 2 * t))
  }
  return stops.at(-1)[1]
}
const girth = s => ramp([[0, .15], [.05, .168], [.22, .235], [.5, .225], [.78, .13], [.94, .05], [1, .006]], s)

function bodyGeometry() {
  const M = 460, K = 32
  const pos = [], lean = [], along = [], uv = [], index = []
  for (let i = 0; i <= M; i++) for (let k = 0; k <= K; k++) {
    const s = i / M, a = k / K * Math.PI * 2, r = girth(s)
    const slim = mix(.9, .62, THREE.MathUtils.smoothstep(s, .02, .16)), tall = mix(1, 1.32, THREE.MathUtils.smoothstep(s, .02, .16))
    // A soft keel along the back catches the light in one unbroken line.
    const keel = 1 + .16 * Math.pow(Math.max(0, Math.sin(a)), 10)
    pos.push(Math.cos(a) * r * slim, Math.sin(a) * r * tall * keel, 0)
    const n = V(Math.cos(a) / slim, Math.sin(a) / tall, 0).normalize()
    lean.push(n.x, n.y, n.z)
    along.push(s)
    uv.push(s * LENGTH / .085, k / K * 16)
    if (i < M && k < K) {
      const p = i * (K + 1) + k
      index.push(p, p + K + 1, p + 1, p + 1, p + K + 1, p + K + 2)
    }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('lean', new THREE.Float32BufferAttribute(lean, 3))
  g.setAttribute('along', new THREE.Float32BufferAttribute(along, 1))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  g.setIndex(index)
  return g
}

// Knife-edged fins, modelled in the straight section space of the body.
function finGeometry() {
  const pos = [], lean = [], along = [], uv = []
  const tri = (a, b, c) => {
    const n = V(0, 0, 0).crossVectors(V(0, 0, 0).subVectors(b, a), V(0, 0, 0).subVectors(c, a)).normalize()
    // Section space is mirrored along the body, so the winding is too.
    for (const p of [a, c, b]) {
      pos.push(p.x, p.y, 0); along.push(p.z / LENGTH); lean.push(n.x, n.y, n.z); uv.push(0, 0)
    }
  }
  function fin(s, angle, height, width, sweep, thick) {
    const steps = 7
    const rows = []
    const base = girth(s) * mix(.62, 1.32, Math.abs(Math.sin(angle))) * .86
    for (let j = 0; j <= steps; j++) {
      const f = j / steps
      const w = width * Math.pow(1 - f, .8), h = base + height * f, z = s * LENGTH + sweep * f * f
      const t = thick * (1 - f)
      const put = (along2, x) => V(Math.cos(angle) * h - Math.sin(angle) * x, Math.sin(angle) * h + Math.cos(angle) * x, z + along2)
      rows.push([put(-w * .4, 0), put(w * .1, t), put(w * .6, 0), put(w * .1, -t)])
    }
    for (let j = 0; j < steps; j++) for (let k = 0; k < 4; k++) {
      const [a, b, c, d] = [rows[j][k], rows[j][(k + 1) % 4], rows[j + 1][(k + 1) % 4], rows[j + 1][k]]
      tri(a, b, c); if (j < steps - 1) tri(a, c, d)
    }
  }
  const up = Math.PI / 2
  for (let i = 0; i < 46; i++) {
    const s = .012 + i / 46 * .9
    const h = ramp([[0, .34], [.12, .26], [.4, .2], [.8, .13], [1, .1]], s)
    fin(s, up, h, h * 1.05, h * 1.15, .024)
  }
  // Mane sweeping off the neck.
  for (let i = 0; i < 9; i++) for (const side of [-1, 1]) {
    const s = .004 + i * .0095
    fin(s, up + side * (.45 + (i % 3) * .28), .3 - i * .018, .14, .44, .016)
  }
  // Tail plume.
  for (let i = 0; i < 7; i++) for (const side of [-1, 1]) {
    fin(.905 + i * .012, up + side * (.1 + (i % 3) * .5), .34 - i * .02, .12, .62, .012)
    if (i % 2) fin(.91 + i * .012, -up + side * .3, .24, .1, .5, .012)
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('lean', new THREE.Float32BufferAttribute(lean, 3))
  g.setAttribute('along', new THREE.Float32BufferAttribute(along, 1))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  return g
}

// --- Head -----------------------------------------------------------------

function loft(sections, detail = 40, round = 36) {
  const curves = [1, 2, 3].map(k => new THREE.CatmullRomCurve3(sections.map(s => V(s[0], s[k], 0)), false, 'centripetal'))
  const pos = [], index = []
  for (let i = 0; i <= detail; i++) {
    const t = i / detail
    const a = curves[0].getPoint(t), b = curves[1].getPoint(t), c = curves[2].getPoint(t)
    for (let k = 0; k < round; k++) {
      const q = k / round * Math.PI * 2
      const cs = Math.cos(q), sn = Math.sin(q)
      const x = Math.sign(cs) * Math.pow(Math.abs(cs), .82) * c.y
      // Peaked above, flatter below.
      const y = sn > 0 ? Math.pow(sn, 1.12) * a.y : -Math.pow(-sn, .7) * -b.y
      pos.push(x * (sn > 0 ? 1 - sn * sn * .12 : 1), y, a.x)
      const p = i * round + k, n = i * round + (k + 1) % round
      if (i < detail) index.push(p, n, p + round, n, n + round, p + round)
    }
  }
  for (const [ring, flip] of [[0, true], [detail, false]]) {
    const c = pos.length / 3
    const t = ring / detail
    pos.push(0, (curves[0].getPoint(t).y + curves[1].getPoint(t).y) / 2, curves[0].getPoint(t).x)
    for (let k = 0; k < round; k++) {
      const p = ring * round + k, n = ring * round + (k + 1) % round
      index.push(...(flip ? [n, p, c] : [p, n, c]))
    }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setIndex(index)
  const flat = g.toNonIndexed()
  g.computeVertexNormals()
  const smooth = g.toNonIndexed()
  // Halfway between cut crystal and polished stone.
  flat.computeVertexNormals()
  const a = flat.attributes.normal, b = smooth.attributes.normal
  for (let i = 0; i < a.count; i++) {
    const n = V(b.getX(i), b.getY(i), b.getZ(i)).lerp(V(a.getX(i), a.getY(i), a.getZ(i)), .25).normalize()
    b.setXYZ(i, n.x, n.y, n.z)
  }
  return smooth
}

function blade(points, width, thick, { sides = 4, up = V(0, 1, 0), steps = 14, power = .75, bulge = 0 } = {}) {
  const curve = new THREE.CatmullRomCurve3(points.map(p => V(...p)))
  const rows = []
  for (let i = 0; i <= steps; i++) {
    const t = i / steps, c = curve.getPoint(t), dir = curve.getTangent(t)
    const x = V(0, 0, 0).crossVectors(up, dir).normalize(), y = V(0, 0, 0).crossVectors(dir, x)
    const f = Math.pow(1 - t, power) * (1 + bulge * Math.sin(Math.PI * Math.min(1, t * 1.6))) + .004
    rows.push(Array.from({ length: sides }, (_, k) => {
      const a = k / sides * Math.PI * 2
      return c.clone().addScaledVector(x, Math.cos(a) * thick * f).addScaledVector(y, Math.sin(a) * width * f)
    }))
  }
  const pos = []
  for (let i = 0; i < steps; i++) for (let k = 0; k < sides; k++) {
    const a = rows[i][k], b = rows[i][(k + 1) % sides], c = rows[i + 1][(k + 1) % sides], d = rows[i + 1][k]
    for (const p of [a, b, c, a, c, d]) pos.push(p.x, p.y, p.z)
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.computeVertexNormals()
  return g
}
const mirror = points => points.map(([x, y, z]) => [-x, y, z])
const both = (points, ...rest) => [blade(points, ...rest), blade(mirror(points), ...rest)]
function join(list) {
  return mergeGeometries(list.map(g => {
    const c = g.index ? g.toNonIndexed() : g
    for (const name of Object.keys(c.attributes)) if (!['position', 'normal'].includes(name)) c.deleteAttribute(name)
    return c
  }))
}
function glass(group, geometry, options, order = 4) {
  const inside = new THREE.Mesh(geometry, jade({ ...options, back: true }))
  const outside = new THREE.Mesh(geometry, jade(options))
  inside.renderOrder = order
  outside.renderOrder = order + 1
  group.add(inside, outside)
  return [inside, outside]
}

function buildHead() {
  const head = new THREE.Group()
  const skull = loft([
    [-.46, .16, -.15, .135], [-.3, .215, -.17, .19], [-.1, .262, -.15, .238], [.08, .262, -.08, .232], [.2, .232, -.035, .188],
    [.33, .165, -.02, .142], [.5, .13, -.018, .118], [.64, .142, -.02, .13], [.75, .135, -.035, .12], [.83, .085, -.065, .08], [.875, .012, -.075, .028],
  ], 54, 40)
  const jawParts = [
    loft([[-.06, .03, -.13, .17], [.12, .012, -.12, .15], [.32, .008, -.082, .105], [.5, .012, -.07, .09], [.62, .03, -.06, .07], [.69, .05, -.01, .02]], 26, 28),
    // Chin beard
    ...both([[.05, -.09, .5], [.075, -.2, .42], [.07, -.34, .2]], .05, .016),
    ...both([[.1, -.09, .28], [.15, -.21, .14], [.17, -.34, -.12]], .06, .016),
    blade([[0, -.06, .6], [0, -.17, .55], [0, -.36, .36]], .045, .016),
  ]
  const jaw = new THREE.Group()
  jaw.position.set(0, -.115, .02)
  jaw.rotation.x = .36
  glass(jaw, join(jawParts), { glow: .03, mid: '#047a4c', alpha: 1.35 })
  head.add(jaw)

  const parts = [skull,
    // Brow ridges, set low for the scowl
    ...both([[.075, .2, .38], [.19, .235, .2], [.27, .3, -.06], [.33, .42, -.38]], .055, .04, { bulge: .35 }),
    // Muzzle lines
    ...both([[.1, .05, .78], [.15, .055, .5], [.21, .02, .18], [.28, -.03, -.18]], .035, .024),
    // Nose crest
    blade([[0, .13, .46], [0, .235, .24], [0, .33, 0], [0, .52, -.42]], .05, .026, { bulge: .3 }),
    // Cheek frills
    ...both([[.2, .02, .02], [.36, .03, -.22], [.52, .1, -.62]], .1, .018, { bulge: .3 }),
    ...both([[.2, -.07, 0], [.35, -.12, -.2], [.5, -.17, -.56]], .085, .018, { bulge: .3 }),
    ...both([[.17, -.13, -.05], [.26, -.25, -.22], [.33, -.4, -.5]], .07, .016, { bulge: .3 }),
  ]
  // Layered mane behind the skull
  for (let i = 0; i < 5; i++) {
    const a = .22 + i * .4, l = 1 - i * .1
    const x = Math.sin(a), y = Math.cos(a)
    parts.push(...both([[x * .16, y * .19, -.12], [x * .33, y * .36 + .02, -.42], [x * .4, y * .43 + .05, -.72 * l], [x * .5, y * .6 + .08, -1.1 * l]], .085, .02, { bulge: .5 }))
    parts.push(...both([[x * .16, y * .18, -.28], [x * .26, y * .28, -.55], [x * .36, y * .34, -.95 * l]], .08, .018, { bulge: .4 }))
  }
  glass(head, join(parts), { glow: .03, mid: '#047a4c', alpha: 1.35 })

  // Antlers: warm crystal against the jade
  const horns = [
    ...both([[.1, .23, -.04], [.16, .42, -.17], [.2, .55, -.42], [.27, .74, -.74]], .043, .043, { sides: 7, steps: 22 }),
    ...both([[.175, .47, -.25], [.23, .62, -.27], [.27, .74, -.36]], .026, .026, { sides: 6 }),
    ...both([[.2, .55, -.42], [.27, .6, -.55], [.36, .61, -.72]], .022, .022, { sides: 6 }),
  ]
  glass(head, join(horns), { deep: '#2b1600', mid: '#c98a1c', tip: '#ffe9a3', alpha: 1.25 })

  const ivory = new THREE.MeshPhysicalMaterial({ color: '#f3f7e6', roughness: .22, clearcoat: 1, emissive: '#5e8a66', emissiveIntensity: .35 })
  const teeth = [...both([[.07, -.03, .755], [.072, -.095, .765], [.066, -.15, .745]], .02, .017, { sides: 6, steps: 6 })]
  for (let i = 0; i < 6; i++) {
    const z = .66 - i * .075, x = ramp([[.2, .13], [.5, .098], [.7, .1]], z)
    teeth.push(...both([[x, -.02, z], [x, -.055, z + .004], [x * .97, -.082 + i * .004, z - .008]], .016, .012, { sides: 5, steps: 4 }))
  }
  head.add(new THREE.Mesh(join(teeth), ivory))
  const lower = [...both([[.052, .02, .6], [.055, .08, .61], [.05, .125, .595]], .018, .014, { sides: 6, steps: 6 })]
  for (let i = 0; i < 4; i++) {
    const z = .5 - i * .08
    lower.push(...both([[.074 + i * .008, .005, z], [.075 + i * .008, .045, z], [.072 + i * .008, .066, z - .008]], .014, .011, { sides: 5, steps: 4 }))
  }
  jaw.add(new THREE.Mesh(join(lower), ivory))

  const eyes = new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffd65c').multiplyScalar(3.2) })
  const pupils = new THREE.MeshBasicMaterial({ color: '#130b00' })
  for (const side of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 16), eyes)
    eye.scale.set(.022, .031, .066)
    eye.position.set(side * .182, .142, .19)
    eye.rotation.set(-.28, side * -.32, side * -.25, 'YXZ')
    const pupil = new THREE.Mesh(new THREE.SphereGeometry(1, 12, 12), pupils)
    pupil.scale.set(.5, .86, .17)
    pupil.position.set(side * .62, 0, .16)
    eye.add(pupil)
    const nostril = new THREE.Mesh(new THREE.SphereGeometry(1, 12, 10), new THREE.MeshBasicMaterial({ color: '#00120b' }))
    nostril.scale.set(.022, .018, .036)
    nostril.position.set(side * .082, .088, .775)
    head.add(eye, nostril)
  }

  const whiskers = []
  for (const side of [-1, 1]) {
    const curve = new THREE.CatmullRomCurve3([[.1, .02, .74], [.3, .08, .86], [.52, .02, .62], [.66, -.16, .2], [.7, -.12, -.3], [.92, .1, -.78], [1.02, .06, -1.1]].map(([x, y, z]) => V(x * side, y, z)))
    const g = new THREE.TubeGeometry(curve, 60, .014, 7)
    const p = g.attributes.position
    for (let i = 0; i <= 60; i++) for (let k = 0; k <= 7; k++) {
      const c = curve.getPointAt(i / 60), at = i * 8 + k
      const v = V(p.getX(at), p.getY(at), p.getZ(at)).sub(c).multiplyScalar(1.25 - i / 60 * 1.1).add(c)
      p.setXYZ(at, v.x, v.y, v.z)
    }
    const pivot = new THREE.Group()
    glass(pivot, g, { glow: .5, mid: '#0aa368', alpha: 1.3 }, 6)
    head.add(pivot)
    whiskers.push(pivot)
  }
  return { head, jaw, whiskers }
}

export function createDragon() {
  const group = new THREE.Group()
  const route = new Flight()
  const data = new Float32Array(COUNT * 3 * 4)
  const texture = new THREE.DataTexture(data, COUNT, 3, THREE.RGBAFormat, THREE.FloatType)
  const bend = { texture: { value: texture }, count: COUNT }
  const body = glass(group, bodyGeometry(), { bend, scales: .8, mid: '#03754a', alpha: 1.15 }, 2)
  const fins = glass(group, finGeometry(), { bend, mid: '#05915a', glow: .05 }, 2)
  for (const m of [...body, ...fins]) m.frustumCulled = false
  const { head, jaw, whiskers } = buildHead()
  head.scale.setScalar(.92)
  group.add(head)

  const p = Array.from({ length: COUNT }, () => V(0, 0, 0))
  const T = V(0, 0, 0), up = V(0, 0, 0), side = V(0, 0, 0), world = V(0, 1, 0), basis = new THREE.Matrix4()
  let first = null
  function update(distance, time, calm = 0, gaze = null) {
    const hint = { i: route.n >> 1 }
    const sway = 1 - calm
    for (let i = 0; i < COUNT; i++) {
      const s = i / (COUNT - 1)
      route.at(distance - s * LENGTH, p[i], hint)
      const w = Math.sin(s * 17 - time * 1.5) * .05 * sway * Math.min(1, s * 5 + .25)
      p[i].y += w
      p[i].x += Math.cos(s * 11 - time * 1.1) * .03 * sway
    }
    for (let i = 0; i < COUNT; i++) {
      T.subVectors(p[Math.max(0, i - 1)], p[Math.min(COUNT - 1, i + 1)]).normalize()
      up.copy(world).addScaledVector(T, -T.y).normalize()
      side.crossVectors(up, T)
      const s = i / (COUNT - 1)
      const roll = Math.sin(s * 9 + 1.2 + time * .22 * sway) * .5 * Math.min(1, s * 8)
      const c = Math.cos(roll), n = Math.sin(roll)
      const ux = up.x * c + side.x * n, uy = up.y * c + side.y * n, uz = up.z * c + side.z * n
      const sx = side.x * c - up.x * n, sy = side.y * c - up.y * n, sz = side.z * c - up.z * n
      data.set([p[i].x, p[i].y, p[i].z, 1], i * 4)
      data.set([ux, uy, uz, 0], (COUNT + i) * 4)
      data.set([sx, sy, sz, 0], (COUNT * 2 + i) * 4)
      if (i === 0) {
        basis.makeBasis(side, up, T)
        head.quaternion.setFromRotationMatrix(basis)
        head.position.copy(p[0]).addScaledVector(T, .3)
      }
    }
    texture.needsUpdate = true
    head.rotateX(Math.sin(time * .8) * .05 * sway + (gaze ? gaze.y * .16 : 0))
    head.rotateY(Math.sin(time * .53) * .07 * sway + (gaze ? gaze.x * .2 : 0))
    jaw.rotation.x = .3 + (Math.sin(time * .9) * .06 + Math.max(0, Math.sin(time * .37)) * .1) * sway
    whiskers.forEach((w, i) => { w.rotation.set(Math.sin(time * 1.1 + i) * .07 * sway, Math.sin(time * .8 + i * 2) * .06 * sway, 0) })
  }
  return { group, update, head, marks: route.marks, charge, length: LENGTH }
}
