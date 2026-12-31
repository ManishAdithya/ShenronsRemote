import { createStage } from './stage.js'

const get = s => document.querySelector(s)
const all = s => [...document.querySelectorAll(s)]
const root = document.documentElement
const reduce = matchMedia('(prefers-reduced-motion: reduce)')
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
const steps = all('.tools li')
const why = get('#why')
const texts = chapters.map(c => c.querySelector('.text'))

function measure() {
  const y = scrollY, h = innerHeight
  spots = chapters.map((el, i) => {
    const box = el.getBoundingClientRect()
    return { from: i ? box.top + y - h * .12 : 0, to: Math.max(i ? box.top + y - h * .12 : 0, box.bottom + y - h * (i ? 1 : .93)) }
  })
}
function story() {
  const y = scrollY
  let at = spots.length - 1
  for (let i = 0; i < spots.length; i++) {
    if (y <= spots[i].to) {
      at = i === 0 || y >= spots[i].from ? i : i - 1 + clamp((y - spots[i - 1].to) / Math.max(1, spots[i].from - spots[i - 1].to))
      break
    }
  }
  // Pinned text bows out before it can slide over the scene.
  if (stage) for (const i of [1, 2]) texts[i].style.opacity = clamp(1 - (y - spots[i].to) / (innerHeight * .3)).toFixed(3)
  const s = spots[1], q = clamp((y - s.from) / Math.max(1, s.to - s.from)) * 3
  const step = Math.min(2, Math.floor(q))
  steps.forEach((li, i) => { li.classList.toggle('on', i === step); li.style.setProperty('--fill', clamp(q - i)) })
  header.classList.toggle('stuck', y > 40)
  const near = Math.round(at)
  const box = why.getBoundingClientRect(), half = innerHeight / 2
  const section = box.top < half && box.bottom > half ? 'why' : near === 2 ? 'tools' : chapters[near].id
  for (const a of nav.querySelectorAll('a')) {
    if (a.hash === '#' + section) a.setAttribute('aria-current', 'true')
    else a.removeAttribute('aria-current')
  }
  root.style.setProperty('--veil', clamp(1 - 2 * Math.min(at, Math.abs(at - 2))))
  // Hold each screen, then turn to the next.
  return { at, near, step: Math.min(2, step + clamp((q - step - .78) / .22) * (step < 2 ? 1 : 0)) }
}
const header = get('header')

let shown = -1
function sync() {
  if (!spots.length) return
  const s = story()
  if (!stage) return
  stage.view.want = s.at
  stage.view.wantStep = s.step
  if (s.near !== shown) { shown = s.near; tvMode() }
  if (still) calmFrame()
}
function tvMode() {
  if (!stage) return
  if (shown === 3) stage.tv.show(get('#compatibility details[open]')?.dataset.tv || 'sony')
  else stage.tv.show(shown === 4 ? 'ready' : 'home')
}

// Reduced or paused motion: cut between finished compositions.
let stillKey = '', fade
function calmFrame(force) {
  const key = Math.round(stage.view.want) + ':' + Math.round(stage.view.wantStep)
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
const dial = get('.dial'), pane = get('#features .pane'), output = get('.pad output')
const labels = { Up: 'Up', Down: 'Down', Left: 'Left', Right: 'Right', OK: 'OK' }
let calm
function press(name, button) {
  button.classList.add('hit')
  setTimeout(() => button.classList.remove('hit'), 260)
  output.textContent = `${labels[name]} sent to the preview TV`
  clearTimeout(calm)
  calm = setTimeout(() => { output.textContent = 'Preview only. It does not control a real TV.' }, 2600)
  if (stage) { stage.press(name); if (still) calmFrame(true) }
  navigator.vibrate?.(12)
}
let repeat
for (const b of dial.querySelectorAll('button')) {
  const name = b.dataset.key
  const stop = () => { clearTimeout(repeat); clearInterval(repeat) }
  let held = false
  b.addEventListener('pointerdown', () => {
    held = false; stop()
    if (name !== 'OK') repeat = setTimeout(() => { held = true; press(name, b); repeat = setInterval(() => press(name, b), 330) }, 480)
  })
  for (const type of ['pointerup', 'pointerleave', 'pointercancel']) b.addEventListener(type, stop)
  b.addEventListener('contextmenu', e => e.preventDefault())
  b.addEventListener('click', () => { if (!held) press(name, b); held = false })
}
dial.addEventListener('keydown', e => {
  const name = e.key.startsWith('Arrow') && e.key.slice(5)
  const b = name && dial.querySelector(`[data-key="${name}"]`)
  if (!b) return
  e.preventDefault()
  b.focus({ preventScroll: true })
  press(name, b)
})
function onDial(list) {
  const { top, left } = pane.getBoundingClientRect()
  for (const b of dial.children) {
    const [x, y, size] = list[b.dataset.key]
    const s = Math.max(44, size * (b.dataset.key === 'OK' ? 1.35 : 1))
    b.style.cssText = `width:${s.toFixed(1)}px;height:${s.toFixed(1)}px;transform:translate(${(x - s / 2 - left).toFixed(1)}px,${(y - s / 2 - top).toFixed(1)}px)`
  }
}

for (const d of all('#compatibility details')) d.addEventListener('toggle', () => {
  if (d.open && stage && shown === 3) { stage.tv.show(d.dataset.tv); stage.tv.flash(); if (still) calmFrame(true) }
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
  root.classList.remove('live')
  root.classList.add('flat')
  for (const el of [...dial.children, ...texts]) el.removeAttribute('style')
  pause.hidden = true
  measure(); sync()
}
async function boot() {
  root.classList.toggle('still', still)
  measure(); story()
  if (location.protocol === 'file:') return flat('open the site from a web server for 3D')
  const probe = document.createElement('canvas').getContext('webgl2', { failIfMajorPerformanceCaveat: true })
  if (!probe) return flat('no hardware WebGL 2')
  probe.getExtension('WEBGL_lose_context')?.loseContext()
  const [remote, type, cast, change, dragon, map] = await Promise.all(['screens/remote', 'screens/keyboard', 'screens/cast', 'screens/setup', 'dragon', 'dragon-map'].map(n => load(`assets/${n}.webp`)))
  const made = createStage(canvas, { remote, type, cast, switch: change, dragon, map }, { onDial })
  await made.ready
  stage = made
  if (location.hash === '#debug') window.__q = () => stage.quality()
  canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); flat('graphics context lost') })
  measure(); sync()
  if (scrollY > innerHeight * .3) { stage.view.intro = 1; stage.view.at = stage.view.want; stage.view.step = stage.view.wantStep }
  setStill(still)
  root.classList.add('live')
}
boot().catch(flat)
