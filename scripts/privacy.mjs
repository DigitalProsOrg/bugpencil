import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'

const run = (tool, ...args) => execFileSync(tool, args, {
  encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 32 * 1024 * 1024,
  env: { ...process.env, GIT_NO_REPLACE_OBJECTS: '1' }
})
const git = (...args) => run('git', ...args)
const safe = /^(?:[a-z0-9+_.\[\]-]+@users\.noreply\.github\.com|noreply@github\.com)$/i
function stop(reason) {
  console.error('Privacy check blocked this operation. ' + reason)
  process.exit(1)
}
function checkEmail(value) {
  if (!safe.test(value)) stop('Use a GitHub no-reply address for both author and committer.')
}
function inspect(value) {
  const addresses = value.match(/[\w.+%\[\]-]+@[\w.-]+\.[a-z]{2,}/gi) || []
  if (addresses.some(address => !safe.test(address))) stop('Review email addresses in the proposed content.')
  if (/(?:gh[pousr]_|github_pat_|sk-(?:proj-)?)[\w-]{20,}|AKIA[A-Z0-9]{16}|-----BEGIN [A-Z ]*PRIVATE KEY-----|https?:\/\/[^\s/]+:[^\s/]+@|\/(Users|home)\/[^/\s]+\//.test(value))
    stop('Review potential credentials or local paths in the proposed content.')
}
const seen = new Set()
function snapshot(tree) {
  for (const entry of git('ls-tree','-rz',tree).split('\0').filter(Boolean)) {
    const [meta, ...parts] = entry.split('\t')
    const [mode, type, sha] = meta.split(' ')
    const path = parts.join('\t')
    inspect(path)
    if (type !== 'blob' || mode === '120000' || /(^|\/)\.env($|\.)|\.(pem|p12|key)$/i.test(path))
      stop('Review sensitive paths, links or submodules.')
    if (seen.has(sha)) continue
    seen.add(sha)
    const content = git('cat-file','blob',sha)
    if (content.includes('\0')) stop('Review binary attachments separately before publication.')
    inspect(content)
  }
}
function history(tip) {
  if (git('cat-file','-t',tip).trim() !== 'commit') stop('Only commit references can be published.')
  if (git('rev-parse','--is-shallow-repository').trim() === 'true') stop('Use a complete checkout to verify history.')
  for (const sha of git('rev-list',tip).trim().split('\n')) {
    const raw = git('cat-file','commit',sha)
    for (const key of ['author','committer']) {
      const line = raw.split('\n').find(line => line.startsWith(key + ' '))
      checkEmail(line?.match(/<([^<>]+)>/)?.[1] || '')
    }
    inspect(raw)
    snapshot(sha)
  }
}
function checkIdentity() {
  for (const role of ['AUTHOR', 'COMMITTER']) checkEmail(git('var','GIT_' + role + '_IDENT').match(/<([^<>]+)>/)?.[1] || '')
}
const mode = process.argv[2]
try {
  if (mode === 'setup') {
    const {id,login} = JSON.parse(run('gh','api','user','--jq','{id,login}'))
    const address = id + '+' + login + '@users.noreply.github.com'
    checkEmail(address)
    git('config','--local','user.email',address)
    git('config','--local','core.hooksPath','.githooks')
    checkIdentity()
  } else if (mode === 'message') {
    inspect(readFileSync(process.argv[3],'utf8'))
  } else if (mode === 'push') {
    for (const line of readFileSync(0,'utf8').trim().split('\n').filter(Boolean)) {
      const [,sha,ref] = line.split(' ')
      inspect(ref)
      if (!/^0+$/.test(sha)) history(sha)
    }
  } else if (mode === 'staged' || mode === 'check') {
    checkIdentity()
    snapshot(git('write-tree').trim())
    if (mode === 'check') history('HEAD')
  } else stop('Unknown mode.')
  console.log('Privacy check passed.')
} catch {
  stop('Could not complete verification. Check the Git checkout and local identity. Setup also requires an authenticated GitHub CLI.')
}
