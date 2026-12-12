import { build, transform } from 'esbuild'
import { readFile, mkdir, writeFile } from 'node:fs/promises'
import { gzipSync } from 'node:zlib'
import wabt from 'wabt'

const wasm = (await wabt()).parseWat('flight.wat', await readFile('src/flight.wat', 'utf8'))
wasm.validate()
const { buffer } = wasm.toBinary({ write_debug_names: false })
const css = await transform(await readFile('src/style.css', 'utf8'), {
  loader: 'css',
  minify: true,
  target: 'safari14',
})
const js = await build({
  entryPoints: ['src/main.js'],
  bundle: true,
  format: 'iife',
  minify: true,
  write: false,
  target: 'es2019',
  legalComments: 'none',
  define: { FLIGHT: JSON.stringify(Buffer.from(buffer).toString('base64')) },
})
const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, viewport-fit=cover">
<meta name="theme-color" content="#102535">
<title>Bytewing · Tiny 3D flight simulator</title>
<link rel="icon" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'%3E%3Crect width='32' height='32' rx='6' fill='%23122539'/%3E%3Cpath fill='%23ffcb36' d='M1 7h30L17 25h-6l4-6H9l-3-4h13l2-3H4Z'/%3E%3C/svg%3E">
<style>${css.code}</style>
</head>
<body><div id="root"></div>
<script>${js.outputFiles[0].text}</script>
</body></html>
`
const size = Buffer.byteLength(html)
if (size > 100000) throw Error('100 kB limit exceeded: ' + size)
if (/<\/script/i.test(js.outputFiles[0].text)) throw Error('Inline script contains closing tag')
await mkdir('dist', { recursive: true })
await writeFile('dist/index.html', html)
console.log(
  `Bytewing: ${size} bytes, ${gzipSync(html, { level: 9 }).length} gzip. Flight model: ${buffer.length} bytes.`,
)
