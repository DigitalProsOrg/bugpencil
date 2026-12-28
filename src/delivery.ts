import type { Options, Report } from './types'

export function destination(value: string) {
  if (!value?.trim()) throw new Error('Set a public report endpoint.')
  const url = new URL(value, location.href)
  if (url.username || url.password || url.search || url.hash ||
      (url.protocol !== 'https:' && !(url.protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)))) {
    throw new Error('Use HTTPS or local HTTP without credentials, query or fragment.')
  }
  return url.href
}

export async function deliver(options: Options, report: Report, image?: Blob, session?: AbortSignal) {
  const json = JSON.stringify(report)
  if (new Blob([json]).size + (image?.size ?? 0) > (options.maxBytes ?? 5_000_000)) {
    throw new Error('Report too large. Crop or remove the image, or share fewer details.')
  }
  if (options.preview) return options.preview(report, image)
  const form = new FormData()
  form.append('report', json)
  if (image) form.append('screenshot', image, 'screenshot.png')
  const abort = new AbortController()
  const cancel = () => abort.abort()
  session?.addEventListener('abort', cancel, { once: true })
  const timer = window.setTimeout(() => abort.abort(), options.timeoutMs ?? 15000)
  let response: Response
  try {
    if (options.submit) {
      await Promise.race([
        new Promise<never>((_, reject) => abort.signal.addEventListener('abort', () => reject(abort.signal.reason), { once: true })),
        options.submit(form, abort.signal)
      ])
      return
    }
    response = await fetch(options.endpoint, {
      method: 'POST', body: form, credentials: 'omit', redirect: 'error',
      referrerPolicy: 'no-referrer', signal: abort.signal
    })
  } catch {
    throw new Error('Delivery unconfirmed. Check your connection and retry.')
  } finally {
    clearTimeout(timer)
    session?.removeEventListener('abort', cancel)
  }
  if (!response.ok) throw new Error(response.status === 413
    ? 'The receiver rejected the size. Crop or remove the image.'
    : 'Receiver returned HTTP ' + response.status + '. Review your report or retry.')
}
