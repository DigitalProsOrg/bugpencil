import html2canvas from 'html2canvas-pro'

export const privateElements = 'input,textarea,select,[contenteditable],[data-bugpencil-private],iframe,video,canvas,object,embed'
const maxPixels = 8_000_000
function scale(width: number, height: number, desired: number) {
  return Math.min(desired, Math.sqrt(maxPixels / (width * height)), 4096 / Math.max(width, height))
}

export async function capture(mask: string, signal: AbortSignal) {
  // Paint the visible viewport, then overwrite sensitive rectangles on the bitmap.
  const boxes: DOMRect[] = []
  function collect(root: Document | ShadowRoot) {
    for (const element of root.querySelectorAll(mask)) boxes.push(element.getBoundingClientRect())
    for (const host of root.querySelectorAll('*')) {
      if (host.shadowRoot && host.localName !== 'bug-pencil') collect(host.shadowRoot)
    }
  }
  collect(document)
  const width = innerWidth, height = innerHeight
  const result = await html2canvas(document.documentElement, {
    signal, width, height, x: scrollX, y: scrollY, scale: scale(width, height, devicePixelRatio),
    logging: false, normalizeDom: false, imageTimeout: 3500,
    ignoreElements: node => node.matches('bug-pencil,iframe,video,canvas,object,embed'),
    onclone(doc) {
      doc.querySelectorAll<HTMLElement>(mask).forEach(element => {
        element.style.setProperty('opacity', '0', 'important')
      })
    }
  })
  const ctx = result.getContext('2d')!
  ctx.resetTransform()
  ctx.fillStyle = '#17181c'
  const sx = result.width / width, sy = result.height / height
  for (const box of boxes) if (box.width && box.height)
    ctx.fillRect(Math.floor(box.left * sx) - 1, Math.floor(box.top * sy) - 1,
      Math.ceil(box.width * sx) + 3, Math.ceil(box.height * sy) + 3)
  return result
}

function raster(image: CanvasImageSource, width: number, height: number) {
  if (!width || !height) throw new Error('No image')
  const factor = scale(width, height, 1)
  const result = document.createElement('canvas')
  result.width = Math.max(1, Math.floor(width * factor))
  result.height = Math.max(1, Math.floor(height * factor))
  result.getContext('2d')!.drawImage(image, 0, 0, result.width, result.height)
  return result
}

export async function fromFile(file: File) {
  if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type) || file.size > 12_000_000)
    throw new Error('Choose a PNG, JPEG or WebP under 12 MB.')
  const image = await createImageBitmap(file)
  try { return raster(image, image.width, image.height) } finally { image.close() }
}

export async function fromScreen(signal: AbortSignal) {
  const stream = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: false })
  const stop = () => stream.getTracks().forEach(track => track.stop())
  let timeout: number | undefined
  try {
    signal.throwIfAborted()
    signal.addEventListener('abort', stop, { once: true })
    const video = document.createElement('video')
    video.srcObject = stream
    video.muted = true
    video.playsInline = true
    await Promise.race([
      video.play(),
      new Promise<never>((_, reject) => {
        timeout = window.setTimeout(() => reject(new Error('No frame available')), 8000)
      })
    ])
    signal.throwIfAborted()
    return raster(video, video.videoWidth, video.videoHeight)
  } finally {
    clearTimeout(timeout)
    stop()
    signal.removeEventListener('abort', stop)
  }
}
