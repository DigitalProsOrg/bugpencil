import { test, expect, type Page } from '@playwright/test'

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const click = (page: Page, name: string) => button(page, name).click()
async function drag(page: Page, x: number, y: number, u: number, v: number) {
  await page.mouse.move(x, y)
  await page.mouse.down()
  await page.mouse.move(u, v, { steps: 5 })
  await page.mouse.up()
}
async function install(page: Page, options = '{}', script = false) {
  await page.route('**/fixture*', route => route.fulfill({
    contentType: 'text/html',
    body: `<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1">
      <title>PRIVATE_TITLE</title>
      <style>body{height:2000px;margin:0}#private{width:100px;height:100px;background:red;position:absolute;top:200px;left:50px}</style>
      <input value="PRIVATE_VALUE"><div id="private" data-bugpencil-private>PRIVATE_NAME</div>
      <button id="action">Simulate</button>
      ${script ? '<script defer src="/bugpencil.js" data-endpoint="/reports"></script>'
      : '<script type="module">import {mount} from "/index.js"; window.instance = mount({endpoint:"/reports", ...' + options + '})</script>'}`
  }))
  await page.goto('/fixture?private=PRIVATE_QUERY#PRIVATE_HASH')
  await expect(button(page, 'Report a bug')).toBeVisible()
}
async function review(page: Page) {
  await click(page, 'Report a bug')
  await page.getByLabel('Description').fill('Example failed.')
  await click(page, 'Review report')
}
async function inspect(page: Page) {
  await expect(page.getByText('Review exact JSON')).toBeVisible()
  return JSON.parse(await page.locator('bug-pencil pre').textContent() || '{}')
}

test('playground freezes a scrolled page and previews only the selected data locally', async ({ page }) => {
  const posts: string[] = []
  page.on('request', r => { if (r.method() === 'POST') posts.push(r.url()) })
  await page.goto('/')
  await click(page, 'Save trail')
  await page.evaluate(() => window.scrollTo(0, 130))
  const start = await page.evaluate(() => scrollY)
  await click(page, 'Report a bug')
  await click(page, 'Box')
  await drag(page, 200, 210, 430, 360)
  await click(page, 'Undo')
  await expect(button(page, 'Redo')).toBeEnabled()
  await click(page, 'Redo')
  await page.getByLabel('Description').fill('Save failed')
  await click(page, 'Review report')
  await page.getByRole('checkbox', { name: /environment/i }).uncheck()
  const json = await inspect(page)
  expect(json.diagnostics.console[0].message).toBe('Trail save failed')
  expect(json.diagnostics.environment).toBeUndefined()
  expect(json.screenshot.bytes).toBeGreaterThan(5000)
  await click(page, 'Preview report')
  await click(page, 'Done')
  expect(await page.evaluate(() => scrollY)).toBe(start)
  await page.locator('#last').click()
  expect(JSON.parse(await page.locator('#output pre').textContent() || '{}')).toEqual(json)
  expect(posts).toEqual([])
})

test('draw and type in one draft, resize, review and edit the full-size image', async ({ page }) => {
  await install(page)
  await click(page, 'Report a bug')
  const title = page.getByLabel('Title')
  const description = page.getByLabel('Description')
  const canvas = page.locator('bug-pencil canvas')
  await expect(description).toBeInViewport()
  await expect(button(page, 'Send report')).toBeHidden()
  await expect(button(page, 'Next')).toHaveCount(0)
  const original = (await canvas.boundingBox())!
  expect(original.x + original.width).toBeLessThan((await title.boundingBox())!.x)
  expect(original.width / original.height).toBeCloseTo(1280 / 720, 2)
  await title.fill('Trail missing')
  await click(page, 'Redact')
  await drag(page, original.x + original.width * .45, original.y + original.height * .45,
    original.x + original.width * .55, original.y + original.height * .55)
  await description.pressSequentially('Typo')
  await description.press('ControlOrMeta+z')
  await expect(description).toHaveValue('')
  await expect(button(page, 'Undo')).toBeEnabled()
  await description.fill('See the center.')
  await page.setViewportSize({ width: 360, height: 740 })
  const small = (await canvas.boundingBox())!
  expect(small.y + small.height).toBeLessThan((await title.boundingBox())!.y)
  expect(await page.locator('bug-pencil dialog').evaluate(el => el.scrollWidth)).toBeLessThanOrEqual(360)
  await click(page, 'Review report')
  await expect(button(page, 'Send report')).toBeVisible()
  expect(await inspect(page)).toMatchObject({
    title: 'Trail missing', actual: 'See the center.', screenshot: { width: 1280, height: 720 }
  })
  const center = () => page.locator('bug-pencil img').evaluate(async (img: HTMLImageElement) => {
    await img.decode()
    const ctx = document.createElement('canvas').getContext('2d')!
    ctx.drawImage(img, -640, -360)
    return Array.from(ctx.getImageData(0, 0, 1, 1).data)
  })
  expect(await center()).toEqual([0, 0, 0, 255])
  await click(page, 'Edit')
  await expect(title).toHaveValue('Trail missing')
  await expect(description).toHaveValue('See the center.')
  await click(page, 'Undo')
  await description.fill('Revised')
  await click(page, 'Review report')
  expect((await inspect(page)).actual).toBe('Revised')
  expect(await center()).not.toEqual([0, 0, 0, 255])
})

test('export failure preserves the draft and removal requires review before sending', async ({ page }) => {
  await install(page)
  await click(page, 'Report a bug')
  await page.getByLabel('Description').fill('Still editing')
  await click(page, 'Box')
  await drag(page, 150, 280, 220, 340)
  await page.evaluate(() => { HTMLCanvasElement.prototype.toBlob = callback => callback(null) })
  await click(page, 'Review report')
  await expect(page.getByRole('alert')).toContainText('Could not prepare')
  await expect(button(page, 'Undo')).toBeEnabled()
  await expect(page.getByLabel('Description')).toHaveValue('Still editing')
  page.once('dialog', prompt => prompt.accept())
  await click(page, 'Remove image')
  await expect(button(page, 'Send report')).toBeHidden()
  await click(page, 'Review report')
  expect((await inspect(page)).screenshot).toBeUndefined()
})

test('script installation masks private data, crops, and burns blackout into the exported PNG', async ({ page }) => {
  await install(page, '{}', true)
  await click(page, 'Report a bug')
  await page.getByLabel('Description').fill('Check the marked area.')
  await click(page, 'Redact')
  const canvas = page.locator('bug-pencil canvas')
  const box = (await canvas.boundingBox())!
  const scale = box.width / 1280
  expect(scale).toBeLessThan(1)
  const region = (x: number, y: number, u: number, v: number) =>
    drag(page, box.x + x*scale, box.y + y*scale, box.x + u*scale, box.y + v*scale)
  await region(190, 200, 270, 300)
  await click(page, 'Crop')
  await region(25, 150, 325, 350)
  await click(page, 'Review report')
  await expect(page.locator('bug-pencil img')).toBeVisible()
  const info = await page.locator('bug-pencil img').evaluate(async (img: HTMLImageElement) => {
    await img.decode()
    const ctx = document.createElement('canvas').getContext('2d')!
    ctx.drawImage(img, 0, 0)
    return { width: img.naturalWidth, height: img.naturalHeight,
      mask: Array.from(ctx.getImageData(40, 65, 1, 1).data),
      blackout: Array.from(ctx.getImageData(200, 65, 1, 1).data) }
  })
  expect(info).toEqual({ width: 300, height: 200, mask: [23,24,28,255], blackout: [0,0,0,255] })
  await click(page, 'Edit')
  await click(page, 'Undo')
  await click(page, 'Review report')
  expect((await inspect(page)).screenshot.width).toBe(1280)
})

test('advanced diagnostics omit unapproved content and restore browser hooks on teardown', async ({ page }) => {
  await page.addInitScript('window.before = [fetch, console.warn]')
  await install(page, `{
    categories:['environment','console','network','errors','metadata','interactions','performance'],
    route: path => path === '/demo' ? '/demo' : undefined,
    filterBody: (dir,path,json) => path === '/demo' ? {status: json.status, password:'PRIVATE'} : undefined,
    metadata: () => ({ version: '1', token: 'PRIVATE', nested: {user:'PRIVATE'} })
  }`)
  await page.route('**/demo*', r => r.fulfill({ json: { status: 'ok', private: 'PRIVATE_RESPONSE' } }))
  await click(page, 'Simulate')
  await page.evaluate(async () => {
    console.warn('PRIVATE_MESSAGE')
    dispatchEvent(new ErrorEvent('error', { message: 'PRIVATE_ERROR', error: new Error('PRIVATE_STACK') }))
    await fetch('/demo?token=PRIVATE_TOKEN', {
      method: 'POST', headers: { 'X-Test': 'PRIVATE_HEADER' },
      body: JSON.stringify({ status: 'test', secret: 'PRIVATE_BODY' })
    })
  })
  await review(page)
  const json = await inspect(page)
  expect(JSON.stringify(json)).not.toContain('PRIVATE')
  expect(json.diagnostics.metadata).toEqual({ version: '1' })
  expect(json.diagnostics.network[0]).toMatchObject({ method: 'POST', route: '/demo', status: 200, request: { status: 'test' } })
  expect(json.diagnostics.console[0].level).toBe('warn')
  expect(json.diagnostics.errors[0].type).toBe('error')
  expect(json.diagnostics.interactions).toHaveLength(1)
  expect(await page.evaluate(`instance.destroy(); before[0] === fetch && before[1] === console.warn`)).toBe(true)
  await expect(page.locator('bug-pencil')).toHaveCount(0)
})

test('multipart delivery retains one ID and PNG across server failure and retry', async ({ page, context }) => {
  const attempts: { report: unknown; bytes: number }[] = []
  await context.addCookies([{ name: 'test', value: 'PRIVATE_COOKIE', url: 'http://127.0.0.1:4189' }])
  await page.route('**/reports', async route => {
    const request = route.request()
    const headers = await request.allHeaders()
    expect(headers.cookie).toBeUndefined()
    expect(headers.referer).toBeUndefined()
    const form = await new Response(request.postDataBuffer(), { headers }).formData()
    const file = form.get('screenshot') as File
    expect(file.type).toBe('image/png')
    attempts.push({ report: JSON.parse(String(form.get('report'))), bytes: file.size })
    await route.fulfill({ status: attempts.length === 1 ? 503 : 202 })
  })
  await install(page)
  await review(page)
  const reviewed = await inspect(page)
  await click(page, 'Send report')
  await expect(page.getByRole('alert')).toContainText('503')
  await expect(page.getByLabel('Description')).toHaveValue('Example failed.')
  await click(page, 'Retry')
  await expect(page.getByText('Report received')).toBeVisible()
  expect(attempts).toEqual(Array(2).fill({ report: reviewed, bytes: reviewed.screenshot.bytes }))
})

test('size limit blocks delivery until the image is removed, then accepts text alone', async ({ page }) => {
  let count = 0
  await page.route('**/reports', async r => {
    count++
    expect(r.request().postData()).not.toContain('screenshot')
    await r.fulfill({ status: 204 })
  })
  await install(page, '{ maxBytes: 1000 }')
  await review(page)
  await click(page, 'Send report')
  await expect(page.getByRole('alert')).toContainText('too large')
  expect(count).toBe(0)
  await click(page, 'Remove')
  await click(page, 'Retry')
  await expect(page.getByText('Report received')).toBeVisible()
  expect(count).toBe(1)
})

test('network interruption keeps the draft, and refresh clears private context', async ({ page }) => {
  await page.route('**/reports', r => r.abort())
  await install(page, '{ exclude: () => location.hash === "#off" }')
  await review(page)
  await click(page, 'Send report')
  await expect(page.getByRole('alert')).toContainText('unconfirmed')
  await expect(page.getByLabel('Description')).toHaveValue('Example failed.')
  await page.evaluate('location.hash = "off"; instance.refresh()')
  await expect(button(page, 'Report a bug')).toBeHidden()
  await page.evaluate('location.hash = "on"; instance.refresh()')
  await click(page, 'Report a bug')
  await click(page, 'Remove image')
  await expect(page.getByLabel('Description')).toHaveValue('')
  await page.getByLabel('Description').fill('No image')
  await click(page, 'Review report')
  expect((await inspect(page)).screenshot).toBeUndefined()
})

test.describe('phone', () => {
  test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 })
  test('touch toolbar, undo, file upload and preview fit the screen', async ({ page }) => {
    await page.goto('/')
    await button(page, 'Report a bug').tap()
    await button(page, 'Circle').tap()
    const toolbar = await page.locator('.tools').boundingBox()
    const canvas = (await page.locator('bug-pencil canvas').boundingBox())!
    const title = (await page.getByLabel('Title').boundingBox())!
    expect(toolbar!.y + toolbar!.height).toBeLessThanOrEqual(canvas.y)
    expect(canvas.y + canvas.height).toBeLessThan(title.y)
    await page.getByLabel('Description').fill('Demo')
    await page.touchscreen.tap(canvas.x + canvas.width / 2, canvas.y + canvas.height / 2)
    await button(page, 'Undo').tap()
    await button(page, 'Review report').tap()
    expect((await inspect(page)).screenshot.width).toBe(780)
    await page.locator('bug-pencil input[type=file]').setInputFiles({
      name: 'demo.png', mimeType: 'image/png', buffer: await page.screenshot({ clip: { x: 0, y: 0, width: 100, height: 120 } })
    })
    await button(page, 'Review report').tap()
    expect((await inspect(page)).screenshot.width).toBe(200)
    await expect(page.getByText(/Manual images/)).toBeVisible()
    await expect(page.getByLabel('Description')).toHaveValue('Demo')
    await button(page, 'Preview report').tap()
    await expect(page.getByText('Preview ready')).toBeVisible()
  })
})

test('a real loopback receiver can read JSON and PNG and confirm acceptance over CORS', async ({ page }) => {
  const { createServer } = await import('node:http')
  const { once } = await import('node:events')
  const received: Array<{report: unknown; name: string; signature: number[]}> = []
  const server = createServer(async (req, res) => {
    res.setHeader('Access-Control-Allow-Origin', 'http://127.0.0.1:4189')
    if (req.url !== '/receive' || req.method !== 'POST') return res.writeHead(404).end()
    try {
      const chunks: Buffer[] = []
      for await (const chunk of req) chunks.push(chunk)
      const form = await new Response(Buffer.concat(chunks), {
        headers: { 'Content-Type': req.headers['content-type']! }
      }).formData()
      const image = form.get('screenshot') as File
      received.push({ report: JSON.parse(String(form.get('report'))), name: image.name,
        signature: Array.from(new Uint8Array(await image.slice(0, 8).arrayBuffer())) })
      res.writeHead(201).end()
    } catch { res.writeHead(400).end() }
  })
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  try {
    const address = server.address()
    if (!address || typeof address === 'string') throw new Error('Missing loopback address')
    // A real loopback document keeps the origin's network address space intact.
    await page.goto('/blank')
    await page.evaluate(`import('/index.js').then(({mount}) => { mount({ endpoint: "http://127.0.0.1:${address.port}/receive" }) })`)
    await review(page)
    await expect(page.locator('bug-pencil input[type="email"]')).toHaveCount(0)
    await expect(page.getByText(/contact email/i)).toHaveCount(0)
    const report = await inspect(page)
    expect(report).not.toHaveProperty('contact')
    await click(page, 'Send report')
    await expect(page.getByText('Report received')).toBeVisible()
    expect(received).toEqual([{ report, name: 'screenshot.png', signature: [137,80,78,71,13,10,26,10] }])
  } finally {
    server.close()
    server.closeAllConnections()
  }
})

test('slow responses time out and redirects cannot forward a report', async ({ page }) => {
  let tries = 0
  let forwarded = false
  await page.route('**/reports', async route => {
    if (++tries === 1) return
    await route.fulfill({ status: 307, headers: { location: '/other' } })
  })
  await page.route('**/other', async route => { forwarded = true; await route.abort() })
  await install(page, '{ timeoutMs: 300 }')
  await review(page)
  await click(page, 'Send report')
  await expect(page.getByRole('alert')).toContainText('unconfirmed')
  await click(page, 'Retry')
  await expect(page.getByRole('alert')).toContainText('unconfirmed')
  expect(tries).toBe(2)
  expect(forwarded).toBe(false)
})

test('reporting without an image works when rendering is unavailable', async ({ page }) => {
  await install(page)
  await page.evaluate(() => {
    HTMLCanvasElement.prototype.getContext = () => { throw new Error('unsupported') }
  })
  await click(page, 'Report a bug')
  await expect(page.getByText(/Page capture unavailable/)).toBeVisible()
  await expect(page.getByLabel('Description')).toBeEditable()
  await page.getByLabel('Description').fill('Capture failed')
  await click(page, 'Review report')
  expect((await inspect(page)).screenshot).toBeUndefined()
})

test('manual screen capture uses one frame and stops the simulated stream', async ({ page }) => {
  await install(page)
  await review(page)
  await page.evaluate(`navigator.mediaDevices.getDisplayMedia = async () => {
    const picture = document.createElement('canvas')
    picture.width = 320
    picture.height = 200
    const ctx = picture.getContext('2d')
    ctx.fillStyle = 'green'
    ctx.fillRect(0,0,320,200)
    window.stream = picture.captureStream(10)
    return window.stream
  }`)
  page.once('dialog', prompt => prompt.accept())
  await click(page, 'Capture screen')
  await click(page, 'Review report')
  expect((await inspect(page)).screenshot.width).toBe(320)
  expect(await page.evaluate('stream.active')).toBe(false)
})

test('host transport gets the reviewed title and PNG, fails closed and retries without invoking fetch', async ({ page }) => {
  let direct = 0
  await page.route('**/reports', r => { direct++; return r.abort() })
  await install(page, `{submit: async (form, signal) => {
    const data = JSON.parse(form.get('report'))
    if (signal.aborted || !form.get('screenshot')) throw new Error('missing attachment')
    window.attempts = [...(window.attempts || []), data]
    if (window.attempts.length === 1) throw new Error('private backend detail')
  }}`)
  await review(page)
  await page.getByLabel('Title').fill('Trail failed to save')
  const expected = await inspect(page)
  expect(expected.title).toBe('Trail failed to save')
  expect(expected).not.toHaveProperty('contact')
  await click(page, 'Send report')
  await expect(page.getByRole('alert')).toContainText('unconfirmed')
  await click(page, 'Retry')
  await expect(page.getByText('Report received')).toBeVisible()
  expect(await page.evaluate('window.attempts')).toEqual([expected, expected])
  expect(direct).toBe(0)
})

test('middle-right tab avoids a live chat dock and restores its position', async ({ page }) => {
  await page.setViewportSize({ width: 1200, height: 800 })
  await install(page, "{avoid: '#dock'}")
  const launch = button(page, 'Report a bug')
  const bounds = () => launch.evaluate(el => {
    const rect = el.getBoundingClientRect()
    return [rect.right, rect.y + rect.height / 2]
  })
  await expect.poll(bounds).toEqual([1200, 400])
  await expect(launch).toHaveCSS('writing-mode', 'vertical-rl')
  await page.evaluate(() => document.body.insertAdjacentHTML('beforeend',
    '<div id="dock" style="position:fixed;right:10px;bottom:10px;width:350px;height:600px"></div>'))
  await expect.poll(bounds).toEqual([830, 400])
  await page.locator('#dock').evaluate(el => el.style.height = '60px')
  await expect.poll(bounds).toEqual([1200, 400])
  await click(page, 'Report a bug')
  await expect(button(page, 'Arrow')).toBeVisible()
})

test('launcher placement, icon-only accessibility, mobile overrides and preview isolation', async ({ page }) => {
  await page.setViewportSize({ width: 1200, height: 800 })
  await install(page, `{position:'top-left',offset:18,radius:7,variant:'button',color:'#ffffff',background:'#112233',
    icon:'bug',textColor:'#ffffff',size:'large',shadow:false,mobile:{position:'middle-right',variant:'icon',size:'small',offset:8}}`)
  const launch = button(page, 'Report a bug')
  expect(await launch.boundingBox()).toMatchObject({ x:18, y:18, height:56 })
  await expect(launch).toHaveCSS('background-color', 'rgb(17, 34, 51)')
  await expect(launch).toHaveCSS('border-radius', '7px')
  await expect(launch).toHaveCSS('box-shadow', 'none')
  await page.setViewportSize({ width:390, height:844 })
  await expect(launch).toHaveText('')
  expect(await launch.boundingBox()).toEqual({ x:338, y:400, width:44, height:44 })
  await page.setViewportSize({ width: 1200, height:800 })
  await expect(launch).toHaveText('Report a bug')
  await page.evaluate(async () => {
    const {previewLauncher} = await import('/index.js')
    document.body.append(previewLauncher({label:'Preview button'}))
  })
  await expect(page.locator('bug-pencil')).toHaveCount(1)
  await expect(page.locator('.launcher.preview')).toHaveText('Preview button')
  await expect(page.locator('.launcher.preview')).toHaveAttribute('inert')
})

test('script embed accepts appearance settings and keeps an accessible mobile label', async ({ page }) => {
  await page.route('**/embed', route => route.fulfill({ contentType:'text/html', body:
    `<script defer src="/bugpencil.js" data-endpoint="/reports" data-position="bottom-left" data-label="Report"
     data-variant="button" data-offset="20" data-mobile='{"position":"top-right","variant":"icon"}'></script>` }))
  await page.goto('/embed')
  const launch = button(page, 'Report')
  await expect(launch).toHaveCSS('left','20px')
  await expect(launch).toHaveCSS('bottom','20px')
  await page.setViewportSize({ width:390, height:844 })
  await expect(launch).toHaveText('')
  await expect(launch).toHaveCSS('right','20px')
  await expect(launch).toHaveCSS('top','20px')
})
