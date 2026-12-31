// Bundles web/src into the static site. Output is committed, so deployment needs no build step.
import { build } from 'esbuild'
import { copyFile, mkdir, stat } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import path from 'node:path'
const here = path.dirname(fileURLToPath(import.meta.url))
const site = path.join(here, '../site')
await mkdir(path.join(site, 'assets/fonts'), { recursive: true })
await copyFile(path.join(here, 'node_modules/@fontsource-variable/hanken-grotesk/files/hanken-grotesk-latin-wght-normal.woff2'), path.join(site, 'assets/fonts/hanken-grotesk.woff2'))
await copyFile(path.join(here, 'node_modules/@fontsource-variable/hanken-grotesk/LICENSE'), path.join(site, 'assets/fonts/LICENSE.txt'))
await build({
  entryPoints: [path.join(here, 'src/main.js')], outfile: path.join(site, 'motion.js'),
  bundle: true, minify: true, format: 'iife', target: 'es2022', legalComments: 'eof',
})
console.log('site/motion.js', Math.round((await stat(path.join(site, 'motion.js'))).size / 1024), 'KB')
