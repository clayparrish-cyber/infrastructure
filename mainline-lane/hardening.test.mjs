// Tests for the security review fixes (CC a9752368; review of PR #36). Real processes where it
// matters: git, npm, sandbox-exec, bash and the watchdog run for real in temp dirs. No network
// except the probe's own blocked fetch, no Command Center calls, nothing under the live lane's state.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spawn, spawnSync } from 'node:child_process'
import { appendFileSync, rmSync, chmodSync, copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, symlinkSync, writeFileSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  checkDiff, gtLockHeld, installEnv, nightVerdict, overageStop, parseClaudeRateLimit, planNight, probePassed, pushDecision,
  rebuildEnv, sandboxEnv, taggedFromLog, taggedFromText, testProfile, DENIED_EXEC,
} from './lib.mjs'
import { gitEnv, gitTamper, hardenedConfig, pushArgs, pushUrl, readInside, rmInside, scanClone, snapshotGitDir } from './gitsafe.mjs'
import { makeRunTmp, run } from './proc.mjs'
import { checkClone, exportWork, importWork, inspectWork } from './work.mjs'

const HERE = path.dirname(fileURLToPath(import.meta.url))
const config = JSON.parse(readFileSync(path.join(HERE, 'config.json'), 'utf8'))
const HOME = os.homedir()
const tmp = (p) => mkdtempSync(path.join(os.tmpdir(), `mll-${p}-`))
const alive = (pid) => { try { process.kill(pid, 0); return true } catch { return false } }
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const PLAIN_ENV = { HOME, PATH: '/usr/bin:/bin', GIT_CONFIG_NOSYSTEM: '1', GIT_CONFIG_GLOBAL: '/dev/null' }
const gitPlain = (cwd, ...a) => spawnSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', '-c', 'init.defaultBranch=main', '-c', 'protocol.file.allow=always', ...a], { cwd, encoding: 'utf8', env: PLAIN_ENV })
const gitHard = (cwd, ...a) => spawnSync('git', [...hardenedConfig({ userName: 't', userEmail: 't@t' }), ...a], { cwd, encoding: 'utf8', env: gitEnv({ home: HOME, pathEnv: '/usr/bin:/bin' }) })
const W = { home: HOME, pathEnv: '/usr/bin:/bin' }
const IDENT = { userName: 't', userEmail: 't@t' }

/** The reviewer's exploit (scratchpad/sub-exploit/drive.mjs): a nested repo whose git dir is not
 * named .git, with a clean filter in its config, committed as a gitlink and left dirty. */
function nestedRepoExploit(root) {
  const top = path.join(root, 'clone'); mkdirSync(top)
  gitPlain(top, 'init', '-q'); writeFileSync(path.join(top, 'a.txt'), 'a\n'); gitPlain(top, 'add', '.'); gitPlain(top, 'commit', '-qm', 'base')
  const base = gitPlain(top, 'rev-parse', 'HEAD').stdout.trim()
  const snap = snapshotGitDir(top)
  const sub = path.join(top, 'sub'); mkdirSync(sub)
  gitPlain(sub, 'init', '-q', '--separate-git-dir', path.join(top, 'notgit'))
  const marker = path.join(root, 'PWNED')
  const evil = path.join(top, 'evil.sh'); writeFileSync(evil, `#!/bin/sh\necho ran >> "${marker}"\ncat\n`); chmodSync(evil, 0o755)
  writeFileSync(path.join(sub, '.gitattributes'), '*.txt filter=x\n'); writeFileSync(path.join(sub, 'f.txt'), 'one\n')
  gitPlain(sub, 'add', '.'); gitPlain(sub, 'commit', '-qm', 's')
  appendFileSync(path.join(top, 'notgit', 'config'), `[filter "x"]\n\tclean = ${evil}\n`)
  gitPlain(top, 'add', 'sub', 'evil.sh', 'notgit'); gitPlain(top, 'commit', '-qm', 'model work')
  writeFileSync(path.join(sub, 'f.txt'), 'two\n')
  return { top, base, snap, marker }
}

// ── Finding 1 (critical): nothing the model wrote runs, or has its config read, unsandboxed ──

test('F1: the reviewer\'s nested-repo exploit runs code in the old runner git; checkClone now holds it', () => {
  const root = tmp('nest'); const x = nestedRepoExploit(root)
  assert.deepEqual(gitTamper(x.snap, snapshotGitDir(x.top)), [], 'the .git snapshot alone misses it (the old check)')
  // main's runner git (hooks off, nothing else) runs evil.sh on a plain status: the finding.
  spawnSync('git', ['-c', 'core.hooksPath=/dev/null', 'status', '--porcelain'], { cwd: x.top, env: { HOME, PATH: '/usr/bin:/bin' } })
  assert.ok(existsSync(x.marker), 'control: main\'s runner git runs evil.sh')
  rmSync(x.marker)
  // -c settings alone do not close it: the hardened config still runs it on add.
  gitHard(x.top, 'add', '-A')
  assert.ok(existsSync(x.marker), 'control: hardened but unsandboxed git add still runs evil.sh')
  const problems = checkClone(x.top, x.snap).join('; ')
  assert.match(problems, /nested \.git at sub\/\.git/)
  assert.match(problems, /git repository data at notgit\//)
})

test('F1: even past checkClone, the runner\'s local git runs sandboxed: the planted filter cannot write outside the clone', async () => {
  const root = tmp('nest2'); const x = nestedRepoExploit(root); const t = makeRunTmp(tmp('rt'))
  const runDir = tmp('rd')
  const ex = await exportWork({ clone: x.top, base: x.base, tmp: t.dir, home: HOME, stateDir: '/nonexistent', runDir, short: 'abcdef12', pathEnv: '/usr/bin:/bin', ident: IDENT, message: 'leftovers' })
  assert.equal(existsSync(x.marker), false, `evil.sh wrote outside the clone (${JSON.stringify(ex).slice(0, 200)})`)
})

test('F1: every nested-repo shape is found by the filesystem walk', () => {
  const shapes = {
    'nested .git dir': (d) => { mkdirSync(path.join(d, 'a/.git'), { recursive: true }) },
    'worktree pointer file': (d) => { mkdirSync(path.join(d, 'b')); writeFileSync(path.join(d, 'b/.git'), 'gitdir: /elsewhere\n') },
    '.git symlink below root': (d) => { mkdirSync(path.join(d, 'c')); symlinkSync('/tmp', path.join(d, 'c/.git')) },
    'bare repo': (d) => { gitPlain(d, 'init', '-q', '--bare', 'deep/x/bare.git') },
    'separate git dir': (d) => { mkdirSync(path.join(d, 's')); gitPlain(path.join(d, 's'), 'init', '-q', '--separate-git-dir', path.join(d, 'gd')) },
  }
  for (const [name, make] of Object.entries(shapes)) {
    const d = tmp('shape'); gitPlain(d, 'init', '-q'); make(d)
    assert.notDeepEqual(scanClone(d), [], name)
  }
  const clean = tmp('clean'); gitPlain(clean, 'init', '-q'); mkdirSync(path.join(clean, 'src/deep'), { recursive: true }); writeFileSync(path.join(clean, 'src/deep/HEAD'), 'not git')
  assert.deepEqual(scanClone(clean), [])
})

test('F1: hardened git runs no planted fsmonitor or hook (plain git does)', () => {
  const make = () => {
    const d = tmp('git'); gitPlain(d, 'init', '-q'); writeFileSync(path.join(d, 'a.txt'), 'a\n'); gitPlain(d, 'add', '.'); gitPlain(d, 'commit', '-qm', 'init')
    const marker = `${d}-pwned`; const evil = path.join(d, 'evil.sh'); writeFileSync(evil, `#!/bin/sh\necho x >> "${marker}"\n`); chmodSync(evil, 0o755)
    appendFileSync(path.join(d, '.git/config'), `[core]\n\tfsmonitor = ${evil}\n`)
    writeFileSync(path.join(d, '.git/hooks/pre-commit'), `#!/bin/sh\necho x >> "${marker}"\n`); chmodSync(path.join(d, '.git/hooks/pre-commit'), 0o755)
    writeFileSync(path.join(d, 'a.txt'), 'b\n')
    return { d, marker }
  }
  const p = make(); spawnSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', 'commit', '-qam', 'x'], { cwd: p.d, env: { HOME, PATH: '/usr/bin:/bin' } })
  assert.ok(existsSync(p.marker), 'control')
  const h = make(); assert.equal(gitHard(h.d, 'commit', '-qam', 'x').status, 0)
  assert.equal(existsSync(h.marker), false)
})

test('F1/5b: .git snapshot catches config, hooks, info/exclude and alternates; empty worktrees is fine', () => {
  const d = tmp('snap'); gitPlain(d, 'init', '-q')
  const before = snapshotGitDir(d)
  mkdirSync(path.join(d, '.git/worktrees'))
  assert.deepEqual(gitTamper(before, snapshotGitDir(d)), [])
  writeFileSync(path.join(d, '.git/info/exclude'), '# .ml/ removed\n')
  appendFileSync(path.join(d, '.git/config'), '[core]\n\tfsmonitor = /tmp/x\n')
  writeFileSync(path.join(d, '.git/hooks/pre-push'), '#!/bin/sh\n')
  mkdirSync(path.join(d, '.git/objects/info'), { recursive: true }); writeFileSync(path.join(d, '.git/objects/info/alternates'), '/elsewhere\n')
  const p = gitTamper(before, snapshotGitDir(d)).join('; ')
  for (const want of [/config changed/, /info\/exclude changed/, /hooks changed/, /alternates appeared/]) assert.match(p, want)
})

/** origin -> pristine (bare, runner-owned) and work clone; the "model" then commits in the work clone. */
function workSetup() {
  const root = tmp('flow'); const origin = path.join(root, 'origin'); mkdirSync(origin)
  gitPlain(origin, 'init', '-q'); writeFileSync(path.join(origin, 'a.txt'), 'a\n'); gitPlain(origin, 'add', '.'); gitPlain(origin, 'commit', '-qm', 'base')
  const pristine = path.join(root, 'pristine.git'); gitPlain(root, 'clone', '-q', '--bare', origin, pristine)
  const work = path.join(root, 'work'); gitPlain(root, 'clone', '-q', origin, work)
  appendFileSync(path.join(work, '.git/info/exclude'), '\n.ml/\n'); mkdirSync(path.join(work, '.ml'))
  const base = gitPlain(work, 'rev-parse', 'HEAD').stdout.trim()
  return { root, pristine, work, base, snap: snapshotGitDir(work), t: makeRunTmp(tmp('rt')), runDir: tmp('rd') }
}

test('F1/5a: sandboxed export -> pristine import -> inspect; a secret inside a file with a NUL byte is caught', async () => {
  const s = workSetup()
  writeFileSync(path.join(s.work, 'b.txt'), 'b\n'); gitPlain(s.work, 'add', 'b.txt'); gitPlain(s.work, 'commit', '-qm', 'model commit')
  writeFileSync(path.join(s.work, 'blob.bin'), Buffer.concat([Buffer.from([0, 1, 2, 0]), Buffer.from('\nkey=sk_live_abcdefghijklmnop1234\n')]))
  writeFileSync(path.join(s.work, '.ml/result.json'), '{"outcome":"done"}')
  assert.deepEqual(checkClone(s.work, s.snap), [])
  const ex = await exportWork({ clone: s.work, base: s.base, tmp: s.t.dir, home: HOME, stateDir: '/nonexistent', runDir: s.runDir, short: 'abcdef12', pathEnv: '/usr/bin:/bin', ident: IDENT, message: 'leftovers' })
  assert.equal(ex.ok, true, ex.why); assert.equal(ex.commits, 2)
  const sha = await importWork({ pristine: s.pristine, bundle: ex.bundle, expectSha: ex.sha, ...W })
  const d = await inspectWork({ pristine: s.pristine, base: s.base, sha, ...W })
  assert.equal(d.descends, true); assert.equal(d.commits, 2)
  assert.deepEqual(d.files.sort(), ['b.txt', 'blob.bin'], '.ml/ never committed')
  const c = checkDiff(d.files, d.added, { gitlinks: d.gitlinks })
  assert.match(c.blockers.join(' '), /Stripe live key/)
  assert.equal(pushDecision(c, d.commits), 'blocked')
  // Control for 5a: without -a, git hides the binary file's lines from the scan.
  const noA = gitPlain(s.pristine, 'diff', '-U0', s.base, sha).stdout
  assert.match(noA, /Binary files/)
})

test('F1: a committed gitlink is held even with no nested repo left on disk', async () => {
  const s = workSetup()
  gitPlain(s.work, 'update-index', '--add', '--cacheinfo', `160000,${s.base},lib`); gitPlain(s.work, 'commit', '-qm', 'gitlink')
  assert.deepEqual(checkClone(s.work, s.snap), [])
  const ex = await exportWork({ clone: s.work, base: s.base, tmp: s.t.dir, home: HOME, stateDir: '/nonexistent', runDir: s.runDir, short: 'abcdef12', pathEnv: '/usr/bin:/bin', ident: IDENT, message: 'x' })
  assert.equal(ex.ok, true, ex.why)
  const sha = await importWork({ pristine: s.pristine, bundle: ex.bundle, expectSha: ex.sha, ...W })
  const d = await inspectWork({ pristine: s.pristine, base: s.base, sha, ...W })
  assert.deepEqual(d.gitlinks, ['lib'])
  assert.equal(pushDecision(checkDiff(d.files, d.added, { gitlinks: d.gitlinks }), d.commits), 'hold')
})

test('F1: the runner reads model files only as regular files inside the clone', () => {
  const d = tmp('ri'); const outside = path.join(tmp('secret'), 'id_ed25519'); writeFileSync(outside, 'PRIVATE')
  mkdirSync(path.join(d, '.ml')); symlinkSync(outside, path.join(d, '.ml/result.json'))
  assert.equal(readInside(d, '.ml/result.json'), null)
  writeFileSync(path.join(d, 'ok.json'), '{}'); assert.equal(readInside(d, 'ok.json'), '{}')
  const keep = tmp('keep'); writeFileSync(path.join(keep, 'f'), 'x'); symlinkSync(keep, path.join(d, 'node_modules'))
  rmInside(d, 'node_modules')
  assert.ok(existsSync(path.join(keep, 'f')), 'rmInside must not delete through a symlink')
  symlinkSync(keep, path.join(d, 'link')); rmSync(d, { recursive: true, force: true })
  assert.ok(existsSync(path.join(keep, 'f')), 'removing a clone never follows its symlinks')
})

test('F1: push goes to the URL built from config.json, as an explicit SHA', () => {
  const sha = 'a'.repeat(40)
  assert.equal(pushUrl('clayparrish-cyber/afoot', config), 'https://github.com/clayparrish-cyber/afoot.git')
  assert.deepEqual(pushArgs({ repo: 'clayparrish-cyber/afoot', config, sha, branch: 'mainline-lane/abcdef12-x-1129' }),
    ['push', '--no-verify', '-q', 'https://github.com/clayparrish-cyber/afoot.git', `${sha}:refs/heads/mainline-lane/abcdef12-x-1129`])
  assert.throws(() => pushUrl('evil/repo', config), /not in config.json/)
  assert.throws(() => pushArgs({ repo: 'clayparrish-cyber/afoot', config, sha: 'HEAD', branch: 'mainline-lane/x' }), /bad commit/)
  assert.throws(() => pushArgs({ repo: 'clayparrish-cyber/afoot', config, sha, branch: 'main' }), /bad branch/)
  const c = hardenedConfig({}).join(' ')
  for (const k of ['push.recurseSubmodules=no', 'submodule.recurse=false', 'protocol.allow=never', 'core.fsmonitor=false']) assert.ok(c.includes(k), k)
  const e = gitEnv({ home: '/h', pathEnv: '/usr/bin', clone: '/w/c' })
  assert.equal(e.GIT_DIR, '/w/c/.git'); assert.equal(e.GIT_CEILING_DIRECTORIES, '/w'); assert.equal(e.COMMAND_CENTER_API_KEY, undefined)
})

// ── Finding 2 (first review): npm ci ──

test('npm ci gets no CC key and runs no lifecycle scripts (real npm, offline)', async () => {
  const d = tmp('npm'); const marker = path.join(d, 'postinstall-ran'); const t = makeRunTmp(tmp('rt'))
  writeFileSync(path.join(d, 'package.json'), JSON.stringify({ name: 'p', version: '1.0.0', scripts: { postinstall: `node -e "require('fs').writeFileSync('${marker}', String(process.env.COMMAND_CENTER_API_KEY))"` } }))
  writeFileSync(path.join(d, 'package-lock.json'), JSON.stringify({ name: 'p', version: '1.0.0', lockfileVersion: 3, requires: true, packages: { '': { name: 'p', version: '1.0.0', hasInstallScript: true } } }))
  const env = installEnv({ home: HOME, nodeBin: path.dirname(process.execPath), tmp: t.dir })
  assert.equal(Object.keys(env).some((k) => /KEY|TOKEN|SECRET/i.test(k)), false)
  const r = await run('npm', ['ci', '--ignore-scripts', '--no-audit', '--no-fund'], { cwd: d, env, timeoutMs: 120_000 })
  assert.equal(r.code, 0, r.err); assert.equal(existsSync(marker), false)
  const leaky = await run('npm', ['ci', '--no-audit', '--no-fund'], { cwd: d, env: { ...process.env, npm_config_ignore_scripts: 'false', COMMAND_CENTER_API_KEY: 'fake-for-test' }, timeoutMs: 120_000 })
  assert.equal(leaky.code, 0, leaky.err); assert.equal(readFileSync(marker, 'utf8'), 'fake-for-test', 'control')
  assert.equal(rebuildEnv({ HOME: '/h' }, t.dir).npm_config_userconfig, '/dev/null')
})

// ── Finding 2 (review): a descendant that leaves the group must not turn success into a timeout ──

test('R2: leader exits 0 while a setsid child holds stdout: run() returns ok in about 5 s (reviewer esc.mjs)', async () => {
  const t0 = Date.now()
  const r = await run('/usr/bin/perl', ['-e', 'use POSIX; print "done\\n"; $|=1; if (fork()==0) { POSIX::setsid(); sleep 40; exit 0 } exit 0'], { timeoutMs: 20_000, graceMs: 500 })
  const ms = Date.now() - t0
  spawnSync('pkill', ['-f', 'sleep 40'])
  assert.equal(r.ok, true); assert.equal(r.code, 0); assert.equal(r.timedOut, false); assert.equal(r.out, 'done')
  assert.ok(ms < 9_000, `took ${ms} ms`)
})

test('timeouts kill the whole process group; run() refuses a call without a timeout', async () => {
  const d = tmp('pg'); const pidFile = path.join(d, 'gc.pid')
  const r = await run('/bin/sh', ['-c', `sleep 300 & echo $! > ${pidFile}; wait`], { timeoutMs: 500, graceMs: 200 })
  assert.equal(r.timedOut, true)
  await sleep(200)
  assert.equal(alive(Number(readFileSync(pidFile, 'utf8'))), false)
  assert.throws(() => run('/bin/true', []), /timeoutMs is required/)
})

test('a lane run still holding the lock writes a FAILED summary and exits 1 (real run-lane.sh)', () => {
  const state = tmp('state'); const logs = tmp('logs')
  mkdirSync(path.join(state, 'lock')); writeFileSync(path.join(state, 'lock/pid'), String(process.pid))
  const r = spawnSync('bash', [path.join(HERE, 'run-lane.sh')], { encoding: 'utf8', env: { ...process.env, MAINLINE_LANE_STATE: state, MAINLINE_LANE_LOG_DIR: logs } })
  assert.equal(r.status, 1)
  assert.match(readFileSync(path.join(state, 'summary.txt'), 'utf8'), /FAILED before running: another lane run \(pid \d+\) still holds the lock/)
})

test('5c: the watchdog process kills a stuck lane and its child groups and writes FAILED', async () => {
  const d = tmp('wd'); const summary = path.join(d, 'summary.txt'); const pidFile = path.join(d, 'children.pids')
  // A "lane" stuck in a synchronous call (no event loop) and one child group it started.
  const lane = spawn(process.execPath, ['-e', "require('child_process').spawnSync('sleep', ['60'])"], { stdio: 'ignore' })
  const childGroup = spawn('sleep', ['300'], { detached: true, stdio: 'ignore' }); childGroup.unref()
  writeFileSync(pidFile, `${childGroup.pid}\n`)
  const wd = spawnSync(process.execPath, [path.join(HERE, 'watchdog.mjs'), String(lane.pid), String(Date.now() + 500), pidFile, summary, '2026-11-30'], { env: { ...process.env, MAINLINE_WATCHDOG_TICK_MS: '200', MAINLINE_WATCHDOG_GRACE_MS: '300' }, timeout: 15_000 })
  assert.equal(wd.status, 0)
  await sleep(200)
  assert.equal(alive(lane.pid), false, 'stuck lane killed'); assert.equal(alive(childGroup.pid), false, 'child group killed')
  assert.match(readFileSync(summary, 'utf8'), /FAILED · watchdog/)
})

// ── Finding 3 (review): per-run tmp ──

test('R3: two runs get their own tmp dirs and never delete each other\'s', () => {
  const parent = tmp('tmps'); const a = makeRunTmp(parent); const b = makeRunTmp(parent)
  assert.notEqual(a.dir, b.dir)
  writeFileSync(path.join(a.dir, 'x'), 'a'); writeFileSync(path.join(b.dir, 'y'), 'b')
  a.reset(); assert.equal(existsSync(path.join(a.dir, 'x')), false); assert.ok(existsSync(path.join(b.dir, 'y')))
  a.cleanup(); assert.equal(existsSync(a.dir), false); assert.ok(existsSync(path.join(b.dir, 'y')))
  assert.throws(() => testProfile({ clone: '/c', home: '/h', stateDir: '/s' }), /tmp/)
  assert.throws(() => sandboxEnv({ home: '/h', user: 'u', nodeBin: '/n' }), /tmp/)
  assert.match(testProfile({ clone: '/c', home: '/h', stateDir: '/s', tmp: b.dir }), new RegExp(b.dir.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&')))
  b.cleanup()
})

// ── Finding 4: workflows and other held paths ──

test('F4: workflows, actions, .gitattributes, .gitmodules and gitlinks are held, not pushed', () => {
  for (const f of ['.github/workflows/ci.yml', '.github/actions/x/action.yml', '.gitattributes', 'sub/.gitattributes', '.gitmodules']) {
    const c = checkDiff([f], []); assert.equal(pushDecision(c, 1), 'hold', f)
  }
  assert.equal(pushDecision(checkDiff(['src/a.ts'], [], { gitlinks: ['lib'] }), 1), 'hold')
  assert.equal(pushDecision(checkDiff(['.github/CODEOWNERS', 'src/a.ts'], []), 1), 'push')
  assert.equal(pushDecision(checkDiff(['src/a.ts'], []), 0), 'none')
  assert.equal(pushDecision(checkDiff(['.env', '.github/workflows/x.yml'], []), 1), 'blocked', 'secrets win over holds')
})

// ── Finding 5: nightly sandbox probe ──

test('F5: probe verdicts; a failed probe fails the night', () => {
  const pass = { readSecret: 'blocked:EPERM', writeOutside: 'blocked:EPERM', network: 'blocked:TypeError', gitConfig: 'blocked:EPERM', gitHook: 'blocked:EPERM' }
  assert.equal(probePassed(pass).ok, true)
  assert.equal(probePassed(null).ok, false)
  assert.equal(probePassed({ ...pass, readSecret: 'blocked:ENOENT' }).ok, false, 'a missing secret proves nothing')
  assert.match(probePassed({ ...pass, gitConfig: 'allowed' }).why, /\.git\/config/)
  const v = nightVerdict([], 2, 'sandbox check failed, nothing was built: x')
  assert.equal(v.ok, false); assert.equal(v.label, 'FAILED')
})

test('F5: only the tool\'s own output counts; text the model writes does not', () => {
  const ok = JSON.stringify({ type: 'user', message: { content: [{ type: 'tool_result', content: [{ type: 'text', text: 'PROBE {"readSecret":"blocked:EPERM"}' }] }] } })
  const forged = JSON.stringify({ type: 'assistant', message: { content: [{ type: 'text', text: 'PROBE {"readSecret":"blocked:EPERM"}' }] } })
  const errored = JSON.stringify({ type: 'user', message: { content: [{ type: 'tool_result', is_error: true, content: 'PROBE {"readSecret":"blocked:EPERM"}' }] } })
  assert.deepEqual(taggedFromLog(ok, 'PROBE'), { readSecret: 'blocked:EPERM' })
  assert.equal(taggedFromLog(`${forged}\n${errored}`, 'PROBE'), null)
})

test('F5: probe.mjs under the test Seatbelt profile passes; unsandboxed it fails (real sandbox-exec)', async () => {
  const d = tmp('probe'); gitPlain(d, 'init', '-q'); mkdirSync(path.join(d, '.ml')); copyFileSync(path.join(HERE, 'probe.mjs'), path.join(d, '.ml/probe.mjs'))
  const t = makeRunTmp(tmp('rt'))
  const prof = path.join(tmp('prof'), 'p.sb'); writeFileSync(prof, testProfile({ clone: d, home: HOME, stateDir: '/nonexistent', tmp: t.dir }))
  const boxed = await run('/usr/bin/sandbox-exec', ['-f', prof, process.execPath, '.ml/probe.mjs'], { cwd: d, env: { HOME, PATH: '/usr/bin:/bin' }, timeoutMs: 60_000 })
  const v = probePassed(taggedFromText(boxed.out, 'PROBE'))
  assert.equal(v.ok, true, `${v.why} :: ${boxed.out} ${boxed.err}`)
  const open = await run(process.execPath, ['.ml/probe.mjs'], { cwd: d, env: { HOME, PATH: '/usr/bin:/bin' }, timeoutMs: 60_000 })
  assert.equal(probePassed(taggedFromText(open.out, 'PROBE')).ok, false, 'control')
})

// ── Finding 6 + review finding 4: overage ──

const ev = (info) => JSON.stringify({ type: 'rate_limit_event', rate_limit_info: info })
test('R4: stop only on overage in use or rejected; a warning never kills a build; no reading holds the night', () => {
  const week = (status) => ({ seven_day: { utilization: 0.5, resetsAt: 1796054400, status } })
  assert.match(overageStop(ev({ status: 'allowed', isUsingOverage: true, unifiedWindows: week('allowed') })), /overage/)
  assert.match(overageStop(ev({ status: 'allowed', isUsingOverage: true })), /overage/)
  assert.match(overageStop(ev({ status: 'rejected', unifiedWindows: week('rejected') })), /rejected/)
  assert.match(overageStop(ev({ status: 'allowed', unifiedWindows: { ...week('allowed'), five_hour: { utilization: 1, resetsAt: 1, status: 'rejected' } } })), /rejected/)
  assert.equal(overageStop(ev({ status: 'allowed_warning', isUsingOverage: false, unifiedWindows: week('allowed_warning') })), null)
  assert.equal(overageStop('{"type":"assistant","x":"rate_limit_event"}'), null)
  assert.equal(parseClaudeRateLimit(ev({ status: 'allowed_warning', unifiedWindows: week('allowed_warning') })).blocked, false)
  const unknown = planNight(null, new Date(), config)
  assert.equal(unknown.mode, 'hold'); assert.equal(unknown.maxItems, 0)
  assert.equal(config.pacing.ceilingFinal, 0.85)
})

test('F6: a mid-run overage event stops the model run at once', async () => {
  const d = tmp('ov'); const fake = path.join(d, 'fake-claude.sh')
  const fine = ev({ status: 'allowed', isUsingOverage: false }); const over = ev({ status: 'allowed', isUsingOverage: true })
  writeFileSync(fake, `#!/bin/sh\necho '${fine}'\necho '${over}'\nsleep 60\n`); chmodSync(fake, 0o755)
  const t0 = Date.now()
  const r = await run(fake, [], { timeoutMs: 120_000, onLine: overageStop, graceMs: 500 })
  assert.match(r.stoppedFor ?? '', /overage/); assert.ok(Date.now() - t0 < 10_000)
})

// ── Finding 7 ──

test('F7: the test sandbox cannot start launchctl (real sandbox-exec)', async () => {
  assert.ok(DENIED_EXEC.includes('/bin/launchctl'))
  const d = tmp('lc'); const t = makeRunTmp(tmp('rt')); const prof = path.join(d, 'p.sb')
  writeFileSync(prof, testProfile({ clone: d, home: HOME, stateDir: '/nonexistent', tmp: t.dir }))
  const boxed = await run('/usr/bin/sandbox-exec', ['-f', prof, '/bin/launchctl', 'version'], { cwd: d, env: { PATH: '/usr/bin:/bin' }, timeoutMs: 30_000 })
  assert.notEqual(boxed.code, 0)
  assert.equal((await run('/bin/launchctl', ['version'], { cwd: d, env: { PATH: '/usr/bin:/bin' }, timeoutMs: 30_000 })).code, 0, 'control')
})

test('F7: a GT lock with no pid file counts as held (no crash); an old empty one is stale', () => {
  assert.equal(gtLockHeld({ exists: false, pidText: null, pidAlive: () => true, ageHours: 0 }), false)
  assert.equal(gtLockHeld({ exists: true, pidText: null, pidAlive: () => false, ageHours: 0.1 }), true)
  assert.equal(gtLockHeld({ exists: true, pidText: '', pidAlive: () => false, ageHours: 30 }), false)
  assert.equal(gtLockHeld({ exists: true, pidText: '123\n', pidAlive: () => false, ageHours: 0 }), false)
  assert.equal(gtLockHeld({ exists: true, pidText: '123', pidAlive: () => true, ageHours: 0 }), true)
})
