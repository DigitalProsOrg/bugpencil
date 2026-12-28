import { readFile, writeFile, copyFile } from 'node:fs/promises'
import { marked } from 'marked'

const read = path => readFile(path, 'utf8')
const publish = (file, html) => writeFile('docs/' + file, html)
const repo = 'https://github.com/DigitalProsOrg/bugpencil'
for (const file of ['index.js','bugpencil.js','NOTICE.txt']) {
  await copyFile('dist/' + file, 'docs/assets/' + file)
}
await copyFile('playground/park.svg', 'docs/assets/park.svg')
const icon = d => '<svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="' + d + '"/></svg>'
const arrow = icon('M4 12h16m-7-7 7 7-7 7')
const tools = ['M3 21l1-5L17 3l4 4L8 20zM14 6l4 4','M4 20L20 4M6 4h14v14','M4 4h16v16H4z','M4 7V4h16v3M12 4v16m-4 0h8','M3 10h12a5 5 0 0 1 0 10H9M8 5l-5 5 5 5'].map(icon).join('')
const links = [['demo','Demo'],['customize','Customize'],['guide','Docs']]
async function page(name, title, body) {
  const nav = links.map(([key, label]) => '<a href="' + key + '.html"' + (key === name ? ' aria-current="page"' : '') + '>' + label + '</a>').join('')
  await publish(name + '.html', `<!doctype html>
<html lang="en"><head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>BugPencil · ${title}</title>
<meta name="description" content="Annotate a screenshot, review the details and send a bug report to your own API with BugPencil, an open-source browser widget.">
<link rel="icon" href="assets/mark.svg">
<link rel="stylesheet" href="assets/site.css">
<script type="module" src="assets/copy.js"></script>
</head><body>
<header><nav><a class="brand" href="./"><img src="assets/mark.svg" alt="">BugPencil</a>${nav}<a href="${repo}">GitHub ${icon('M5 19 19 5M6 5h13v13')}</a></nav></header>
<main>${body}</main>
<footer><span>BugPencil · Made by Digital Pros</span><a href="guide.html#image-privacy">Privacy</a><a href="${repo}/blob/main/CONTRIBUTING.md">Contribute</a><a href="${repo}/blob/main/LICENSE">MIT license</a></footer>
</body></html>\n`)
}

await page('index','Open-source bug reporting widget', (await read('site/index.html')).replaceAll('{{arrow}}',arrow).replace('{{tools}}',tools))
const options = (list, value) => list.map(item => '<option value="' + item + '"' + (item === value ? ' selected' : '') + '>' + item[0].toUpperCase() + item.slice(1).replace('-',' ') + '</option>').join('')
await page('customize','Customize', (await read('site/customize.html'))
  .replaceAll('{{positions}}',options(['top-left','top-right','middle-left','middle-right','bottom-left','bottom-right'],'middle-right'))
  .replace('{{variants}}',options(['tab','button','icon'],'tab'))
  .replace('{{variants}}',options(['tab','button','icon'],'icon')))

const api = (await read('docs/api.md')).replace(/^# .*\n/, '').replace('../src/types.ts',repo + '/blob/main/src/types.ts')
const headings = []
const guide = marked.parse(await read('site/guide.md') + '\n' + api)
  .replace(/<h([23])>([^<]+)<\/h\1>/g, (_,level,title) => {
    const id = title.toLowerCase().replace(/[^a-z0-9]+/g,'-')
    headings.push('<a href="#' + id + '">' + title + '</a>')
    return '<h' + level + ' id="' + id + '">' + title + '</h' + level + '>'
  })
await page('guide','Documentation','<div class="guide"><aside><strong>Documentation</strong>' + headings.join('') + '</aside><article>' + guide + '</article></div>')

await publish('assets/demo.css', (await read('playground/demo.css')).replace('/park.svg','park.svg') +
  '\nnav a{color:inherit;text-decoration:none}nav a:hover{text-decoration:underline}@media(max-width:540px){nav #guide{display:none}}\n')
await publish('demo.html', (await read('playground/index.html'))
  .replace('/demo.css','assets/demo.css').replace('data:,','assets/mark.svg')
  .replace('<b>','<a href="./"><b>').replace('</b>','</b></a>')
  .replace('class="tab">Playground','class="tab">Demo')
  .replace('<span class="local">','<a href="guide.html">Docs</a><span class="local">')
  .replace('No uploads or external requests.', 'Use Preview report, then View payload.')
  .replace('See docs/api.md','See the documentation')
  .replace("from '/index.js'", "from './assets/index.js'"))
