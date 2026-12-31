import { createStage, routes } from './stage.js'

const get = s => document.querySelector(s)
const all = s => [...document.querySelectorAll(s)]
const root = document.documentElement
const reduce = matchMedia('(prefers-reduced-motion: reduce)')
const page = document.body.dataset.page || 'home', AT = routes[page].at
const canvas = get('#stage')
const chapters = all('[data-chapter]')
const clamp = t => Math.min(1, Math.max(0, t))

// --- Page furniture: works with or without the 3D stage ---------------------
const menu = get('.menu'), nav = get('nav')
function showMenu(open) {
  menu.setAttribute('aria-expanded', String(open))
  menu.setAttribute('aria-label', open ? 'Close menu' : 'Open menu')
  nav.classList.toggle('open', open)
}
menu.addEventListener('click', () => showMenu(!nav.classList.contains('open')))
nav.addEventListener('click', () => showMenu(false))
addEventListener('keydown', e => {
  if (e.key === 'Escape' && nav.classList.contains('open')) { showMenu(false); menu.focus() }
})

let toast
for (const link of all('a[download]')) link.addEventListener('click', () => {
  const note = get('.toast')
  clearTimeout(toast)
  note.textContent = 'Download started. Open the APK on your Android phone to install.'
  note.classList.add('show')
  toast = setTimeout(() => { note.classList.remove('show') }, 6500)
})

const watch = new IntersectionObserver(entries => {
  for (const e of entries) if (e.isIntersecting) { e.target.classList.add('in'); watch.unobserve(e.target) }
}, { threshold: .2, rootMargin: '0px 0px -8% 0px' })
all('.reveal').forEach(el => watch.observe(el))
root.classList.add('js')

// --- Scroll story ------------------------------------------------------------
let stage = null, still = reduce.matches, spots = [], running = 0, last = 0
const pads = chapters.map(c => c.querySelector('.pane'))
const steps = all('main ol li'), rooms = all('.rooms li')

function measure() {
  const y = scrollY, h = innerHeight
  spots = chapters.map((el, i) => {
    const box = el.getBoundingClientRect(), from = i ? box.top + y - (el.id === 'why' ? h * .12 : 0) : 0
    return { from, to: Math.max(from, box.bottom + y - h * (i ? 1 : .97)) }
  })
}
function story() {
  const y = scrollY, h = innerHeight
  let at = spots.length - 1
  for (let i = 0; i < spots.length; i++) {
    if (y <= spots[i].to) {
      at = i === 0 || y >= spots[i].from ? i : i - 1 + clamp((y - spots[i - 1].to) / Math.max(1, spots[i].from - spots[i - 1].to))
      break
    }
  }
  const locals = spots.map(s => clamp((y - s.from) / Math.max(1, s.to - s.from)))
  // Pinned words arrive and leave with the camera move, one line after the other.
  if (stage) pads.forEach((pane, i) => {
    if (!pane) return
    const s = spots[i], shown = still ? 1 : clamp(1 - Math.max(s.from - y, (y - s.to) * 1.5) / (h * .42))
    pane.style.setProperty('--show', shown.toFixed(3))
    pane.style.setProperty('--way', y > s.to ? -1 : 1)
  })
  if (stage) get('.hero .bar').style.opacity = still ? 1 : clamp(1 - y / (h * .3)).toFixed(3)
  const near = Math.round(at)
  const third = v => still ? 2 : Math.min(2, Math.floor(v * 3))
  steps.forEach((li, i) => { li.classList.toggle('on', i <= third(locals[AT.steps])); li.classList.toggle('now', i === third(locals[AT.steps])); li.style.setProperty('--fill', still ? 1 : clamp(locals[AT.steps] * 3 - i).toFixed(3)) })
  rooms.forEach((li, i) => li.classList.toggle('on', i === (still ? 0 : Math.min(2, Math.floor(locals[AT.swap] * 3 + .22)))))
  header.classList.toggle('stuck', y > 40)
  root.dataset.scene = chapters[near].id
  const id = chapters[near].id, section = ['cast', 'switch', 'try'].includes(id) ? 'tools' : id
  for (const a of nav.querySelectorAll('a')) {
    if (!a.hash || a.pathname !== location.pathname) continue // links to the other page
    if (a.hash === '#' + section) a.setAttribute('aria-current', 'true')
    else a.removeAttribute('aria-current')
  }
  return { at, near, locals }
}
const header = get('header')

function sync() {
  if (!spots.length) return
  const s = story()
  if (!stage) return
  stage.view.want = s.at
  stage.view.wantLocals = s.locals
  if (still) calmFrame()
}

// Reduced or paused motion: cut between finished compositions.
let stillKey = '', fade
function calmFrame(force) {
  const key = String(Math.round(stage.view.want))
  if (key === stillKey && !force) return
  const cut = stillKey && key !== stillKey
  stillKey = key
  clearTimeout(fade)
  if (!cut) return stage.frame(0)
  canvas.classList.add('cut')
  fade = setTimeout(() => { stage.frame(0); canvas.classList.remove('cut') }, 180)
}
function loop(now) {
  running = requestAnimationFrame(loop)
  const dt = Math.min(.25, (now - last) / 1000)
  last = now
  stage.frame(dt)
}
function play() {
  cancelAnimationFrame(running)
  running = 0
  if (!stage) return
  stage.view.calm = still
  if (still) { stillKey = ''; calmFrame() }
  else if (!document.hidden) { last = performance.now(); running = requestAnimationFrame(loop) }
}
document.addEventListener('visibilitychange', play)
addEventListener('scroll', sync, { passive: true })
let queued
function relayout() {
  cancelAnimationFrame(queued)
  queued = requestAnimationFrame(() => {
    // Mobile browser bars change the height constantly. Only resize for real changes.
    if (stage) stage.resize()
    measure(); sync()
    if (stage && still) calmFrame(true)
  })
}
addEventListener('resize', relayout)
new ResizeObserver(relayout).observe(get('main'))
addEventListener('pointermove', e => {
  if (!stage || e.pointerType !== 'mouse') return
  stage.view.x = 2 * e.clientX / innerWidth - 1
  stage.view.y = 2 * e.clientY / innerHeight - 1
}, { passive: true })
root.addEventListener('pointerleave', () => { if (stage) stage.view.x = stage.view.y = 0 })
for (const type of ['pointerdown', 'keydown', 'wheel', 'touchmove']) addEventListener(type, () => { if (stage) stage.view.skip = true }, { passive: true })

const pause = get('#motion')
function setStill(value) {
  still = value
  root.classList.toggle('still', still)
  pause.setAttribute('aria-pressed', String(still))
  pause.textContent = still ? 'Play motion' : 'Pause motion'
  play()
}
pause.addEventListener('click', () => setStill(!still))
reduce.addEventListener('change', () => setStill(reduce.matches))

// --- Interactive pad ----------------------------------------------------------
const dial = get('.dial'), pane = get('#try .pane'), output = get('#try output')
let calm
function press(name, button) {
  button.classList.add('hit')
  setTimeout(() => button.classList.remove('hit'), 260)
  const label = button.getAttribute('aria-label') || button.textContent.trim()
  output.textContent = stage ? `${label} sent to the preview TV` : `${label} pressed`
  clearTimeout(calm)
  calm = setTimeout(() => { output.textContent = 'Preview only. It does not control a real TV.' }, 2600)
  if (stage) { stage.press(name); if (still) { calmFrame(true); if (AT.keypad > 0) setTimeout(() => { if (stage && still) calmFrame(true) }, 1400) } }
  navigator.vibrate?.(12)
}
let repeat
for (const b of dial.querySelectorAll('button')) {
  const name = b.dataset.key
  const stop = () => { clearTimeout(repeat); clearInterval(repeat) }
  let held = false
  b.addEventListener('pointerdown', () => {
    held = false; stop()
    if (/^(Up|Down|Left|Right)$/.test(name)) repeat = setTimeout(() => { held = true; press(name, b); repeat = setInterval(() => press(name, b), 330) }, 480)
  })
  for (const type of ['pointerup', 'pointerleave', 'pointercancel']) b.addEventListener(type, stop)
  b.addEventListener('contextmenu', e => e.preventDefault())
  b.addEventListener('click', () => { if (!held) press(name, b); held = false })
}
dial.addEventListener('keydown', e => {
  const name = e.key.startsWith('Arrow') ? e.key.slice(5) : /^\d$/.test(e.key) && e.key
  const b = name && dial.querySelector(`[data-key="${name}"]`)
  if (!b) return
  e.preventDefault()
  b.focus({ preventScroll: true })
  press(name, b)
})
function onDial(list) {
  const { top, left } = pane.getBoundingClientRect()
  for (const b of dial.children) {
    const [x, y, size, tall, angle] = list[b.dataset.key]
    if (tall) { // a key on the Channels sheet, turned with the phone
      b.style.cssText = `width:${size.toFixed(1)}px;height:${tall.toFixed(1)}px;transform:translate(${(x - size / 2 - left).toFixed(1)}px,${(y - tall / 2 - top).toFixed(1)}px) rotate(${angle.toFixed(3)}rad)`
      continue
    }
    const s = Math.max(44, size * (b.dataset.key === 'OK' ? 1.35 : 1))
    b.style.cssText = `width:${s.toFixed(1)}px;height:${s.toFixed(1)}px;transform:translate(${(x - s / 2 - left).toFixed(1)}px,${(y - s / 2 - top).toFixed(1)}px)`
  }
}

for (const d of all('.brands details')) d.addEventListener('toggle', () => {
  if (!d.open || !stage) return
  stage.view.brand = d.dataset.tv
  if (Math.round(stage.view.want) !== AT.picker) return
  stage.tv.show(d.dataset.tv); stage.tv.flash()
  if (still) calmFrame(true)
})

// --- Boot ---------------------------------------------------------------------
const load = src => new Promise((done, fail) => {
  const image = new Image()
  image.onload = () => image.decode().then(() => done(image), () => done(image))
  image.onerror = () => fail(new Error('Could not load ' + src))
  image.src = src
})
function flat(reason) {
  console.info('Showing the still version:', reason?.message || reason)
  cancelAnimationFrame(running)
  stage = null
  root.classList.remove('live', 'ready')
  root.classList.add('flat')
  for (const el of [...dial.children, ...pads.filter(Boolean), get('.hero .bar')]) el.removeAttribute('style')
  pause.hidden = true
  get('#try strong').textContent = AT.keypad > 0 ? 'Tap a key.' : 'Tap the pad.' // there is no preview TV without 3D
  measure(); sync()
}
async function boot() {
  root.classList.toggle('still', still)
  measure(); story()
  if (location.protocol === 'file:') return flat('open the site from a web server for 3D')
  const probe = document.createElement('canvas').getContext('webgl2', { failIfMajorPerformanceCaveat: true })
  if (!probe) return flat('no hardware WebGL 2')
  probe.getExtension('WEBGL_lose_context')?.loseContext()
  const names = ['remote', ...(page === 'channels' ? ['channels'] : ['keyboard', 'cast', 'saved', 'channels'])]
  const [dragon, map, ...shots] = await Promise.all(['dragon', 'dragon-map', ...names.map(n => 'screens/' + n)].map(n => load(`assets/${n}.webp`)))
  const made = createStage(canvas, { dragon, map, ...Object.fromEntries(names.map((n, i) => [n, shots[i]])) }, { onDial, page })
  await made.ready
  // The pictures are already up on a very slow connection: no second entrance, and no layout change under a reader.
  const late = !root.classList.contains('live')
  if (late && scrollY > 40) return flat('3D arrived late')
  stage = made
  if (location.hash === '#debug') window.__q = () => stage.quality()
  canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); flat('graphics context lost') })
  root.classList.add('live')
  measure(); sync()
  if (late || scrollY > innerHeight * .3) { stage.view.intro = 1; stage.view.at = stage.view.want; stage.view.locals = [...stage.view.wantLocals] }
  setStill(still)
  root.classList.add('ready')
}
boot().catch(flat)
