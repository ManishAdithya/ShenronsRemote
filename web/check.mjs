// node check.mjs <out-prefix> <w>x<h> <scene>[+progress] ...  e.g. node check.mjs shots/a 1440x900 0 1+.5 2+.9
// Opens the built page once, visits each scene and saves a picture. Reports errors, overflow and frame rate.
// PAGE=channels.html opens the other page. REDUCE=1 tests reduced motion, NOGPU=1 the version without 3D. 2+1.5 is halfway to the next scene.
import puppeteer from 'puppeteer-core'
import http from 'node:http'
import { readFile } from 'node:fs/promises'
import path from 'node:path'
const [out, size, ...marks] = process.argv.slice(2)
const [w, h] = size.split('x').map(Number), site = path.resolve(import.meta.dirname, '../site')
const types = { html: 'text/html', css: 'text/css', js: 'text/javascript', webp: 'image/webp', woff2: 'font/woff2', apk: 'application/vnd.android.package-archive' }
const server = http.createServer(async (q, r) => {
  try { const u = q.url.split('?')[0].replace(/\/$/, '/index.html'); const b = await readFile(path.join(site, u)); r.writeHead(200, { 'Content-Type': types[u.split('.').pop()] || 'application/octet-stream' }); r.end(b) } catch { r.writeHead(404); r.end() }
}).listen(0, '127.0.0.1')
await new Promise(r => server.once('listening', r))
const browser = await puppeteer.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, args: process.env.NOGPU ? ['--disable-gpu', '--disable-3d-apis'] : ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] })
try {
  const page = await browser.newPage()
  page.on('console', m => { if (m.type() !== 'log') console.log(m.type(), m.text().slice(0, 1800)) })
  page.on('pageerror', e => console.log('ERROR', e.message))
  page.on('response', r => { if (r.status() >= 400) console.log(r.status(), r.url()) })
  await page.setViewport({ width: w, height: h, isMobile: w < 700, hasTouch: w < 700 })
  if (process.env.REDUCE) await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }])
  await page.goto(`http://127.0.0.1:${server.address().port}/${process.env.PAGE || ''}#debug`)
  await page.waitForSelector('html.ready, html.flat', { timeout: 40000 })
  const wait = ms => new Promise(r => setTimeout(r, ms))
  await wait(process.env.REDUCE || process.env.NOGPU ? 300 : 4600)
  for (const m of marks) {
    const [i, f = 0] = m.split('+').map(Number)
    await page.evaluate((i, f) => {
      const all = [...document.querySelectorAll('[data-chapter]')], top = e => e.getBoundingClientRect().top + scrollY
      const a = all[i], pin = a.querySelector('.pane'), from = top(a) - (a.id === 'why' ? innerHeight * .12 : 0), to = Math.max(from, top(a) + a.offsetHeight - innerHeight)
      const next = all[i + 1] ? top(all[i + 1]) : to
      scrollTo({ top: f <= 1 ? from + (to - from) * f : to + (next - to) * (f - 1), behavior: 'instant' })
    }, i, f)
    await wait(1700)
    await page.screenshot({ path: `${out}-${m.replace(/\W/g, '_')}.png` })
  }
  console.log(size, await page.evaluate(() => new Promise(done => { let n = 0; const t = performance.now(); const go = () => ++n < 60 ? requestAnimationFrame(go) : done(JSON.stringify({ mode: document.documentElement.className, fps: Math.round(60000 / (performance.now() - t)), overflow: document.documentElement.scrollWidth - innerWidth, tall: document.documentElement.scrollHeight, q: window.__q?.() })); go() })))
} finally { await browser.close(); server.close() }
