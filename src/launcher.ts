import { Bug, MessageSquare, Pencil, createElement } from 'lucide'
import type { Appearance, Options } from './types'
import styles from './widget.css'

const px = (value: unknown, fallback: number, max: number) =>
  (typeof value === 'number' && Number.isFinite(value) ? Math.min(max, Math.max(0, value)) : fallback) + 'px'
const hex = (value: unknown) => typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value) ? value : ''
const ink = (color: string) => {
  const [r, g, b] = color.slice(1).match(/../g)!.map(pair => {
    const v = parseInt(pair, 16) / 255
    return v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4
  })
  return .2126*r + .7152*g + .0722*b > .179 ? '#000000' : '#ffffff'
}

function render(button: HTMLButtonElement, host: HTMLElement, config: Appearance, preview = false) {
  const position = /^(top|middle|bottom)-(left|right)$/.test(config.position || '') ? config.position! : 'middle-right'
  const [row, side] = position.split('-')
  const variant = config.variant === 'button' || config.variant === 'icon' ? config.variant : 'tab'
  const label = typeof config.label === 'string' && config.label.trim() ? config.label.trim().slice(0, 48) : 'Report a bug'
  const accent = hex(config.color) || '#ffda48'
  const background = hex(config.background) || accent
  const gap = px(config.offset, variant === 'tab' ? 0 : 16, 96)
  const radius = px(config.radius, variant === 'tab' ? 12 : 32, 32)
  const size = config.size === 'large' ? 56 : config.size === 'small' ? 44 : 48
  host.style.setProperty('--bp-accent', accent)
  host.style.setProperty('--bp-on-accent', ink(accent))
  button.className = ['launcher', variant, side, preview ? 'preview' : ''].join(' ')
  button.title = button.ariaLabel = label
  const icon = config.icon === 'bug' ? Bug : config.icon === 'message' ? MessageSquare : Pencil
  button.replaceChildren(createElement(icon, { 'aria-hidden': 'true' }))
  if (variant !== 'icon') {
    const text = document.createElement('span')
    text.textContent = label
    button.append(text)
  }
  const style = button.style
  style.cssText = ''
  style.setProperty('--size', size + 'px')
  style.setProperty('--gap', gap)
  style.backgroundColor = background
  style.color = hex(config.textColor) || ink(background)
  style.boxShadow = config.shadow === false ? 'none' : '0 3px 14px #0003,0 1px 2px #0002'
  style.borderRadius = variant === 'tab' && gap === '0px' ? radius + ' 0 0 ' + radius : radius
  const inset = (edge: string) => preview ? gap : 'max(' + gap + ',env(safe-area-inset-' + edge + '))'
  style.setProperty(side, inset(side))
  if (row === 'middle') {
    style.top = '50%'
    style.translate = '0 -50%'
  } else style.setProperty(row, inset(row))
}

/** Render only the launcher in a positioned preview container. No capture or monitoring. */
export function previewLauncher(config: Appearance) {
  const host = document.createElement('div')
  const root = host.attachShadow({ mode: 'open' })
  const stylesheet = document.createElement('style')
  stylesheet.textContent = styles
  const button = document.createElement('button')
  button.type = 'button'
  button.inert = true
  render(button, host, config, true)
  root.append(stylesheet, button)
  return host
}

export function installLauncher(button: HTMLButtonElement, host: HTMLElement, options: Options) {
  const small = matchMedia('(max-width:650px)')
  const update = () => render(button, host, small.matches ? { ...options, ...options.mobile } : options)
  update()
  small.addEventListener('change', update)
  const selector = options.avoid
  if (!selector) return () => small.removeEventListener('change', update)

  // Shift only the button, never the host's chat panel or the annotation dialog.
  let dock: Element | null = null
  function place() {
    button.style.margin = ''
    button.style.visibility = ''
    if (!dock || button.hidden) return
    const a = button.getBoundingClientRect(), b = dock.getBoundingClientRect()
    if (!b.width || !b.height || a.right <= b.left || a.left >= b.right || a.bottom <= b.top || a.top >= b.bottom) return
    const dx = b.left - a.right - 10, dy = b.top - a.bottom - 10
    let x = 0, y = 0
    if (a.left + dx >= 0) x = dx
    else if (b.right + 10 + a.width <= innerWidth) x = b.right + 10 - a.left
    else if (a.top + dy >= 0) y = dy
    else if (b.bottom + 10 + a.height <= innerHeight) y = b.bottom + 10 - a.top
    else button.style.visibility = 'hidden'
    button.style.margin = y + 'px ' + -x + 'px ' + -y + 'px ' + x + 'px'
  }
  const sizes = new ResizeObserver(place)
  sizes.observe(button)
  function connect() {
    if (dock?.isConnected) return
    if (dock) sizes.unobserve(dock)
    dock = document.querySelector(selector!)
    if (dock) sizes.observe(dock)
    place()
  }
  const nodes = new MutationObserver(connect)
  nodes.observe(document.body, { subtree: true, childList: true })
  connect()
  window.addEventListener('resize', place)
  small.addEventListener('change', place)
  return () => {
    small.removeEventListener('change', update)
    small.removeEventListener('change', place)
    window.removeEventListener('resize', place)
    sizes.disconnect()
    nodes.disconnect()
  }
}
