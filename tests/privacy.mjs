import { test } from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync, spawnSync } from 'node:child_process'
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs'
import { resolve, join } from 'node:path'
import { tmpdir } from 'node:os'

test('reject personal identities, message trailers, staged addresses and unsafe ancestors', t => {
  const cwd = mkdtempSync(join(tmpdir(), 'bugpencil-privacy-'))
  t.after(() => rmSync(cwd, { recursive:true, force:true }))
  const env = { ...process.env }
  for (const key in env) if (key.startsWith('GIT_')) delete env[key]
  const git = (...args) => execFileSync('git',args,{cwd,env,encoding:'utf8'}).trim()
  const check = (args, overrides = {}, input = '') => {
    const result = spawnSync(process.execPath, [resolve('scripts/privacy.mjs'), ...args], {
      cwd, env:{...env,...overrides}, input, encoding:'utf8'
    })
    assert.ok(!result.stderr.includes(privateAddress))
    return result.status
  }
  const privateAddress = ['test','example.org'].join('@')
  git('init','-q','-b','fixture')
  git('config','user.name','Fixture')
  git('config','user.email',['1+fixture','users.noreply.github.com'].join('@'))
  git('config','core.hooksPath','disabled-hooks')
  git('config','commit.gpgsign','false')
  assert.equal(check(['staged']),0)
  assert.equal(check(['staged'],{GIT_AUTHOR_EMAIL:privateAddress}),1)
  assert.equal(check(['staged'],{GIT_COMMITTER_EMAIL:privateAddress}),1)
  const file = join(cwd,'example.txt')
  writeFileSync(file,'Co-authored-by: Fixture <' + privateAddress + '>')
  assert.equal(check(['message',file]),1)
  git('add','example.txt')
  assert.equal(check(['staged']),1)
  git('commit','-qm','unsafe fixture')
  writeFileSync(file,'clean')
  git('add','example.txt')
  git('commit','-qm','clean fixture')
  assert.equal(check(['staged']),0)
  assert.equal(check(['push'],{},'HEAD ' + git('rev-parse','HEAD') + ' refs/heads/fixture ' + '0'.repeat(40) + '\n'),1)
})
