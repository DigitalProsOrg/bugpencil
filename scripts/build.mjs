import { build } from 'esbuild'
import { readFile, writeFile } from 'node:fs/promises'

const licenses = await Promise.all(['html2canvas-pro', 'lucide'].map(async name =>
  name + '\n' + await readFile('node_modules/' + name + '/LICENSE', 'utf8')))
await writeFile('dist/NOTICE.txt', licenses.join('\n'))
for (const [entry, format] of [['index', 'esm'], ['bugpencil', 'iife']]) {
  await build({
    entryPoints: ['src/' + entry + '.ts'], outdir: 'dist', format, target: 'es2022',
    bundle: true, minify: true, loader: { '.css': 'text' },
    banner: { js: '/*! BugPencil | MIT | Digital Pros\n' + licenses.join('\n') + '*/' }
  })
}
