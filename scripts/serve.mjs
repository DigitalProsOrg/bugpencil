import { createServer } from 'node:http'
import { readFile, readdir } from 'node:fs/promises'

const files = new Map([
  ['/', ['playground/index.html', 'text/html']],
  ['/demo.css', ['playground/demo.css', 'text/css']],
  ['/park.svg', ['playground/park.svg', 'image/svg+xml']],
  ['/bugpencil.js', ['dist/bugpencil.js', 'text/javascript']],
  ['/index.js', ['dist/index.js', 'text/javascript']]
])
const mime = { html: 'text/html', css: 'text/css', js: 'text/javascript', svg: 'image/svg+xml', txt: 'text/plain' }
for (const dir of ['', 'assets/']) {
  for (const name of await readdir('docs/' + dir)) {
    const type = mime[name.split('.').at(-1)]
    if (type) files.set('/bugpencil/' + dir + name, ['docs/' + dir + name, type])
  }
}
files.set('/bugpencil/', files.get('/bugpencil/index.html'))
const port = Number(process.env.PORT || 4178)
createServer(async (request, response) => {
  if (request.url === '/blank') {
    response.writeHead(200, { 'Content-Type': 'text/html' })
    return response.end('<!doctype html><title>Test page</title><p>Local reporting fixture</p>')
  }
  const file = files.get(request.url.split('?')[0])
  if (!file || request.method !== 'GET') return response.writeHead(404).end()
  try {
    const data = await readFile(file[0])
    response.writeHead(200, { 'Content-Type': file[1] + '; charset=utf-8', 'Cache-Control': 'no-store' })
    response.end(data)
  } catch { response.writeHead(404).end() }
}).listen(port, '127.0.0.1', () => console.log('Playground: http://127.0.0.1:' + port))
