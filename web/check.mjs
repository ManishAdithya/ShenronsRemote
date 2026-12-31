// node check.mjs <out-prefix> <w>x<h> <mark>... renders the real page in headless Chrome and reports errors and frame rate.
// Marks: 2+.5 (chapter plus screens of scroll), t1500 (wait), click:<selector>, #id (jump to it), key:<key>.
// Set REDUCE=1 for reduced motion or NOGPU=1 for the still fallback. URL=<address> tests a running server.
import puppeteer from 'puppeteer-core'
import http from 'node:http'
import { readFile } from 'node:fs/promises'
import path from 'node:path'
const [out, size, ...marks] = process.argv.slice(2)
const [w, h] = size.split('x').map(Number)
const site = path.resolve(import.meta.dirname, '../site')
const types = { html: 'text/html', css: 'text/css', js: 'text/javascript', webp: 'image/webp', png: 'image/png', woff2: 'font/woff2' }
const server = http.createServer(async (q, r) => {
  try { const u = q.url === '/' ? '/index.html' : q.url.split('?')[0]; const b = await readFile(path.join(site, u)); r.writeHead(200, { 'Content-Type': types[u.split('.').pop()] || 'application/octet-stream' }); r.end(b) }
  catch { r.writeHead(404); r.end() }
}).listen(0, '127.0.0.1')
await new Promise(r => server.once('listening', r))
const browser = await puppeteer.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, args: process.env.NOGPU ? ['--disable-gpu', '--disable-3d-apis'] : ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] })
const page = await browser.newPage()
page.on('console', m => console.log(m.type(), m.text().slice(0, 1500)))
page.on('pageerror', e => console.log('ERROR', e.message))
page.on('response', r => { if (r.status() >= 400) console.log(r.status(), r.url()) })
await page.setViewport({ width: w, height: h, deviceScaleFactor: +(process.env.DPR || 1), isMobile: w < 700, hasTouch: w < 700 })
if (process.env.REDUCE) await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }])
await page.goto((process.env.URL || `http://127.0.0.1:${server.address().port}/`) + '#debug')
const t0 = Date.now()
await page.waitForSelector('html.live, html.flat', { timeout: 40000 })
if (process.env.BARE) await page.addStyleTag({ content: 'header,main,.veil{visibility:hidden!important}' })
console.log('ready', Date.now() - t0, await page.evaluate(() => document.documentElement.className))
for (const m of marks) {
  if (m[0] === 't') await new Promise(r => setTimeout(r, +m.slice(1)))
  else if (m.startsWith('key:')) { await page.keyboard.press(m.slice(4)); await new Promise(r => setTimeout(r, 900)); console.log(m, await page.evaluate(() => document.querySelector('output').textContent + ' | focus ' + (document.activeElement.dataset?.key || document.activeElement.tagName) + ' | ' + JSON.stringify(window.__q?.()?.tv) + ' y ' + Math.round(scrollY))) }
  else if (m[0] === '#') { await page.evaluate(h => document.querySelector(h).scrollIntoView({ behavior: 'instant' }), m); await new Promise(r => setTimeout(r, 2600)) }
  else if (m.startsWith('click:')) { await page.click(m.slice(6)); await new Promise(r => setTimeout(r, 500)) }
  else {
    const [i, f = 0] = m.split('+').map(Number)
    await page.evaluate((i, f) => {
      const s = [...document.querySelectorAll('[data-chapter]')], b = s[i].getBoundingClientRect()
      scrollTo({ top: i ? b.top + scrollY + f * innerHeight : f * innerHeight, behavior: 'instant' })
    }, i, f)
    await new Promise(r => setTimeout(r, 2600))
  }
  await page.screenshot({ path: `${out}-${m.replace(/\W/g, '_')}.png` })
}
console.log(await page.evaluate(() => document.querySelector('#stage').width + ' ' + JSON.stringify(window.__q?.()))); console.log(await page.evaluate(() => new Promise(done => { let n = 0; const t = performance.now(); const f = () => ++n < 60 ? requestAnimationFrame(f) : done('fps ' + Math.round(60000 / (performance.now() - t)) + ' overflow ' + (document.documentElement.scrollWidth - innerWidth)); f() })))
await browser.close(); server.close()
