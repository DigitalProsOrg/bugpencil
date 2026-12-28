import { mount } from './index'
import type { Appearance, Category } from './types'

const script = document.currentScript as HTMLScriptElement | null
if (script?.dataset.endpoint) {
  const { endpoint, label, color, position, categories, mask, variant, icon, size, background,
    textColor, radius, offset, shadow, avoid, mobile } = script.dataset
  let overrides: Appearance | undefined
  if (mobile) {
    try { overrides = JSON.parse(mobile) } catch { /* Keep the desktop settings. */ }
  }
  const appearance = { label, color, position, variant, icon, size, background, textColor,
    radius: Number(radius), offset: Number(offset), shadow: shadow !== 'false' } as Appearance
  const start = () => mount({
    ...appearance, endpoint, mask, avoid, mobile: overrides,
    categories: categories?.split(',').map(name => name.trim() as Category)
  })
  if (document.body) start()
  else document.addEventListener('DOMContentLoaded', start, { once: true })
}
