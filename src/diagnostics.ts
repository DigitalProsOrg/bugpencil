import type { Category, Diagnostics, Options } from './types'

type Row = Record<string, unknown>
const limit = 4096
function safe<T>(read: () => T): T | undefined {
  try { return read() } catch { return undefined }
}

// Keep the hook surface small. Never serialize arbitrary console objects or DOM nodes.
function fields(input?: Row) {
  if (!input) return
  return Object.fromEntries(Object.entries(input)
    .filter(([key, value]) => !/pass|token|auth|cookie|secret|api.?key|session|credential/i.test(key)
      && ['string', 'boolean', 'number'].includes(typeof value))
    .slice(0, 12).map(([key, value]) => [key.slice(0, 48), typeof value === 'string' ? value.slice(0, 160) : value]))
}

export function monitor(options: Options, host: HTMLElement, privateSelector: string) {
  const enabled = new Set<Category>(options.categories ?? ['environment'])
  const rows = new Map<Category, Row[]>()
  const listeners = new AbortController()
  const restore: Array<() => void> = []
  let paused = false
  let generation = 0
  const excluded = () => options.exclude && safe(options.exclude) !== false
  const clear = () => { generation++; rows.clear() }
  const active = () => {
    if (paused || listeners.signal.aborted) return false
    if (excluded()) { clear(); return false }
    return true
  }
  const log = (type: Category, data: () => Row) => safe(() => {
    if (!enabled.has(type) || !active()) return
    const items = rows.get(type) ?? []
    items.push({ at: new Date().toISOString(), ...data() })
    rows.set(type, items.slice(-30))
  })
  const route = (path: string) => safe(() => options.route?.(path)?.slice(0, 180))
  const text = (kind: Parameters<NonNullable<Options['filterText']>>[0], raw: unknown) =>
    typeof raw === 'string' ? safe(() => options.filterText?.(kind, raw.slice(0, limit))?.slice(0, 800)) : undefined
  const on = { capture: true, signal: listeners.signal }
  if (enabled.has('interactions')) {
    for (const name of ['click', 'submit', 'popstate', 'hashchange']) {
      window.addEventListener(name, event => safe(() => {
        const path = event.composedPath()
        if (path.includes(host) || path.some(node => node instanceof Element && node.matches(privateSelector))) return
        log('interactions', () => ({
          action: name, target: event.target instanceof Element
            ? event.target.closest('button,a,form,[role=button]')?.localName ?? 'element' : 'page',
          route: route(location.pathname)
        }))
      }), on)
    }
  }
  if (enabled.has('errors')) {
    window.addEventListener('error', e => log('errors', () => ({
      type: 'error', message: text('error', e.message), stack: text('stack', e.error?.stack),
      line: e.lineno, column: e.colno
    })), on)
    window.addEventListener('unhandledrejection', e => log('errors', () => ({
      type: 'rejection', message: text('error', e.reason?.message ?? e.reason), stack: text('stack', e.reason?.stack)
    })), on)
  }
  if (enabled.has('console')) {
    for (const level of ['log', 'info', 'warn', 'error', 'debug'] as const) {
      const original = console[level]
      let processing = false
      const wrapper = (...args: unknown[]) => {
        if (!processing) {
          processing = true
          log('console', () => ({ level, message: text('console', args[0]) }))
          processing = false
        }
        original.apply(console, args)
      }
      safe(() => { console[level] = wrapper })
      restore.push(() => { if (console[level] === wrapper) console[level] = original })
    }
  }
  if (enabled.has('network')) {
    const body = (direction: 'request' | 'response', path: string, raw: unknown) => safe(() =>
      typeof raw === 'string' && raw.length <= limit
        ? fields(options.filterBody?.(direction, path, JSON.parse(raw))) : undefined)
    const original = window.fetch
    const wrapped: typeof fetch = function (input, init) {
      const start = performance.now()
      const current = generation
      const promise = original.call(window, input, init)
      if (!active()) return promise
      safe(() => {
        const request = input instanceof Request ? input : undefined
        const url = new URL(request?.url ?? String(input), document.baseURI)
        if (url.href === options.endpoint) return
        const local = url.origin === location.origin
        const method = (init?.method ?? request?.method ?? 'GET').toUpperCase()
        const record = (response?: Response) => {
          if (current !== generation) return
          log('network', () => {
            const row: Row = {
              method, local, route: local ? route(url.pathname) : undefined,
              status: response?.status ?? 0, durationMs: Math.round(performance.now() - start)
            }
            if (local && options.filterBody && !response?.redirected) {
              row.request = body('request', url.pathname, init?.body)
              const size = Number(response?.headers.get('content-length'))
              if (response && size > 0 && size <= limit && !response.headers.has('content-encoding')
                  && response.headers.get('content-type')?.startsWith('application/json')) {
                safe(() => response.clone().text().then(raw => {
                  if (current === generation && active()) row.response = body('response', url.pathname, raw)
                }).catch(() => {}))
              }
            }
            return row
          })
        }
        void promise.then(record, () => record())
      })
      return promise
    }
    safe(() => { window.fetch = wrapped })
    restore.push(() => { if (window.fetch === wrapped) window.fetch = original })
    // XHR timings only. Avoid intercepting request headers, payloads, or application callbacks.
    if (typeof PerformanceObserver !== 'undefined') {
      const observer = new PerformanceObserver(list => {
        for (const item of list.getEntries() as PerformanceResourceTiming[]) {
          if (item.initiatorType === 'xmlhttprequest') log('network', () => {
            const url = new URL(item.name)
            return { type: 'xhr', durationMs: Math.round(item.duration), status: item.responseStatus,
              route: url.origin === location.origin ? route(url.pathname) : undefined }
          })
        }
      })
      safe(() => observer.observe({ entryTypes: ['resource'] }))
      restore.push(() => observer.disconnect())
    }
  }
  return {
    excluded, clear,
    pause(value: boolean) { paused = value },
    snapshot() {
      const result: Diagnostics = Object.fromEntries(rows)
      if (enabled.has('environment')) {
        result.environment = {
          origin: location.origin, route: route(location.pathname), title: text('title', document.title),
          browser: navigator.userAgent.slice(0, 300), platform: navigator.platform,
          viewport: [innerWidth, innerHeight], screen: [screen.width, screen.height], pixelRatio: devicePixelRatio
        }
      }
      if (enabled.has('performance')) {
        const nav = performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined
        if (nav) result.performance = { responseMs: Math.round(nav.responseStart),
          domReadyMs: Math.round(nav.domContentLoadedEventEnd), loadMs: Math.round(nav.loadEventEnd) }
      }
      if (enabled.has('metadata')) result.metadata = safe(() => fields(options.metadata?.()))
      return JSON.parse(JSON.stringify(result)) as Diagnostics
    },
    stop() { listeners.abort(); restore.forEach(fn => safe(fn)); clear() }
  }
}
