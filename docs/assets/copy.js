for (const pre of document.querySelectorAll('pre:has(code)')) {
  const button = document.createElement('button')
  button.textContent = 'Copy'
  button.onclick = async () => {
    const code = pre.querySelector('code')
    try {
      await navigator.clipboard.writeText(code.textContent.trim())
      button.textContent = 'Copied!'
    } catch {
      const range = document.createRange()
      range.selectNodeContents(code)
      getSelection().removeAllRanges()
      getSelection().addRange(range)
      button.textContent = 'Use Ctrl/Cmd+C'
    }
    setTimeout(() => button.textContent = 'Copy', 2000)
  }
  pre.append(button)
}
