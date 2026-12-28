import { previewLauncher } from './index.js'

const form = document.querySelector('form')
const preview = document.querySelector('#preview')
const desktop = document.querySelector('#desktop')
const phone = document.querySelector('#phone')
const escape = value => String(value).replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
function render() {
  const { phonePosition, phoneVariant, ...options } = Object.fromEntries(new FormData(form))
  options.shadow = form.elements.shadow.checked
  for (const key of ['offset', 'radius']) {
    options[key] = Number(options[key])
    document.querySelector('output[for=' + key + ']').value = options[key] + ' px'
  }
  const mobile = { position: phonePosition, variant: phoneVariant, offset: phoneVariant === 'tab' ? 0 : 8 }
  const small = phone.ariaPressed === 'true'
  preview.classList.toggle('small', small)
  preview.replaceChildren(previewLauncher(small ? { ...options, ...mobile } : options))
  const attrs = Object.entries({endpoint: '/api/bug-reports', ...options, mobile: JSON.stringify(mobile)})
    .map(([key, value]) => 'data-' + key.replace('textColor','text-color') + '="' + escape(value) + '"')
  document.querySelector('pre code').textContent = '<script defer src="/bugpencil.js"\n  ' + attrs.join('\n  ') + '></script>'
}
function select(small) {
  phone.ariaPressed = String(small)
  desktop.ariaPressed = String(!small)
  render()
}
phone.onclick = () => select(true)
desktop.onclick = () => select(false)
form.oninput = event => select(event.target.name.startsWith('phone') ||
  (phone.ariaPressed === 'true' && !['position','variant','offset'].includes(event.target.name)))
form.onreset = () => requestAnimationFrame(() => select(false))
form.onsubmit = event => event.preventDefault()
render()
