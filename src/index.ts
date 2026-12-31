import { createElement as icon, Pencil, X, ArrowRight, ArrowLeft, Undo2, Redo2, Trash2,
  ImagePlus, ImageOff, Monitor, Check, Send, ShieldCheck } from 'lucide'
import { capture, fromFile, fromScreen, privateElements } from './capture'
import { monitor } from './diagnostics'
import { deliver, destination } from './delivery'
import { Editor, tools } from './editor'
import type { Options, Report, Diagnostics, Category } from './types'
import styles from './widget.css'
import { installLauncher } from './launcher'
export { previewLauncher } from './launcher'
export type { Appearance, Options, Report, Diagnostics, Category } from './types'

function button(label: string, symbol: typeof Pencil, action: () => void, show = false) {
  const control = document.createElement('button')
  control.type = 'button'
  control.title = label
  control.ariaLabel = label
  control.append(icon(symbol, { 'aria-hidden': 'true' }))
  if (show) control.append(label)
  control.onclick = action
  return control
}

const template = `
<style>${styles}</style>
<dialog aria-label="Report a bug">
  <div class="capture" role="status">Freezing the page…</div>
  <div class="workspace" hidden>
    <div class="dock">
      <div class="bar tools" role="group" aria-label="Drawing tools"></div>
      <div class="bar colors" role="group" aria-label="Drawing colors"></div>
      <div class="bar actions"></div>
    </div>
    <div class="stage"></div>
  </div>
  <form hidden>
    <header tabindex="-1"><strong>Report a bug</strong></header>
    <div class="contents">
      <div class="note" role="status"></div>
      <div class="attachment" hidden><img alt="Final annotated screenshot"><div></div></div>
      <label>Title <small>Optional</small><input class="title" maxlength="160" placeholder="Short summary" autocomplete="off"></label>
      <label>Description<textarea required maxlength="3000" rows="5" placeholder="What went wrong? Include steps to reproduce."></textarea></label>
      <label>What did you expect? <small>Optional</small><textarea maxlength="2000" rows="2"></textarea></label>
      <div class="sources"></div>
      <small>Paste an image or choose a file. Check for private data before sharing.</small>
      <div class="checks" hidden>
        <fieldset><legend>Include in this report</legend></fieldset>
        <details class="review"><summary>Review exact JSON</summary><pre></pre></details>
        <small class="destination"></small>
      </div>
    </div>
    <footer><div role="alert"></div><button class="primary" type="submit"></button></footer>
  </form>
  <section hidden><h2></h2><p></p><button type="button" class="primary">Done</button></section>
  <input class="file" type="file" accept="image/png,image/jpeg,image/webp" hidden>
</dialog>`

/** Install one instance per document. Call refresh after an SPA navigation or identity change. */
export function mount(config: Options) {
  if (document.querySelector('bug-pencil')) throw new Error('BugPencil is already mounted')
  const options = { ...config, endpoint: destination(config.endpoint) }
  const mask = privateElements + (options.mask ? ',' + options.mask : '')
  document.querySelector(mask) // Validate the site-provided selector before installing any listeners.
  if (!customElements.get('bug-pencil')) customElements.define('bug-pencil', class extends HTMLElement {})
  const host = document.createElement('bug-pencil')
  host.setAttribute('data-html2canvas-ignore', '')
  const root = host.attachShadow({ mode: 'open' })
  root.innerHTML = template
  const get = <T extends HTMLElement = HTMLElement>(query: string) => root.querySelector<T>(query)!
  const dialog = get<HTMLDialogElement>('dialog')
  const workspace = get('.workspace'), spinner = get('.capture'), done = get('section')
  const form = get<HTMLFormElement>('form'), file = get<HTMLInputElement>('.file')
  const title = get<HTMLInputElement>('.title')
  const actual = get<HTMLTextAreaElement>('textarea'), expected = get<HTMLTextAreaElement>('textarea[rows="2"]')
  const checks = get('.checks')
  const send = get<HTMLButtonElement>('[type=submit]')
  const error = get('[role=alert]'), fields = get('fieldset'), detail = get('pre')
  const preview = get<HTMLImageElement>('img'), note = get('.note'), stage = get('.stage')
  if (options.avoid) document.querySelector(options.avoid)
  const diagnostics = monitor(options, host, mask)
  const launcher = document.createElement('button')
  launcher.type = 'button'
  launcher.onclick = open
  root.append(launcher)
  const disposeLauncher = installLauncher(launcher, host, options)
  const close = button('Close', X, cancel)
  close.className = 'close'
  dialog.append(close)
  dialog.oncancel = e => { e.preventDefault(); cancel() }
  get('section button').onclick = reset
  let controller: AbortController | undefined
  let editor: Editor | undefined
  let image: Blob | undefined
  let data: Diagnostics = {}
  let sending = false, dirty = false
  let id = '', createdAt = ''
  let previousOverflow = ''
  let imageVersion = 0
  const include = new Map<Category, HTMLInputElement>()

  type View = 'loading' | 'compose' | 'review' | 'done'
  let view: View = 'loading'

  function show(next: View) {
    view = next
    const editing = view === 'compose'
    workspace.hidden = !editing || !editor
    spinner.hidden = view !== 'loading'
    done.hidden = view !== 'done'
    form.hidden = !editing && view !== 'review'
    checks.hidden = view !== 'review'
    get('.attachment').hidden = checks.hidden || !image
    get('header strong').textContent = editing ? 'Report a bug' : 'Review report'
    if (editing) send.replaceChildren('Review report', icon(ArrowRight))
    else if (view === 'review') setSendLabel()
    close.hidden = view === 'done'
    dialog.classList.toggle('editing', !workspace.hidden)
    dialog.scrollTop = get('.contents').scrollTop = 0
    if (!workspace.hidden) get('.tools button').focus({ preventScroll: true })
    else if (!form.hidden) get('header').focus({ preventScroll: true })
    if (view === 'done') get('section button').focus()
  }
  function clearImage() {
    if (preview.hasAttribute('src')) URL.revokeObjectURL(preview.src)
    preview.removeAttribute('src')
    image = undefined
    get('.attachment').hidden = true
  }
  function reset() {
    dialog.classList.remove('native')
    if (controller) {
      controller.abort()
      controller = undefined
      document.documentElement.style.overflow = previousOverflow
    }
    imageVersion++
    dialog.close()
    form.reset()
    form.inert = sending = dirty = false
    actual.setCustomValidity('')
    note.textContent = detail.textContent = error.textContent = ''
    fields.querySelectorAll('label').forEach(el => el.remove())
    include.clear()
    get<HTMLDetailsElement>('.review').open = false
    get('.contents').scrollTop = 0
    data = {}
    clearImage()
    editor = undefined
    stage.replaceChildren()
    file.value = ''
    diagnostics.pause(false)
    launcher.hidden = !!diagnostics.excluded()
    close.disabled = false
    if (host.isConnected && !launcher.hidden) launcher.focus({ preventScroll: true })
  }
  function cancel() {
    if (!sending && (!done.hidden || !dirty || confirm('Discard this report and its screenshot?'))) reset()
  }
  function open() {
    if (controller || diagnostics.excluded()) return
    id = crypto.randomUUID?.() ?? Array.from(crypto.getRandomValues(new Uint8Array(16)),
      byte => byte.toString(16).padStart(2, '0')).join('')
    controller = new AbortController()
    createdAt = new Date().toISOString()
    diagnostics.pause(true)
    data = diagnostics.snapshot()
    for (const category of Object.keys(data) as Category[]) {
      const label = document.createElement('label')
      const input = document.createElement('input')
      input.type = 'checkbox'
      input.defaultChecked = true
      include.set(category, input)
      label.append(input, category)
      fields.append(label)
    }
    fields.hidden = !include.size
    previousOverflow = document.documentElement.style.overflow
    launcher.hidden = true
    show('loading')
    dialog.showModal()
    const signal = controller.signal
    const captureAbort = new AbortController()
    const timeout = window.setTimeout(() => captureAbort.abort(), 10000)
    signal.addEventListener('abort', () => captureAbort.abort(), { once: true })
    void load(capture(mask, captureAbort.signal), 'Page capture unavailable. Add an image or continue without one.')
      .finally(() => clearTimeout(timeout))
    document.documentElement.style.overflow = 'hidden'
    document.addEventListener('paste', e => {
      const pasted = e.clipboardData?.files[0]
      if (pasted && !sending && !form.hidden) {
        e.preventDefault()
        if (!canReplace()) return
        void load(fromFile(pasted), 'Use PNG, JPEG or WebP under 12 MB.', true)
      }
    }, { signal })
  }
  async function load(source: Promise<HTMLCanvasElement>, failure: string, manual = false) {
    const version = ++imageVersion
    spinner.textContent = manual ? 'Opening image…' : 'Freezing the page…'
    show('loading')
    error.textContent = ''
    try {
      const bitmap = await source
      if (version !== imageVersion) return
      const canvas = document.createElement('canvas')
      canvas.setAttribute('aria-label', 'Draw on the frozen screenshot')
      canvas.tabIndex = 0
      editor = new Editor(canvas, bitmap, () => { dirty = true; syncTools() })
      clearImage()
      stage.replaceChildren(canvas)
      if (manual) {
        note.textContent = 'Manual images are unmasked. Black out any private data.'
        dirty = true
      }
      syncTools()
      show('compose')
    } catch {
      if (version !== imageVersion) return
      error.textContent = failure
      if (image) review()
      else show('compose')
    } finally { if (version === imageVersion) dialog.classList.remove('native') }
  }
  async function prepareReview() {
    error.textContent = ''
    if (!editor) return review()
    const version = ++imageVersion
    const current = editor
    spinner.textContent = 'Preparing screenshot…'
    show('loading')
    try {
      const blob = await current.flatten()
      if (version !== imageVersion) return
      clearImage()
      image = blob
      preview.src = URL.createObjectURL(blob)
      review()
    } catch {
      if (version !== imageVersion) return
      error.textContent = 'Could not prepare the screenshot. Try again or remove the image.'
      show('compose')
    }
  }
  function canReplace() {
    return !editor?.canUndo || confirm('Replace this image and its annotations?')
  }
  function dropImage() {
    if (editor?.canUndo && !confirm('Remove this image and its annotations?')) return
    dirty = true
    if (view === 'compose') error.textContent = ''
    note.textContent = ''
    imageVersion++
    clearImage()
    editor = undefined
    stage.replaceChildren()
    if (view === 'review') update()
    else show('compose')
  }
  function review() {
    show('review')
    update()
  }
  function report(): Report {
    const diagnostics: Diagnostics = {}
    for (const [category, input] of include) if (input.checked) diagnostics[category] = data[category]
    return {
      version: 1, id, createdAt, title: title.value.trim() || undefined, actual: actual.value.trim(),
      expected: expected.value.trim() || undefined, diagnostics,
      screenshot: image && editor ? { name: 'screenshot.png', width: editor.canvas.width,
        height: editor.canvas.height, bytes: image.size } : undefined
    }
  }
  function update() { detail.textContent = JSON.stringify(report(), null, 2) }
  function setSendLabel(retry = false) {
    send.replaceChildren(icon(options.preview ? ShieldCheck : Send),
      sending ? 'Sending…' : retry ? 'Retry' : options.preview ? 'Preview report' : 'Send report')
  }
  form.oninput = () => {
    actual.setCustomValidity('')
    dirty = true
    if (view === 'review') update()
  }
  form.onsubmit = async e => {
    e.preventDefault()
    if (sending || !controller || form.hidden) return
    if (!actual.value.trim()) {
      actual.setCustomValidity('Describe the problem.')
      actual.reportValidity()
      return
    }
    if (diagnostics.excluded()) { reset(); return }
    if (view === 'compose') return prepareReview()
    if (view !== 'review') return
    const session = controller
    sending = form.inert = close.disabled = true
    error.textContent = ''
    setSendLabel()
    try {
      await deliver(options, report(), image, session.signal)
      if (controller !== session) return
      get('h2').textContent = options.preview ? 'Preview ready' : 'Report received'
      get('section p').textContent = options.preview ? 'Nothing was sent. Inspect the local payload on the page.' : 'The receiver accepted your report.'
      diagnostics.clear()
      show('done')
    } catch (err) {
      if (controller !== session) return
      error.textContent = err instanceof Error ? err.message : 'Could not send. Please retry.'
    } finally {
      if (controller === session) {
        sending = form.inert = close.disabled = false
        setSendLabel(!!error.textContent)
      }
    }
  }

  const toolbar = get('.tools'), actions = get('.actions')
  const marks = Object.entries(tools).map(([name, symbol]) => {
    const control = button(name, symbol, () => {
      if (editor) editor.tool = name as keyof typeof tools
      syncTools()
    })
    toolbar.append(control)
    return control
  })
  const colors = ['#e12b36', '#00894e', '#1769ec'].map((color, i) => {
    const control = button(['Red', 'Green', 'Blue'][i], Check, () => {
      if (editor) editor.color = color
      syncTools()
    })
    control.className = 'swatch'
    control.style.setProperty('--color', color)
    get('.colors').append(control)
    return control
  })
  const undo = button('Undo', Undo2, () => editor?.undo())
  const redo = button('Redo', Redo2, () => editor?.redo())
  const clear = button('Clear', Trash2, () => editor?.clear())
  const remove = button('Remove image', ImageOff, dropImage)
  const caption = document.createElement('span')
  caption.textContent = 'Remove image'
  remove.append(caption)
  actions.append(undo, redo, clear, remove)
  function syncTools() {
    marks.forEach(control => control.ariaPressed = String(control.title === editor?.tool))
    colors.forEach(control => control.ariaPressed = String(control.style.getPropertyValue('--color') === editor?.color))
    clear.disabled = undo.disabled = !editor?.canUndo
    redo.disabled = !editor?.canRedo
  }
  dialog.onkeydown = e => {
    if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return
    if (!workspace.hidden && (e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') {
      e.preventDefault()
      if (e.shiftKey) editor?.redo()
      else editor?.undo()
    }
  }
  get('.attachment div').append(button('Edit', ArrowLeft, () => {
    clearImage()
    error.textContent = ''
    show('compose')
  }, true),
    button('Remove', Trash2, dropImage, true))
  get('.sources').append(button('Upload', ImagePlus, () => file.click(), true))
  file.onchange = () => {
    const selected = file.files?.[0]
    file.value = ''
    if (controller && !sending && !form.hidden && selected && canReplace()) void load(fromFile(selected), 'Use PNG, JPEG or WebP under 12 MB.', true)
  }
  if (typeof navigator.mediaDevices?.getDisplayMedia === 'function') get('.sources').append(button('Capture screen', Monitor, () => {
    if (!controller || !canReplace() || !confirm('Select a tab or window. This image will not be automatically masked. Review it carefully.')) return
    const pending = load(fromScreen(controller.signal), 'Capture cancelled or unavailable.', true)
    dialog.classList.add('native')
    void pending
  }, true))
  get('.destination').textContent = options.preview ? 'Local preview only. Nothing leaves this page.' : 'Send to ' + options.endpoint
  launcher.hidden = !!diagnostics.excluded()
  document.body.append(host)
  return {
    open,
    refresh() { diagnostics.clear(); if (controller) reset(); launcher.hidden = !!diagnostics.excluded() },
    destroy() { disposeLauncher(); diagnostics.stop(); if (controller) reset(); host.remove() }
  }
}
