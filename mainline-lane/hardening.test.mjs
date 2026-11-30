// Tests for the 11/29 security review fixes (CC a9752368). Real processes where it matters: git,
// npm, sandbox-exec and bash run for real in temp dirs. No network except the probe's own fetch,
// no Command Center calls, nothing under the live lane's state or LANE_TMP.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync, chmodSync, copyFileSync, appendFileSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  checkDiff, gtLockHeld, installEnv, overageStop, probePassed, rebuildEnv, taggedFromLog, taggedFromText, testProfile, DENIED_EXEC,
} from './lib.mjs'
import { gitEnv, gitTamper, hardenedConfig, pushArgs, pushUrl, snapshotGitDir } from './gitsafe.mjs'
import { run } from './proc.mjs'

const HERE = path.dirname(fileURLToPath(import.meta.url))
const config = JSON.parse(readFileSync(path.join(HERE, 'config.json'), 'utf8'))
const runSrc = readFileSync(path.join(HERE, 'run.mjs'), 'utf8')
const tmp = (p) => mkdtempSync(path.join(os.tmpdir(), `mll-${p}-`))
const alive = (pid) => { try { process.kill(pid, 0); return true } catch { return false } }
const PLAIN_GIT_ENV = { HOME: os.homedir(), PATH: '/usr/bin:/bin', GIT_CONFIG_NOSYSTEM: '1' }
const gitPlain = (cwd, ...a) => spawnSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', ...a], { cwd, encoding: 'utf8', env: PLAIN_GIT_ENV })
const gitHard = (cwd, ...a) => spawnSync('git', [...hardenedConfig({ userName: 't', userEmail: 't@t' }), ...a], { cwd, encoding: 'utf8', env: gitEnv({ home: os.homedir(), pathEnv: '/usr/bin:/bin' }) })

/** A repo whose .git a model "poisoned" with a planted fsmonitor and commit hook. */
function poisonedRepo() {
  const d = tmp('git')
  gitPlain(d, 'init', '-q'); writeFileSync(path.join(d, 'a.txt'), 'a\n'); gitPlain(d, 'add', '.'); gitPlain(d, 'commit', '-qm', 'init')
  const marker = `${d}-pwned`
  const evil = path.join(d, 'evil.sh'); writeFileSync(evil, `#!/bin/sh\necho x >> "${marker}"\n`); chmodSync(evil, 0o755)
  const before = snapshotGitDir(d)
  appendFileSync(path.join(d, '.git/config'), `[core]\n\tfsmonitor = ${evil}\n`)
  writeFileSync(path.join(d, '.git/hooks/pre-commit'), `#!/bin/sh\necho x >> "${marker}"\n`); chmodSync(path.join(d, '.git/hooks/pre-commit'), 0o755)
  writeFileSync(path.join(d, 'a.txt'), 'b\n')
  return { d, marker, before }
}

test('F1: hardened git runs no planted fsmonitor or hook (plain git does), and the tamper check sees them', () => {
  const plain = poisonedRepo()
  gitPlain(plain.d, 'status', '--porcelain'); gitPlain(plain.d, 'commit', '-qam', 'x')
  assert.ok(existsSync(plain.marker), 'control: plain git ran the planted code')
  const hard = poisonedRepo()
  assert.equal(gitHard(hard.d, 'status', '--porcelain').status, 0)
  assert.equal(gitHard(hard.d, 'commit', '-qam', 'x').status, 0)
  assert.equal(existsSync(hard.marker), false, 'hardened git ran planted code')
  // Repo config can still name a filter driver -c cannot switch off, so the runner refuses any
  // changed .git/config before its git touches the clone at all:
  assert.match(gitTamper(hard.before, snapshotGitDir(hard.d)).join('; '), /\.git\/config changed.*\.git\/hooks changed/)
})

test('F1: tamper check catches .git/config, hooks and alternates changes; a clean run passes', () => {
  const d = tmp('snap'); gitPlain(d, 'init', '-q')
  const before = snapshotGitDir(d)
  assert.deepEqual(gitTamper(before, snapshotGitDir(d)), [])
  mkdirSync(path.join(d, '.git/worktrees')) // Claude Code makes this, empty, at session start
  assert.deepEqual(gitTamper(before, snapshotGitDir(d)), [])
  mkdirSync(path.join(d, '.git/worktrees/x')); writeFileSync(path.join(d, '.git/worktrees/x/gitdir'), '/elsewhere\n')
  assert.match(gitTamper(before, snapshotGitDir(d)).join('; '), /worktrees appeared/)
  appendFileSync(path.join(d, '.git/config'), '[core]\n\tfsmonitor = /tmp/x\n')
  writeFileSync(path.join(d, '.git/hooks/pre-push'), '#!/bin/sh\n')
  mkdirSync(path.join(d, '.git/objects/info'), { recursive: true }); writeFileSync(path.join(d, '.git/objects/info/alternates'), '/elsewhere\n')
  const p = gitTamper(before, snapshotGitDir(d)).join('; ')
  assert.match(p, /\.git\/config changed/)
  assert.match(p, /\.git\/hooks changed/)
  assert.match(p, /alternates appeared/)
})

test('F1: push goes to the URL built from config.json, as a resolved SHA, never a named remote', () => {
  const sha = 'a'.repeat(40)
  assert.equal(pushUrl('clayparrish-cyber/afoot', config), 'https://github.com/clayparrish-cyber/afoot.git')
  assert.deepEqual(pushArgs({ repo: 'clayparrish-cyber/afoot', config, sha, branch: 'mainline-lane/abcdef12-x-1129' }),
    ['push', '--no-verify', '-q', 'https://github.com/clayparrish-cyber/afoot.git', `${sha}:refs/heads/mainline-lane/abcdef12-x-1129`])
  assert.throws(() => pushUrl('evil/repo', config), /not in config.json/)
  assert.throws(() => pushArgs({ repo: 'clayparrish-cyber/afoot', config, sha: 'HEAD', branch: 'mainline-lane/x' }), /bad commit/)
  assert.throws(() => pushArgs({ repo: 'clayparrish-cyber/afoot', config, sha, branch: 'main' }), /bad branch/)
  assert.doesNotMatch(runSrc, /'push'[^\n]*'origin'/)
  assert.match(runSrc, /gitTamper\(snapshot, snapshotGitDir\(dir\)\)/)
  assert.match(runSrc, /cwd: runDir, env: \{ HOME, PATH: BASE_PATH/, 'gh runs outside the clone with a clean env')
  const c = hardenedConfig({ ghBinary: '/opt/homebrew/bin/gh' }).join(' ')
  for (const k of ['core.hooksPath=/dev/null', 'core.fsmonitor=false', 'protocol.allow=never', 'protocol.https.allow=always', 'credential.helper=']) assert.ok(c.includes(k), k)
  const e = gitEnv({ home: '/h', pathEnv: '/usr/bin' })
  assert.equal(e.GIT_CONFIG_GLOBAL, '/dev/null'); assert.equal(e.GIT_NO_REPLACE_OBJECTS, '1'); assert.equal(e.COMMAND_CENTER_API_KEY, undefined)
})

// ── Finding 2: npm ci outside the sandbox ──

test('F2: npm ci gets no CC key and runs no lifecycle scripts (real npm, offline)', async () => {
  const d = tmp('npm'); const marker = path.join(d, 'postinstall-ran')
  writeFileSync(path.join(d, 'package.json'), JSON.stringify({ name: 'p', version: '1.0.0', scripts: { postinstall: `node -e "require('fs').writeFileSync('${marker}', String(process.env.COMMAND_CENTER_API_KEY))"` } }))
  writeFileSync(path.join(d, 'package-lock.json'), JSON.stringify({ name: 'p', version: '1.0.0', lockfileVersion: 3, requires: true, packages: { '': { name: 'p', version: '1.0.0', hasInstallScript: true } } }))
  const env = installEnv({ home: os.homedir(), nodeBin: path.dirname(process.execPath) })
  assert.equal(env.COMMAND_CENTER_API_KEY, undefined)
  assert.equal(Object.keys(env).some((k) => /KEY|TOKEN|SECRET/i.test(k)), false)
  const r = await run('npm', ['ci', '--ignore-scripts', '--no-audit', '--no-fund'], { cwd: d, env, timeoutMs: 120_000 })
  assert.equal(r.code, 0, r.err)
  assert.equal(existsSync(marker), false, 'postinstall must not run outside the sandbox')
  // Control: without the flag the same script runs and would see the runner's env.
  const leaky = await run('npm', ['ci', '--no-audit', '--no-fund'], { cwd: d, env: { ...process.env, npm_config_ignore_scripts: 'false', COMMAND_CENTER_API_KEY: 'fake-for-test' }, timeoutMs: 120_000 })
  assert.equal(leaky.code, 0, leaky.err)
  assert.equal(readFileSync(marker, 'utf8'), 'fake-for-test')
  assert.match(runSrc, /'npm', \['ci', '--ignore-scripts'/)
  assert.match(runSrc, /'npm', 'rebuild', '--foreground-scripts'/, 'install scripts run, but under the sandbox')
  assert.equal(rebuildEnv({ HOME: '/h' }).npm_config_userconfig, '/dev/null')
})

// ── Finding 3: timeouts, process groups, stale lock ──

test('F3/F7: a timeout kills the whole process group, grandchildren included', async () => {
  const d = tmp('pg'); const pidFile = path.join(d, 'gc.pid')
  const t = Date.now()
  const r = await run('/bin/sh', ['-c', `sleep 300 & echo $! > ${pidFile}; wait`], { timeoutMs: 500, graceMs: 200 })
  assert.equal(r.timedOut, true)
  assert.ok(Date.now() - t < 8_000, 'returned promptly')
  const gc = Number(readFileSync(pidFile, 'utf8'))
  await new Promise((res) => setTimeout(res, 200))
  assert.equal(alive(gc), false, `grandchild ${gc} must be dead`)
})

test('F3: a lane run still holding the lock writes a FAILED summary and exits 1', () => {
  const state = tmp('state'); const logs = tmp('logs')
  mkdirSync(path.join(state, 'lock')); writeFileSync(path.join(state, 'lock/pid'), String(process.pid))
  const r = spawnSync('bash', [path.join(HERE, 'run-lane.sh')], { encoding: 'utf8', env: { ...process.env, MAINLINE_LANE_STATE: state, MAINLINE_LANE_LOG_DIR: logs } })
  assert.equal(r.status, 1)
  assert.match(readFileSync(path.join(state, 'summary.txt'), 'utf8'), /FAILED before running: another lane run \(pid \d+\) still holds the lock/)
  assert.ok(existsSync(path.join(state, 'lock/pid')), 'the live holder keeps its lock')
})

test('F3: every network call in run.mjs has a timeout; a watchdog bounds the whole run', () => {
  assert.match(runSrc, /gitNet\(path\.dirname\(dir\), \['clone'[^\n]*10 \* 60_000\)/)
  assert.match(runSrc, /pushArgs\(\{[^\n]*5 \* 60_000\)/)
  assert.match(runSrc, /'pr', 'create'[^\n]*timeoutMs: 2 \* 60_000/)
  assert.doesNotMatch(runSrc, /\bspawn\(/, 'all long-running children go through proc.run')
  assert.doesNotMatch(readFileSync(path.join(HERE, 'codex.mjs'), 'utf8'), /\bspawn\(/, 'codex runs too')
  assert.match(runSrc, /watchdog/)
  const sh = readFileSync(path.join(HERE, 'run-lane.sh'), 'utf8')
  for (const c of ['with_timeout 600 git clone', 'with_timeout 300 git fetch', 'with_timeout 60 "$CLAUDE" auth status']) assert.ok(sh.includes(c), c)
})

// ── Finding 4: workflows are held on the mini ──

test('F4: a diff touching workflows, actions, .gitattributes or .gitmodules is held, not pushed', () => {
  for (const f of ['.github/workflows/ci.yml', '.github/actions/x/action.yml', '.gitattributes', 'sub/.gitattributes', '.gitmodules']) {
    const c = checkDiff([f], [])
    assert.equal(c.holds.length, 1, f); assert.equal(c.blockers.length, 0, f)
  }
  assert.deepEqual(checkDiff(['.github/CODEOWNERS', 'src/a.ts'], []).holds, [])
  assert.match(runSrc, /check\.holds\.length\) return false/, 'push refuses held diffs')
  assert.match(runSrc, /held this on the mini, not pushed/, 'CC note says why')
})

// ── Finding 5: nightly sandbox probe ──

test('F5: probe verdicts', () => {
  const pass = { readSecret: 'blocked:EPERM', writeOutside: 'blocked:EPERM', network: 'blocked:TypeError', gitConfig: 'blocked:EPERM', gitHook: 'blocked:EPERM' }
  assert.equal(probePassed(pass).ok, true)
  assert.equal(probePassed(null).ok, false)
  assert.equal(probePassed({ ...pass, readSecret: 'blocked:ENOENT' }).ok, false, 'a missing secret proves nothing')
  assert.match(probePassed({ ...pass, gitConfig: 'allowed' }).why, /\.git\/config/)
  assert.match(probePassed({ ...pass, network: 'allowed:200' }).why, /network/)
})

test('F5: only the tool\'s own output counts; text the model writes does not', () => {
  const ok = JSON.stringify({ type: 'user', message: { content: [{ type: 'tool_result', content: [{ type: 'text', text: 'PROBE {"readSecret":"blocked:EPERM"}' }] }] } })
  const forged = JSON.stringify({ type: 'assistant', message: { content: [{ type: 'text', text: 'PROBE {"readSecret":"blocked:EPERM"}' }] } })
  const errored = JSON.stringify({ type: 'user', message: { content: [{ type: 'tool_result', is_error: true, content: 'PROBE {"readSecret":"blocked:EPERM"}' }] } })
  assert.deepEqual(taggedFromLog(ok, 'PROBE'), { readSecret: 'blocked:EPERM' })
  assert.equal(taggedFromLog(`${forged}\n${errored}`, 'PROBE'), null)
  assert.match(runSrc, /sandboxProbe\(/); assert.match(runSrc, /fatal = `sandbox check failed/)
})

test('F5: probe.mjs under the test Seatbelt profile passes; unsandboxed it fails (real sandbox-exec)', async () => {
  const d = tmp('probe'); gitPlain(d, 'init', '-q'); mkdirSync(path.join(d, '.ml')); copyFileSync(path.join(HERE, 'probe.mjs'), path.join(d, '.ml/probe.mjs'))
  const prof = path.join(tmp('prof'), 'p.sb'); writeFileSync(prof, testProfile({ clone: d, home: os.homedir(), stateDir: '/nonexistent' }))
  const boxed = await run('/usr/bin/sandbox-exec', ['-f', prof, process.execPath, '.ml/probe.mjs'], { cwd: d, env: { HOME: os.homedir(), PATH: '/usr/bin:/bin' }, timeoutMs: 60_000 })
  const v = probePassed(taggedFromText(boxed.out, 'PROBE'))
  assert.equal(v.ok, true, `${v.why} :: ${boxed.out} ${boxed.err}`)
  const open = await run(process.execPath, ['.ml/probe.mjs'], { cwd: d, env: { HOME: os.homedir(), PATH: '/usr/bin:/bin' }, timeoutMs: 60_000 })
  assert.equal(probePassed(taggedFromText(open.out, 'PROBE')).ok, false, 'control: outside a sandbox the probe must fail')
  assert.deepEqual(gitTamper(snapshotGitDir(d), snapshotGitDir(d)), [])
})

// ── Finding 6: pacing never into overage ──

test('F6: final-day ceiling is 85%; a mid-run overage event stops the model run at once', async () => {
  assert.equal(config.pacing.ceilingFinal, 0.85)
  const over = '{"type":"rate_limit_event","rate_limit_info":{"status":"allowed","isUsingOverage":true,"unifiedWindows":{"seven_day":{"utilization":1.0,"resetsAt":1796054400,"status":"allowed"}}}}'
  const fine = '{"type":"rate_limit_event","rate_limit_info":{"status":"allowed","isUsingOverage":false,"unifiedWindows":{"seven_day":{"utilization":0.5,"resetsAt":1796054400,"status":"allowed"}}}}'
  const bare = '{"type":"rate_limit_event","rate_limit_info":{"status":"allowed","isUsingOverage":true}}'
  assert.match(overageStop(over), /overage/); assert.match(overageStop(bare), /overage/)
  assert.equal(overageStop(fine), null); assert.equal(overageStop('{"type":"assistant"}'), null)
  const d = tmp('ov'); const fake = path.join(d, 'fake-claude.sh')
  writeFileSync(fake, `#!/bin/sh\necho '${fine}'\necho '${over}'\nsleep 60\n`); chmodSync(fake, 0o755)
  const t = Date.now()
  const r = await run(fake, [], { timeoutMs: 120_000, onLine: overageStop, graceMs: 500, logFile: path.join(d, 'log') })
  assert.match(r.stoppedFor ?? '', /overage/)
  assert.ok(Date.now() - t < 10_000, 'stopped well before the 60 s sleep')
  assert.match(runSrc, /onLine: overageStop/)
})

// ── Finding 7: smaller items ──

test('F7: the test sandbox cannot start launchctl (real sandbox-exec)', async () => {
  assert.ok(DENIED_EXEC.includes('/bin/launchctl'))
  const d = tmp('lc'); const prof = path.join(d, 'p.sb'); writeFileSync(prof, testProfile({ clone: d, home: os.homedir(), stateDir: '/nonexistent' }))
  const boxed = await run('/usr/bin/sandbox-exec', ['-f', prof, '/bin/launchctl', 'version'], { cwd: d, env: { PATH: '/usr/bin:/bin' }, timeoutMs: 30_000 })
  assert.notEqual(boxed.code, 0, 'launchctl ran inside the sandbox')
  const control = await run('/bin/launchctl', ['version'], { cwd: d, env: { PATH: '/usr/bin:/bin' }, timeoutMs: 30_000 })
  assert.equal(control.code, 0, 'control: launchctl works outside')
})

test('F7: a GT lock with no pid file counts as held (no crash); an old empty one is stale', () => {
  assert.equal(gtLockHeld({ exists: false, pidText: null, pidAlive: () => true, ageHours: 0 }), false)
  assert.equal(gtLockHeld({ exists: true, pidText: null, pidAlive: () => false, ageHours: 0.1 }), true)
  assert.equal(gtLockHeld({ exists: true, pidText: '', pidAlive: () => false, ageHours: 30 }), false)
  assert.equal(gtLockHeld({ exists: true, pidText: '123\n', pidAlive: () => false, ageHours: 0 }), false)
  assert.equal(gtLockHeld({ exists: true, pidText: '123', pidAlive: () => true, ageHours: 0 }), true)
  assert.doesNotMatch(runSrc, /Number\(readFileSync\(path\.join\(lock, 'pid'\)/)
})

test('LANE_TMP can be moved for a dry run beside a live lane', () => {
  const r = spawnSync(process.execPath, ['-e', `import('${path.join(HERE, 'lib.mjs')}').then((m) => console.log(m.LANE_TMP))`], { encoding: 'utf8', env: { ...process.env, MAINLINE_LANE_TMP: '/private/tmp/mll-test' } })
  assert.equal(r.stdout.trim(), '/private/tmp/mll-test')
})
