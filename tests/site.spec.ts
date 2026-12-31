import { test, expect } from '@playwright/test'

test('the Pages demo renders a PNG and keeps all report data in the tab', async ({ page }) => {
  const unexpected: string[] = []
  page.on('request', r => {
    if (r.method() !== 'GET' || /^https?:/.test(r.url()) && !r.url().startsWith('http://127.0.0.1:4189/bugpencil/')) unexpected.push(r.url())
  })
  await page.goto('/bugpencil/')
  await page.getByText('Try the demo').click()
  const click = (name: string) => page.getByRole('button', { name, exact: true }).click()
  await click('Save trail')
  await click('Report a bug')
  await click('Arrow')
  await page.mouse.move(320, 300)
  await page.mouse.down()
  await page.mouse.move(600, 470, { steps: 5 })
  await page.mouse.up()
  await page.getByLabel('Description').fill('Cannot save this trail')
  await click('Review report')
  await click('Preview report')
  await click('Done')
  await page.locator('#last').click()
  const report = JSON.parse(await page.locator('#output pre').innerText())
  expect(report.actual).toBe('Cannot save this trail')
  expect(report.screenshot.bytes).toBeGreaterThan(5000)
  await expect(page.locator('#output img')).toHaveAttribute('src', /^blob:/)
  expect(unexpected).toEqual([])
})

test('launcher options generate safe HTML with separate phone overrides', async ({ page }) => {
  await page.goto('/bugpencil/customize.html')
  const label = 'Save "this" & <that>'
  await page.getByLabel('Label', {exact:true}).fill(label)
  await page.getByRole('combobox', {name:'Position', exact:true}).selectOption('bottom-left')
  await page.getByRole('combobox', {name:'Phone style'}).selectOption('button')
  await expect(page.locator('#preview button')).toHaveText(label)
  const tag = await page.locator('pre code').innerText()
  expect(tag).toContain('data-label="Save &quot;this&quot; &amp; &lt;that&gt;"')
  expect(tag).toContain('data-position="bottom-left"')
  const mobile = await page.evaluate(tag => JSON.parse(new DOMParser().parseFromString(tag,'text/html').querySelector('script')!.dataset.mobile!), tag)
  expect(mobile).toEqual({ position: 'middle-right', variant:'button', offset:8 })
  await page.getByRole('button', {name:'Reset to defaults'}).click()
  await expect(page.locator('pre code')).toContainText('data-position="middle-right"')
})

test('site links, downloads and mobile widths work under the project path', async ({ page, request }) => {
  await page.setViewportSize({width:360,height:800})
  const links = new Set<string>()
  for (const path of ['', 'guide.html', 'demo.html', 'customize.html']) {
    await page.goto('/bugpencil/' + path)
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360)
    for (const link of await page.locator('a').evaluateAll(nodes => nodes.map(n => n.href))) {
      if (link.startsWith('http://127.0.0.1:')) links.add(link)
    }
  }
  for (const link of links) {
    const url = new URL(link)
    expect(url.pathname).toMatch(/^\/bugpencil\//)
    const response = await request.get(link)
    expect(response.ok(),link).toBeTruthy()
    if (url.hash) expect(await response.text()).toContain('id="' + url.hash.slice(1) + '"')
  }
})
