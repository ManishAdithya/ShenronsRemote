// node test.mjs [story|channels|sizes|fallback|load]: drives the built page like a visitor and exits non-zero if anything is broken.
// The four parts are independent, so they can run side by side.
import puppeteer from 'puppeteer-core'
import http from 'node:http'
import { readFile } from 'node:fs/promises'
import path from 'node:path'
const site = path.resolve(import.meta.dirname, '../site')
const types = { html: 'text/html', css: 'text/css', js: 'text/javascript', webp: 'image/webp', woff2: 'font/woff2', apk: 'application/vnd.android.package-archive' }
const server = http.createServer(async (q, r) => {
  try { const u = q.url.split('?')[0].replace(/\/$/, '/index.html'); const b = await readFile(path.join(site, u)); r.writeHead(200, { 'Content-Type': types[u.split('.').pop()] || 'application/octet-stream' }); r.end(b) } catch { r.writeHead(404); r.end() }
}).listen(0, '127.0.0.1')
await new Promise(r => server.once('listening', r))
const base = `http://127.0.0.1:${server.address().port}/`, wait = ms => new Promise(r => setTimeout(r, ms))
const launch = flags => puppeteer.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, args: flags })
const part = process.argv[2], run = name => !part || part === name
let failed = 0
const ok = (name, pass, note = '') => { if (!pass) failed++; console.log(pass ? 'ok  ' : 'FAIL', name, note) }
const open = async (browser, w, h, { reduce, noScript, at = '' } = {}) => {
  const page = await browser.newPage()
  page.errors = []
  page.on('pageerror', e => page.errors.push(e.message)); page.on('response', r => { if (r.status() >= 400) page.errors.push(r.status() + ' ' + r.url()) })
  await page.setViewport({ width: w, height: h, isMobile: w < 700, hasTouch: w < 700 })
  if (reduce) await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }])
  if (noScript) await page.setJavaScriptEnabled(false)
  await page.goto(base + at + '#debug')
  if (!noScript) await page.waitForSelector('html.ready, html.flat', { timeout: 40000 })
  return page
}
const goTo = (page, sel) => page.evaluate(s => scrollTo({ top: document.querySelector(s).getBoundingClientRect().top + scrollY + 2, behavior: 'instant' }), sel)
const tv = page => page.evaluate(() => window.__q().tv)
const hidden = page => page.evaluate(() => [...document.querySelectorAll('main h2,main h3,main p,main summary,main strong,main s')].filter(e => {
  if (e.closest('details:not([open])') && !e.closest('summary') && e.tagName === 'P') return false
  let o = 1; for (let n = e; n; n = n.parentElement) o *= +getComputedStyle(n).opacity
  return o < .55 || !e.getClientRects().length
}).map(e => e.textContent.slice(0, 40)))

const gpu = await launch(['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'])
const plain = await launch(['--disable-gpu', '--disable-3d-apis'])
try {
  if (run('story')) {
  const page = await open(gpu, 1440, 900)
  await wait(1200)
  const links = await page.$$eval('a[download]', a => a.map(x => x.getAttribute('href')))
  ok('three download links, all v2.4', links.length === 3 && links.every(l => l === 'ShenronsRemote-2.4.apk'))
  const apk = await page.evaluate(async () => { const r = await fetch('ShenronsRemote-2.4.apk'); const b = new Uint8Array(await r.arrayBuffer()); return [r.status, b.length, String.fromCharCode(b[0], b[1])] })
  ok('download is a real APK', apk[0] === 200 && apk[1] > 2e6 && apk[2] === 'PK', apk.join(' '))
  for (const id of ['tools', 'channels', 'why', 'compatibility', 'setup']) {
    await page.click(`nav a[href="#${id}"]`)
    await page.waitForFunction(i => Math.abs(document.getElementById(i).getBoundingClientRect().top) < 4, { timeout: 6000 }, id).catch(() => {})
    await wait(250)
    ok('menu link ' + id, await page.evaluate(i => Math.abs(document.getElementById(i).getBoundingClientRect().top) < 4 && document.querySelector('nav [aria-current]')?.hash === '#' + i, id))
  }
  const flow = await page.evaluate(() => [...document.querySelectorAll('nav a')].map(a => document.querySelector(a.hash).getBoundingClientRect().top))
  ok('menu order matches the page', flow.every((t, i) => !i || t > flow[i - 1]))
  await page.evaluate(() => { const e = document.querySelector('#channels'); scrollTo({ top: e.getBoundingClientRect().top + scrollY + (e.offsetHeight - innerHeight) * .65, behavior: 'instant' }) }); await wait(2200)
  ok('Channels scene tunes 104', (await tv(page)).mode === 'live' && (await tv(page)).channel === 104)
  await goTo(page, '#try'); await wait(2200)
  const before = await tv(page)
  const over = await page.evaluate(() => { const b = document.querySelector('[data-key=Right]').getBoundingClientRect(); return document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2)?.closest('button')?.dataset.key })
  ok('pad button sits on top and is reachable', over === 'Right', over)
  await page.click('[data-key=Right]'); await wait(1100)
  const right = await tv(page)
  ok('Right moves the TV selection', right.x === before.x + 1, `${before.x} to ${right.x}`)
  ok('press is announced as a preview', (await page.$eval('output', o => o.textContent)).includes('preview TV'))
  await page.keyboard.press('ArrowDown'); await wait(1000); ok('keyboard arrow works', (await tv(page)).y === 1)
  await page.click('[data-key=OK]'); await wait(1000); ok('OK opens the tile', (await tv(page)).open === 1)
  ok('demo is labelled Simulation', (await page.$eval('.sim b', b => b.textContent)) === 'Simulation')
  await goTo(page, '#compatibility'); await wait(1800)
  for (const [k, badge] of [['samsung', ''], ['android', ''], ['sony', 'Tested']]) {
    await page.click(`[data-tv=${k}] summary`); await wait(900)
    const s = await page.evaluate(k => [document.querySelectorAll('details[open]').length, document.querySelector(`[data-tv=${k}]`).open, document.querySelector(`[data-tv=${k}] em`)?.textContent ?? ''], k)
    ok('brand panel ' + k, s[0] === 1 && s[1] && s[2] === badge && (await tv(page)).mode === k, s.join(' '))
  }
  await page.click('#motion'); ok('Pause motion', await page.evaluate(() => document.documentElement.classList.contains('still')))
  ok('no errors', !page.errors.length, page.errors.join('; ')); await page.close()
  }
  if (run('channels')) {
  const at = 'channels.html', page = await open(gpu, 1440, 900, { at })
  await wait(1200)
  const links = await page.$$eval('a[download]', a => a.map(x => x.getAttribute('href')))
  ok('channels: three download links, all v2.4', links.length === 3 && links.every(l => l === 'ShenronsRemote-2.4.apk'))
  const dead = await page.evaluate(async () => {
    const bad = []
    for (const a of document.querySelectorAll('a[href]:not([download])')) {
      const u = new URL(a.href), doc = new DOMParser().parseFromString(await (await fetch(u.pathname)).text(), 'text/html')
      if (!doc.title || (u.hash && !doc.getElementById(u.hash.slice(1)))) bad.push(a.getAttribute('href'))
    }
    return bad
  })
  ok('channels: every link has a target', !dead.length, dead.join(' '))
  await goTo(page, '#try'); await wait(2200)
  const covered = await page.evaluate(() => [...document.querySelectorAll('.keypad button')].filter(b => {
    const r = b.getBoundingClientRect()
    return document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)?.closest('button') !== b || r.bottom > innerHeight + 1
  }).map(b => b.dataset.key))
  ok('channels: all 15 keys reachable', !covered.length && (await page.$$('.keypad button')).length === 15, covered.join(' '))
  for (const n of ['1', '0', '4']) await page.click(`[data-key="${n}"]`)
  await wait(2400); ok('channels: typing 104 tunes 104', (await tv(page)).channel === 104)
  await page.click('[data-key=Up]'); await wait(900); ok('channels: Ch + goes to 105', (await tv(page)).channel === 105)
  await page.keyboard.press('7'); await page.click('[data-key=OK]'); await wait(900); ok('channels: keyboard digit and OK', (await tv(page)).channel === 7)
  await page.click('[data-key=Guide]'); await wait(900); ok('channels: Guide opens', (await tv(page)).guide)
  await page.click('[data-key=Back]'); await wait(900); ok('channels: Back closes the guide', !(await tv(page)).guide)
  await goTo(page, '#box'); await wait(1800)
  for (const k of ['android', 'cec', 'ignored', 'live']) {
    await page.click(`[data-tv=${k}] summary`); await wait(700)
    ok('channels: panel ' + k, (await tv(page)).mode === k && await page.$$eval('details[open]', d => d.length) === 1)
  }
  ok('channels: no errors', !page.errors.length, page.errors.join('; ')); await page.close()
  for (const [w, h] of [[360, 740], [390, 844], [768, 1024], [1024, 768], [1280, 640], [1920, 1080]]) {
    const p = await open(gpu, w, h, { at })
    let wide = 0, least = 0
    for (const s of ['#top', '#try', '#box', '#cec', '#download-app']) {
      await goTo(p, s); await wait(s === '#try' ? 1600 : 160)
      wide = Math.max(wide, await p.evaluate(w => document.documentElement.scrollWidth - w, w))
      if (s === '#try') least = await p.$$eval('.keypad button', b => Math.min(...b.map(x => x.getBoundingClientRect().bottom > innerHeight + 1 ? 0 : Math.min(x.offsetWidth, x.offsetHeight))))
    }
    ok(`channels: ${w}x${h} fits, keys big enough`, wide <= 0 && least >= (w < 700 ? 32 : 24) && !p.errors.length, `${wide} ${least}px ${p.errors.join('; ')}`)
    await p.close()
  }
  const calm = await open(gpu, 1440, 900, { reduce: true, at }), missing = new Set()
  for (const s of ['#try', '#box', '#cec', '#download-app']) { await goTo(calm, s); await wait(300); (await hidden(calm)).forEach(t => missing.add(t)) }
  ok('channels: reduced motion hides nothing', !missing.size, [...missing].join(' | '))
  await goTo(calm, '#try'); await wait(500); await calm.click('[data-key="9"]'); await wait(1700)
  ok('channels: keypad works with reduced motion', (await tv(calm)).channel === 9); await calm.close()
  const flat = await open(plain, 1440, 900, { at }); await goTo(flat, '#try'); await wait(200); await flat.click('[data-key="5"]')
  ok('channels: no-3D version works', await flat.evaluate(() => document.documentElement.classList.contains('flat') && document.querySelector('output').textContent === '5 pressed'))
  const bare = await open(plain, 1440, 900, { noScript: true, at }); await wait(2500)
  ok('channels: without scripts nothing is hidden', !(await hidden(bare)).length, (await hidden(bare)).join(' | '))
  }
  if (run('sizes')) {
  for (const [w, h] of [[360, 740], [390, 844], [768, 1024], [1024, 768], [1280, 640], [1920, 1080]]) {
    const p = await open(gpu, w, h)
    let wide = 0
    for (const s of ['#top', '#tools', '#switch', '#try', '#channels', '#why', '#compatibility', '#setup', '#download-app']) { await goTo(p, s); await wait(160); wide = Math.max(wide, await p.evaluate(w => document.documentElement.scrollWidth - w, w)) }
    ok(`${w}x${h} no sideways scroll`, wide <= 0 && !p.errors.length, wide + ' ' + p.errors.join('; '))
    await p.close()
  }
  const phone = await open(gpu, 390, 844)
  await phone.click('.menu'); await wait(500); ok('phone menu opens', await phone.$eval('nav', n => getComputedStyle(n).visibility === 'visible'))
  await phone.click('nav a[href="#setup"]'); await wait(500); ok('phone menu closes', await phone.$eval('.menu', n => n.getAttribute('aria-expanded') === 'false')); await phone.close()
  }
  if (run('load')) {
    // Watch every frame of a first visit: the still picture must not appear before the 3D entrance.
    const visit = async (delay, ms) => {
      const p = await gpu.newPage()
      await p.setViewport({ width: 1440, height: 900 })
      await p.setRequestInterception(true)
      p.on('request', r => !r.url().includes('motion.js') ? r.continue() : delay < 0 ? r.abort() : setTimeout(() => r.continue(), delay))
      await p.evaluateOnNewDocument(() => {
        window.seen = []
        const f = () => {
          const img = document.querySelector('.poster'), c = document.querySelector('#stage')
          if (img) seen.push([getComputedStyle(img).display !== 'none', +getComputedStyle(c).opacity, window.__q ? 1 : 0])
          requestAnimationFrame(f)
        }
        requestAnimationFrame(f)
      })
      await p.goto(base + '#debug', { waitUntil: 'domcontentloaded' }).catch(() => {})
      await wait(ms)
      const out = await p.evaluate(() => {
        let drops = 0; seen.forEach((s, i) => { if (i && s[1] < seen[i - 1][1] - .01) drops++ })
        return { picture: seen.filter(s => s[0]).length, end: seen.at(-1), drops, mode: document.documentElement.className }
      })
      await p.close()
      return out
    }
    const [fast, slow, late, none] = [await visit(0, 4000), await visit(2500, 6500), await visit(8000, 12000), await visit(-1, 1500)]
    ok('normal load shows one entrance', !fast.picture && !fast.drops && fast.end[1] === 1, JSON.stringify(fast))
    ok('slow load shows one entrance', !slow.picture && !slow.drops && slow.end[1] === 1, JSON.stringify(slow))
    ok('very slow load shows the picture meanwhile', late.picture > 0 && !late.end[0] && late.end[1] === 1, JSON.stringify(late))
    ok('missing script leaves the picture page', none.end[0] && none.mode === '', JSON.stringify(none))
  }
  if (run('fallback')) {
  const calm = await open(gpu, 1440, 900, { reduce: true })
  const missing = new Set()
  for (const s of ['#tools', '#cast', '#switch', '#try', '#channels', '#why', '#compatibility', '#setup', '#download-app']) { await goTo(calm, s); await wait(300); (await hidden(calm)).forEach(t => missing.add(t)) }
  ok('reduced motion hides nothing', !missing.size, [...missing].join(' | ')); await calm.close()
  const flat = await open(plain, 1440, 900)
  ok('no-3D version loads', await flat.evaluate(() => document.documentElement.classList.contains('flat')))
  for (const s of ['#try', '#why', '#compatibility', '#setup', '#download-app']) { await goTo(flat, s); await wait(200) }
  const bare = await open(plain, 1440, 900, { noScript: true })
  await wait(2500) // let the entrance finish
  ok('without scripts nothing is hidden', !(await hidden(bare)).length, (await hidden(bare)).join(' | '))
  }
} finally { await gpu.close(); await plain.close(); server.close() }
console.log(failed ? failed + ' failed' : 'all passed')
process.exitCode = failed ? 1 : 0
