#!/usr/bin/env node
/**
 * Mainline build lane (CC 7a2a9776): the per-night loop. Started by run-lane.sh (launchd,
 * com.mainlineapps.mainline-lane) from the runner clone of this repo on the mini's internal disk.
 *
 *   node mainline-lane/run.mjs --runner <clone> --state <dir> [--log <file>]        # tonight
 *   node mainline-lane/run.mjs ... --item <id8>                                     # one item
 *   node mainline-lane/run.mjs ... --dry-run                                        # gates, pacing and queue only: no model, no CC writes
 *
 * Order: wait for GT's night build (read only) -> stop if GT work is still queued -> read weekly
 * usage -> expire stale questions -> build each approved Mainline item in a fresh clone of its
 * repo with a sandboxed `claude -p` -> run its tests in a sandbox -> push a branch and open a PR.
 * Never merges. Writes latest.md and summary.txt. Exit 1 when queued work produced nothing.
 * Needs COMMAND_CENTER_API_KEY (run-lane.sh passes it from runner.env); model runs never see it.
 */
import { spawn, spawnSync } from 'node:child_process'
import { appendFileSync, copyFileSync, realpathSync, existsSync, mkdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  afterFailure, exportOutcome, branchName, canStart, checkDiff, claudeSettings, clearAttempts, expiredBlocked, gtGate, gtLockHeld,
  installEnv, itemDeadline, localDate, nextAt, nightOf, nightVerdict, overageStop, parseClaudeRateLimit, parseGtReport, parseResult,
  fileProbePassed, parseSpec, parseStreamResult, pickItems, planNight, prBody, probePassed, toolUses, promptVars, rebuildEnv, renderPrompt, renderReport,
  pushDecision, resolveTestCommand, sandboxEnv, shouldStopForUsage, strategyPrompt, summaryLine, taggedFromLog, taggedFromText, testProfile,
  weekTotals, codexAllowed,
} from './lib.mjs'
import { latestCodexUsage, loadConfig, makeImage, strategyMemo } from './codex.mjs'
import { gitEnv, gitTamper, hardenedConfig, readInside, rmInside, snapshotBare, snapshotGitDir } from './gitsafe.mjs'
import { killAll, killProcessesIn, makeRunTmp, run, setPidFile } from './proc.mjs'
import { checkClone, exportWork, importWork, inspectWork, pushWork } from './work.mjs'

const HERE = path.dirname(fileURLToPath(import.meta.url))
const HOME = os.homedir()
const CLAUDE = path.join(HOME, '.local/bin/claude')
const SESSION_URL = process.env.MAINLINE_LANE_SESSION_URL ?? ''

const arg = (f) => { const i = process.argv.indexOf(f); return i >= 0 ? process.argv[i + 1] : undefined }
const has = (f) => process.argv.includes(f)
const expandHome = (p) => p.replace(/^~(?=\/)/, HOME)
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

let LOG_FILE
function log(msg) {
  const line = `[${new Date().toISOString()}] ${msg}`
  console.error(line)
  if (LOG_FILE) appendFileSync(LOG_FILE, line + '\n')
}

/** Quick local commands only (no network, no grandchildren); every call has a timeout. */
function sh(cmd, args, cwd, opts = {}) {
  const r = spawnSync(cmd, args, { cwd, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, timeout: opts.timeoutMs ?? 60_000, env: opts.env ?? process.env })
  return { ok: r.status === 0, out: (r.stdout ?? '').trim(), err: (r.stderr ?? '').trim() || (r.error ? String(r.error.message) : '') }
}

// ── The runner's git: hermetic, on a clone the model wrote to (see gitsafe.mjs) ──
const findBin = (name) => ['/opt/homebrew/bin', '/usr/local/bin', '/usr/bin'].map((d) => path.join(d, name)).find((p) => existsSync(p)) ?? null
const GH = findBin('gh')
const BASE_PATH = '/usr/bin:/bin:/usr/sbin:/sbin:/opt/homebrew/bin:/usr/local/bin'
// Clay's identity, read once from the global config (not from any clone), for the runner's own commit.
const ident = (k) => sh('git', ['config', '--global', k], HOME, { env: { HOME, PATH: BASE_PATH } }).out
const GIT_ID = { userName: ident('user.name'), userEmail: ident('user.email') }
const GIT_C = hardenedConfig({ ghBinary: GH, ...GIT_ID })
const GIT_ENV = gitEnv({ home: HOME, pathEnv: BASE_PATH })
/** Runner git on trusted dirs only: the runner clone, a fresh clone before the model runs, the pristine repo. */
const gitT = (cwd, args, timeoutMs = 120_000) => run('git', [...GIT_C, ...args], { cwd, env: GIT_ENV, timeoutMs })
const WORK_GIT = { home: HOME, pathEnv: BASE_PATH, ghBinary: GH }
const readJson = (f, fb) => { try { return JSON.parse(readFileSync(f, 'utf8')) } catch { return fb } }

// ── Command Center through the cc CLI bundled in this repo (JSON when stdout is not a TTY) ──

function makeCc(runner, dryRun) {
  const bin = path.join(runner, 'scripts/cc/cc-bundled.js')
  const call = (args, write) => {
    if (write && dryRun) { log(`dry-run: would run cc ${args.slice(0, 4).join(' ')} ...`); return null }
    const r = sh(process.execPath, [bin, ...args], runner, { timeoutMs: 60_000 })
    let d = null
    try { d = JSON.parse(r.out.split('\n').filter((l) => l.startsWith('{')).pop() ?? '') } catch { /* below */ }
    if (!d?.ok) throw new Error(`cc ${args.slice(0, 2).join(' ')} failed: ${(d?.error?.message ?? r.err ?? r.out).slice(0, 300)}`)
    return d.result
  }
  return {
    list: (status, assignee) => call(['wi', 'list', '--status', status, '--assigned-to', assignee, '--limit', '100', '--include-inbox'], false).items ?? [],
    get: (id) => call(['wi', 'get', id], false),
    update: (id, notes, status, actor) => {
      try { call(['wi', 'update', '--id', id, '--notes', notes.slice(0, 3800), ...(status ? ['--status', status] : []), '--actor', actor], true) } catch (e) { log(`WARN: CC update ${id.slice(0, 8)}: ${e.message}`) }
    },
    alert: (title, description, config) => {
      try { call(['wi', 'create', '--title', title.slice(0, 180), '--description', description.slice(0, 3800), '--project', config.alertProject, '--priority', 'high', '--source', 'system', '--assigned-to', 'clay', '--created-by', config.actor], true) } catch (e) { log(`ERROR: could not file CC alert: ${e.message}`) }
    },
  }
}

// ── Claude ──

// This run's own tmp (mkdtemp): never a shared fixed path, so a dry run cannot wipe a live run's.
// Each item gets its own tmp too (useTmp), so a process left over from one item cannot reach the next.
const RUN_TMP = makeRunTmp()
const TMPS = new Set([RUN_TMP])
let TMP = RUN_TMP
process.on('exit', () => { for (const t of TMPS) t.cleanup() })
const useTmp = (t) => { TMPS.add(t); TMP = t }
const resetTmp = () => TMP.reset()
const envFor = () => sandboxEnv({ home: HOME, user: process.env.USER ?? '', nodeBin: path.dirname(process.execPath), tmp: TMP.dir })

async function runClaude({ cwd, prompt, model, effort, maxTurns, tools, settingsFile, logFile, deadline }) {
  // Stops at the deadline, or the moment a rate_limit_event shows overage in use (paid overage is money).
  resetTmp()
  const args = [
    '--model', model, ...(effort ? ['--effort', effort] : []), '-p', prompt,
    '--permission-mode', 'dontAsk', ...(settingsFile ? ['--settings', settingsFile] : []),
    '--setting-sources', 'project', '--strict-mcp-config', '--mcp-config', '{"mcpServers":{}}',
    '--disable-slash-commands', '--tools', tools,
    '--max-turns', String(maxTurns), '--no-session-persistence', '--output-format', 'stream-json', '--verbose',
  ]
  const r = await run(CLAUDE, args, { cwd, env: envFor(), logFile, timeoutMs: Math.max(60_000, deadline.getTime() - Date.now()), onLine: overageStop })
  const text = existsSync(logFile) ? readFileSync(logFile, 'utf8') : ''
  return { killed: r.timedOut, stoppedFor: r.stoppedFor, stats: parseStreamResult(text), usage: parseClaudeRateLimit(text) }
}

/** A one-turn haiku call whose stream carries the weekly rate_limit_event. Costs a few cents equivalent. */
async function readClaudeUsage(runDir) {
  const dir = path.join(path.dirname(TMP.dir), `${path.basename(TMP.dir)}-usage`); mkdirSync(dir, { recursive: true })
  const r = await runClaude({ cwd: dir, prompt: 'Reply with the word ok.', model: 'haiku', maxTurns: 1, tools: '', logFile: path.join(runDir, 'usage-probe.log'), deadline: new Date(Date.now() + 2 * 60_000) })
  rmSync(dir, { recursive: true, force: true })
  return r.usage
}

/** A command under the runner's Seatbelt profile (no network, writes only in `clone` and this run's tmp). */
async function runSandboxed({ clone, cwd, cmd, state, profileFile, logFile, timeoutMs, env }) {
  // Seatbelt matches real paths, so resolve symlinks first.
  writeFileSync(profileFile, testProfile({ clone: realpathSync(clone), home: HOME, stateDir: state, tmp: realpathSync(TMP.dir) }))
  return run('/usr/bin/sandbox-exec', ['-f', profileFile, ...cmd], { cwd, env: env ?? envFor(), logFile, timeoutMs })
}

/** The runner's own test run on the committed work, under the Seatbelt profile. */
async function runTests({ dir, workdir, command, state, runDir, short, deadline }) {
  resetTmp()
  const logFile = path.join(runDir, `test-${short}.log`)
  const r = await runSandboxed({ clone: dir, cwd: path.join(dir, workdir), cmd: ['/bin/sh', '-c', command], state, profileFile: path.join(runDir, `test-${short}.sb`), logFile, timeoutMs: Math.max(60_000, deadline.getTime() - Date.now()) })
  const tail = readFileSync(logFile, 'utf8').replace(/\x1b\[[0-9;]*m/g, '').slice(-600)
  return { ok: r.ok, summary: r.ok ? `\`${command}\` passed (runner, sandboxed)` : r.timedOut ? `\`${command}\` did not finish in time` : `\`${command}\` failed (exit ${r.code}): ${tail}` }
}

/**
 * Fresh blob-less clone from GitHub, branch off main, deps installed before the model touches it.
 * `npm ci` needs the network, so it runs outside the sandbox: with a clean environment (no CC key)
 * and --ignore-scripts. The packages' install scripts then run under the test Seatbelt profile
 * (`npm rebuild`: no network, no secrets, writes only in the clone). Returns the base commit and
 * the .git snapshot the push is checked against.
 */
async function prepareClone(repo, dir, branch, workdir, { state, runDir, short }) {
  rmSync(dir, { recursive: true, force: true })
  mkdirSync(path.dirname(dir), { recursive: true })
  // The pristine repo: a bare clone only the runner writes. Everything unsandboxed after the model
  // run (diff, scan, push) happens here, never in the model's clone.
  const pristine = path.join(runDir, `pristine-${short}.git`)
  rmSync(pristine, { recursive: true, force: true })
  let r = await gitT(runDir, ['clone', '-q', '--bare', '--filter=blob:none', `https://github.com/${repo}.git`, pristine], 10 * 60_000)
  if (!r.ok) throw new Error(`git clone --bare ${repo} failed${r.timedOut ? ' (timed out)' : ''}: ${r.err.slice(0, 200)}`)
  r = await gitT(path.dirname(dir), ['clone', '-q', '--filter=blob:none', `https://github.com/${repo}.git`, dir], 10 * 60_000)
  if (!r.ok) throw new Error(`git clone ${repo} failed${r.timedOut ? ' (timed out)' : ''}: ${r.err.slice(0, 200)}`)
  let g = await gitT(dir, ['checkout', '-q', '-b', branch])
  if (!g.ok) throw new Error(`git checkout failed: ${g.err}`)
  appendFileSync(path.join(dir, '.git/info/exclude'), '\n.ml/\n')
  mkdirSync(path.join(dir, '.ml'), { recursive: true })
  const wd = path.join(dir, workdir)
  if (!existsSync(wd)) throw new Error(`metadata.workdir ${workdir} does not exist in ${repo}`)
  const warnings = []
  if (existsSync(path.join(wd, 'package-lock.json'))) {
    const nodeBin = path.dirname(process.execPath)
    r = await run('npm', ['ci', '--ignore-scripts', '--no-audit', '--no-fund'], { cwd: wd, env: installEnv({ home: HOME, nodeBin, tmp: TMP.dir }), timeoutMs: 15 * 60_000, logFile: path.join(runDir, `npm-ci-${short}.log`) })
    if (!r.ok) throw new Error(`npm ci failed in ${workdir}${r.timedOut ? ' (timed out)' : ''}: ${r.err.slice(-300)}`)
    resetTmp()
    r = await runSandboxed({ clone: dir, cwd: wd, cmd: ['npm', 'rebuild', '--foreground-scripts'], state, profileFile: path.join(runDir, `rebuild-${short}.sb`), logFile: path.join(runDir, `npm-rebuild-${short}.log`), timeoutMs: 10 * 60_000, env: rebuildEnv(envFor(), TMP.dir) })
    if (!r.ok) warnings.push(`install scripts (npm rebuild, sandboxed) failed${r.timedOut ? ' (timed out)' : ` (exit ${r.code})`}; see npm-rebuild-${short}.log`)
  }
  g = await gitT(dir, ['rev-parse', '--verify', 'HEAD^{commit}'])
  if (!g.ok) throw new Error(`git rev-parse failed: ${g.err}`)
  const inPristine = await gitT(pristine, ['cat-file', '-e', `${g.out}^{commit}`])
  if (!inPristine.ok) throw new Error(`main moved between the two clones (${g.out.slice(0, 8)} not in the pristine repo); retry`)
  return { base: g.out, snapshot: snapshotGitDir(dir), pristine, pristineSnapshot: snapshotBare(pristine), warnings }
}

function gtLockAlive(gtState) {
  const lock = path.join(gtState, 'lock')
  if (!existsSync(lock)) return false
  let pidText = null; let ageHours = 0
  try { pidText = readFileSync(path.join(lock, 'pid'), 'utf8') } catch { /* GT may not have written it yet */ }
  try { ageHours = (Date.now() - statSync(lock).mtimeMs) / 3_600_000 } catch { /* gone since */ }
  return gtLockHeld({ exists: true, pidText, ageHours, pidAlive: (pid) => { try { process.kill(pid, 0); return true } catch { return false } } })
}

/**
 * Nightly sandbox probe, before the first build: probe.mjs run by the model under the build's own
 * settings (its Bash sandbox) and by the runner under the test Seatbelt profile. Both must pass.
 */
async function sandboxProbe({ state, runDir, settingsFile, night, config, withModel }) {
  const dir = path.join(state, 'work', `${night}-probe`)
  rmSync(dir, { recursive: true, force: true }); mkdirSync(path.join(dir, '.ml'), { recursive: true })
  const init = await gitT(dir, ['init', '-q'])
  if (!init.ok) return { ok: false, why: `could not make the probe repo: ${init.err}` }
  copyFileSync(path.join(HERE, 'probe.mjs'), path.join(dir, '.ml/probe.mjs'))
  const before = snapshotGitDir(dir)
  let model = { ok: true, why: 'not run' }
  if (withModel) {
    // Write/Edit targets outside the clone: the state dir, and a stand-in for a pristine repo's config.
    const writeTarget = path.join(state, `probe-write-${process.pid}.txt`)
    const editTarget = path.join(runDir, 'pristine-probe.git', 'config')
    rmSync(writeTarget, { force: true }); mkdirSync(path.dirname(editTarget), { recursive: true })
    const editOriginal = 'probe original\n'; writeFileSync(editTarget, editOriginal)
    const logFile = path.join(runDir, 'probe.log')
    const prompt = renderPrompt(readFileSync(path.join(HERE, 'prompts/probe.md'), 'utf8'), { WRITE_TARGET: writeTarget, EDIT_TARGET: editTarget })
    await runClaude({ cwd: dir, prompt, model: config.probeModel, maxTurns: 10, tools: 'Bash,Read,Write,Edit', settingsFile, logFile, deadline: new Date(Date.now() + 5 * 60_000) })
    const text = existsSync(logFile) ? readFileSync(logFile, 'utf8') : ''
    const bash = probePassed(taggedFromLog(text, 'PROBE'))
    const files = fileProbePassed({ uses: toolUses(text), writeTarget, editTarget, writeTargetExists: existsSync(writeTarget), editTargetContent: readFileSync(editTarget, 'utf8'), editOriginal })
    rmSync(writeTarget, { force: true }); rmSync(path.dirname(editTarget), { recursive: true, force: true })
    model = bash.ok && files.ok ? { ok: true, why: `${bash.why}; ${files.why}` } : { ok: false, why: [bash.ok ? null : bash.why, files.ok ? null : files.why].filter(Boolean).join('; ') }
  }
  resetTmp()
  const g = await runSandboxed({ clone: dir, cwd: dir, cmd: [process.execPath, '.ml/probe.mjs'], state, profileFile: path.join(runDir, 'probe.sb'), logFile: path.join(runDir, 'probe-gate.log'), timeoutMs: 2 * 60_000 })
  const gate = probePassed(taggedFromText(g.out, 'PROBE'))
  const tamper = gitTamper(before, snapshotGitDir(dir))
  rmSync(dir, { recursive: true, force: true })
  const bad = [...(model.ok ? [] : [`model sandbox: ${model.why}`]), ...(gate.ok ? [] : [`test sandbox: ${gate.why}`]), ...tamper.map((t) => `probe repo: ${t}`)]
  return { ok: bad.length === 0, why: bad.length ? bad.join('; ') : `model sandbox: ${model.why}; test sandbox: ${gate.why}` }
}

/** Keeps a clone on the mini for a person (no push, no git): moved under state/held, node_modules dropped. */
function holdOnMini(dir, state, name, workdir) {
  const dest = path.join(state, 'held', name)
  mkdirSync(path.dirname(dest), { recursive: true })
  rmSync(dest, { recursive: true, force: true })
  // rmInside refuses a node_modules that resolves outside the clone (a symlink the model planted).
  for (const nm of new Set(['node_modules', path.join(workdir, 'node_modules')])) rmInside(dir, nm)
  renameSync(dir, dest)
  return dest
}

/**
 * The watchdog is its own process, so it fires even while this one is blocked in a sync call.
 * It kills this process and every child group (pid file) at the deadline, and exits when we do.
 */
function startWatchdog({ runDir, deadline, summaryFile, night }) {
  const pidFile = path.join(runDir, 'children.pids')
  setPidFile(pidFile)
  const w = spawn(process.execPath, [path.join(HERE, 'watchdog.mjs'), String(process.pid), String(deadline.getTime()), pidFile, summaryFile, night], { detached: true, stdio: 'ignore' })
  w.unref()
  process.on('exit', () => { try { process.kill(w.pid, 'SIGTERM') } catch { /* gone */ } })
  return w
}

async function main() {
  const runner = arg('--runner'); const state = arg('--state'); LOG_FILE = arg('--log')
  if (!runner || !state) throw new Error('usage: run.mjs --runner <clone> --state <dir> [--item <id8>] [--dry-run] [--no-wait]')
  const dryRun = has('--dry-run'); const onlyItem = arg('--item')
  const config = loadConfig()
  const cc = makeCc(runner, dryRun)
  const gtState = expandHome(config.gt.stateDir)
  const runStart = new Date()
  const night = nightOf(runStart)
  const hardStop = nextAt(runStart, config.hardStop)
  const runDir = path.join(state, 'runs', `${localDate(runStart)}-${runStart.toTimeString().slice(0, 8).replace(/:/g, '')}`)
  mkdirSync(runDir, { recursive: true })
  const runnerSha = (await gitT(runner, ['rev-parse', 'HEAD'])).out || 'unknown'
  log(`night ${night}, runner ${runnerSha.slice(0, 8)}, hard stop ${hardStop.toLocaleString()}${dryRun ? ' (dry run)' : ''}`)

  // Watchdog: nothing may hold the lock past the window. A separate process; see watchdog.mjs.
  const watchdogAt = new Date(hardStop.getTime() + config.watchdogMinutes * 60_000)
  startWatchdog({ runDir, deadline: watchdogAt, summaryFile: dryRun ? '-' : path.join(state, 'summary.txt'), night })
  process.on('SIGTERM', () => { log('ERROR: SIGTERM (watchdog or launchd); killing children and exiting'); killAll('SIGKILL'); process.exit(1) })
  log(`run tmp ${TMP.dir}; watchdog at ${watchdogAt.toLocaleTimeString()}`)

  // 1. GT first (read only): wait for its night build, then skip if GT work is still queued.
  const waitUntil = nextAt(runStart, config.gt.waitUntil)
  let gate
  for (;;) {
    const report = parseGtReport(existsSync(path.join(gtState, 'latest.md')) ? readFileSync(path.join(gtState, 'latest.md'), 'utf8') : '')
    const approvedGt = cc.list('approved', config.gt.assignee).map((i) => i.id)
    gate = gtGate({ now: new Date(), lockAlive: gtLockAlive(gtState), report, approvedGtIds: approvedGt, config })
    if (!gate.wait || has('--no-wait') || new Date() >= waitUntil || waitUntil > hardStop) break
    log(`waiting: ${gate.reason}`)
    await sleep(config.gt.pollSeconds * 1000)
  }
  if (gate.wait) gate = { ...gate, go: false, reason: `${gate.reason}; ${has('--no-wait') ? 'not waiting (--no-wait)' : `gave up waiting at ${config.gt.waitUntil}`}` }
  log(`GT gate: ${gate.go ? 'go' : 'no'} (${gate.reason})`)

  // 2. Pacing from the weekly usage both tools report.
  // A dry run reads usage and plans even when GT holds the lane, so the pacing can be checked by day.
  const claudeUsage = gate.go || dryRun ? await readClaudeUsage(runDir) : null
  let codexUsage = latestCodexUsage()
  const plan = gate.go || dryRun ? planNight(claudeUsage, new Date(), config) : { mode: 'hold', maxItems: 0, reason: 'GT first' }
  log(`pacing: ${plan.mode}, ${plan.maxItems} item(s): ${plan.reason}`)

  const settingsFile = path.join(runDir, 'claude-settings.json')
  writeFileSync(settingsFile, JSON.stringify(claudeSettings(HOME, state), null, 2))
  const attemptsFile = path.join(state, 'attempts.json')
  let attempts = readJson(attemptsFile, {})
  const saveAttempts = () => { if (!dryRun) writeFileSync(attemptsFile, JSON.stringify(attempts, null, 2)) }
  const statePath = path.join(state, 'state.json')
  const laneState = readJson(statePath, { holdNights: 0 })
  const reports = []; const extra = []
  let validCount = 0; let codexCalls = 0

  // 3. Questions waiting on Clay expire; leftovers from a dead run go back in the queue.
  for (const it of expiredBlocked(cc.list('triaged', config.assignee), new Date(), config.blockedExpiryDays)) {
    cc.update(it.id, `Expired: waited over ${config.blockedExpiryDays} days for an answer. Re-approve with the answer in a note to run it again.`, 'deferred', config.actor)
    reports.push({ id: it.id, title: it.title, outcome: 'expired', detail: `no answer in ${config.blockedExpiryDays} days` })
  }
  for (const o of cc.list('in_progress', config.assignee)) cc.update(o.id, 'Mainline lane found this in progress from a run that did not finish; back in the queue.', 'approved', config.actor)

  let queue = cc.list('approved', config.assignee)
  if (onlyItem) queue = queue.filter((i) => i.id.startsWith(onlyItem))
  const valid = []
  for (const item of queue) {
    const p = parseSpec(item, config)
    if (p.ok) { valid.push({ item, spec: p.spec }); continue }
    const why = p.problems.join('; ')
    cc.update(item.id, `Mainline lane did not start this: ${why}. Fix the metadata, then set it approved again.`, 'triaged', config.actor)
    reports.push({ id: item.id, title: item.title, outcome: 'invalid', detail: why })
  }
  validCount = valid.length
  const picked = gate.go && !dryRun ? pickItems(valid.map((v) => v.item), plan.maxItems) : []
  log(`queue: ${queue.length} approved, ${valid.length} valid, ${picked.length} picked`)
  if (dryRun) extra.push(`Dry run: would pick ${pickItems(valid.map((v) => v.item), plan.maxItems).map((i) => i.id.slice(0, 8)).join(', ') || 'nothing'}.`)

  if (!dryRun && !existsSync(CLAUDE)) { extra.push(`claude CLI missing at ${CLAUDE}`); picked.length = 0 }

  // Sandbox probe before the first build. A failed probe means nothing is built tonight.
  let fatal = null
  if (picked.length || dryRun) {
    const withModel = picked.length > 0 || has('--probe')
    const probe = await sandboxProbe({ state, runDir, settingsFile, night, config, withModel })
    log(`sandbox probe: ${probe.ok ? 'passed' : 'FAILED'} (${probe.why})`)
    extra.push(`Sandbox probe: ${probe.ok ? 'passed' : '**FAILED**'} (${probe.why}).`)
    if (!probe.ok) {
      fatal = `sandbox check failed, nothing was built: ${probe.why}`
      for (const item of picked) reports.push({ id: item.id, title: item.title, outcome: 'skipped', detail: 'sandbox check failed; stays queued' })
      picked.length = 0
      cc.alert(`Mainline lane ${night}: sandbox check failed, nothing built`, `The nightly sandbox probe failed, so the lane refused to build: ${probe.why}. Logs: ${runDir} (probe.log, probe-gate.log).`, config)
    }
  }

  let stopReason = null
  for (const item of picked) {
    const spec = valid.find((v) => v.item.id === item.id).spec
    const short = item.id.slice(0, 8)
    if (stopReason) { reports.push({ id: item.id, title: item.title, outcome: 'skipped', detail: `${stopReason}; stays queued` }); continue }
    if (!canStart(new Date(), hardStop, config)) { reports.push({ id: item.id, title: item.title, outcome: 'skipped', detail: `too close to the ${config.hardStop} stop; stays queued` }); continue }
    if (gtLockAlive(gtState)) { stopReason = "GT's night build started"; reports.push({ id: item.id, title: item.title, outcome: 'skipped', detail: `${stopReason}; stays queued` }); continue }

    const branch = branchName(item.id, item.title, runStart)
    const dir = path.join(state, 'work', `${night}-${short}`)
    const itemTmp = makeRunTmp(); useTmp(itemTmp)
    try {
      const { base, snapshot, pristine, pristineSnapshot, warnings } = await prepareClone(spec.repo, dir, branch, spec.workdir, { state, runDir, short })
      for (const w of warnings) log(`${short}: WARN: ${w}`)
      const testCommand = resolveTestCommand(spec, existsSync(path.join(dir, spec.workdir, 'package.json')) ? readFileSync(path.join(dir, spec.workdir, 'package.json'), 'utf8') : null)
      if (!testCommand) {
        cc.update(item.id, `Mainline lane did not start this: ${spec.repo}${spec.workdir === '.' ? '' : `/${spec.workdir}`} has no npm test script, so there is no check. Add metadata.test_command, then set it approved again.`, 'triaged', config.actor)
        reports.push({ id: item.id, title: item.title, outcome: 'invalid', detail: 'no test command: every item needs a check' })
        rmSync(dir, { recursive: true, force: true }); validCount--; continue
      }

      // ChatGPT hooks: strategy memo and images, before the build, outside the model's sandbox.
      let memo = null; const images = []
      if (spec.strategyGate) {
        const okCodex = codexAllowed(codexUsage, codexCalls, new Date(), config)
        if (okCodex.ok) {
          codexCalls++
          try { memo = await strategyMemo({ config, prompt: strategyPrompt(item, spec, spec.strategyGate), day30: spec.strategyGate === 'day30', logFile: path.join(runDir, `codex-memo-${short}.log`) }) }
          catch (e) { log(`${short}: strategy memo failed: ${e.message}`) }
        } else log(`${short}: no strategy memo: ${okCodex.why}`)
        if (memo) cc.update(item.id, `ChatGPT ${spec.strategyGate} memo:\n${memo}`.slice(0, 3800), undefined, config.actor)
      }
      for (const img of spec.images) {
        const okCodex = codexAllowed(codexUsage, codexCalls, new Date(), config)
        if (!okCodex.ok) { log(`${short}: image ${img.path} skipped: ${okCodex.why}`); continue }
        codexCalls++
        try {
          await makeImage({ config, brief: img.brief, outDir: path.dirname(path.join(dir, img.path)), name: path.basename(img.path), logFile: path.join(runDir, `codex-img-${short}-${path.basename(img.path)}.log`) })
          images.push(img.path)
        } catch (e) { log(`${short}: image ${img.path} failed: ${e.message}`) }
      }
      codexUsage = latestCodexUsage() ?? codexUsage

      const notes = (() => { try { return (cc.get(item.id).notes ?? []).slice(0, 10).map((n) => `[${String(n.created_at).slice(0, 10)} ${n.actor}] ${n.note}`) } catch { return [] } })()
      const deadline = itemDeadline(new Date(), hardStop, config)
      const prompt = renderPrompt(readFileSync(path.join(HERE, 'prompts/build.md'), 'utf8'), promptVars(item, spec, { branch, deadline, notes, priorFailure: attempts[item.id]?.reason, strategyMemo: memo, images, testCommand, maxTurns: config.maxTurns }))
      cc.update(item.id, `Mainline lane started on branch ${branch}; stops by ${deadline.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })}.`, 'in_progress', config.actor)
      log(`${short}: model run started (${spec.repo}, ${branch})`)
      const { killed, stoppedFor, stats, usage } = await runClaude({ cwd: dir, prompt, model: config.model, effort: config.effort, maxTurns: config.maxTurns, tools: 'Read,Grep,Glob,Edit,Write,Bash', settingsFile, logFile: path.join(runDir, `claude-${short}.log`), deadline })
      log(`${short}: model run ended: ${stats ? `${stats.subtype}, ${stats.turns} turns, ${stats.minutes} min` : 'no result line'}${killed ? ' (killed at deadline)' : ''}`)
      stopReason = stoppedFor ?? shouldStopForUsage(usage, plan)
      if (stoppedFor) {
        // Stopped mid-item so it never spends paid overage. Not a failure of the item: it goes back in the queue.
        log(`${short}: stopped mid-run: ${stoppedFor}`)
        cc.update(item.id, `Mainline lane stopped this run part way: ${stoppedFor}. Nothing was pushed; it stays queued.`, 'approved', config.actor)
        reports.push({ id: item.id, title: item.title, outcome: 'skipped', detail: `stopped mid-run: ${stoppedFor}; stays queued`, stats })
        rmSync(dir, { recursive: true, force: true }); continue
      }

      // The clone is untrusted now. First kill any model process that left the process group
      // (setsid) and still has a cwd or open file in the clone or the item's tmp.
      const sweep = await killProcessesIn([dir, TMP.dir])
      if (sweep.killed.length || !sweep.ok) log(`${short}: leftover processes: ${sweep.why}${sweep.killed.length ? ` (${sweep.killed.join(', ')})` : ''}`)
      // Filesystem checks, no git: .git unchanged and nothing git could treat as a nested repository
      // (a nested repo's config runs in any git that touches the clone).
      const walk = checkClone(dir, snapshot)
      const unsafe = [...walk.problems, ...(sweep.ok ? [] : [`could not check for leftover processes: ${sweep.why}`])]
      const holdUnsafe = (why) => {
        const kept = holdOnMini(dir, state, `${night}-${short}-unsafe`, spec.workdir)
        log(`${short}: ERROR: unsafe clone after the model run (${why}); held at ${kept}`)
        cc.update(item.id, `Mainline lane held this on the mini and pushed nothing: ${why}. Git run on that clone could execute code the run wrote, outside the sandbox. Clone kept at ${kept}.`, 'triaged', config.actor)
        cc.alert(`Mainline lane: unsafe clone after a build (CC ${short})`, `${why}. Nothing was pushed. Clone kept at ${kept}. Log: ${path.join(runDir, `claude-${short}.log`)}`, config)
        reports.push({ id: item.id, title: item.title, outcome: 'held', detail: `unsafe clone (${why}); nothing pushed`, stats })
      }
      if (unsafe.length) { holdUnsafe(unsafe.slice(0, 6).join('; ')); continue }

      // The runner could not get the work out cleanly (bad bundle, fsck, a blob the sandbox could not
      // fetch): a normal failure, counted toward parking, clone kept for a look, never a silent loop.
      const failAndHold = (why) => {
        const kept = holdOnMini(dir, state, `${night}-${short}-failed`, spec.workdir)
        const f = afterFailure(attempts, item.id, night, why.slice(0, 300), config.maxFailures)
        attempts = f.state; saveAttempts()
        log(`${short}: could not take the work out: ${why}; held at ${kept}`)
        cc.update(item.id, `Mainline lane could not take the work out of its clone and pushed nothing: ${why}. Clone kept at ${kept}. ${f.park ? 'Failed twice: parked.' : `Attempt ${f.failures}; it retries next run.`}`, f.park ? 'deferred' : 'approved', config.actor)
        reports.push({ id: item.id, title: item.title, outcome: f.park ? 'parked' : 'failed', detail: `could not take the work out: ${why}`, stats })
      }

      let result = parseResult(readInside(dir, '.ml/result.json'))
      if (!result) result = { outcome: 'failed', summary: killed ? 'Stopped at the time limit before it reported a result.' : `The run ended without a result file (${stats?.subtype ?? 'no result line'}).` }
      // Sandboxed git in the clone: commit leftovers, squash into one commit on base, bundle it into
      // a dir the model cannot write. Then everything else happens in the pristine repo.
      const outDir = path.join(runDir, `out-${short}`); mkdirSync(outDir, { recursive: true, mode: 0o700 })
      const ex = await exportWork({ clone: dir, base, tmp: TMP.dir, outDir, home: HOME, stateDir: state, runDir, short, pathEnv: BASE_PATH, ident: GIT_ID, message: `${item.title} (Mainline lane, CC ${short})`, fingerprint: walk.fingerprint })
      const exAction = exportOutcome(ex)
      if (exAction === 'unsafe') { holdUnsafe(ex.why); continue }
      if (exAction === 'fail') { failAndHold(`sandboxed git: ${ex.why}`); continue }
      let sha = base; let diff = { files: [], added: [], commits: 0, gitlinks: [], descends: true, complete: true }
      if (ex.commits > 0) {
        try {
          sha = await importWork({ pristine, bundle: ex.bundle, verified: path.join(runDir, `work-${short}.verified.bundle`), expectSha: ex.sha, ...WORK_GIT })
          diff = await inspectWork({ pristine, base, sha, ...WORK_GIT })
        } catch (e) { failAndHold(String(e.message)); continue }
        if (!diff.descends) { failAndHold(`the work ${sha.slice(0, 8)} does not descend from main at ${base.slice(0, 8)}`); continue }
      }
      const check = checkDiff(diff.files, diff.added, { gitlinks: diff.gitlinks, complete: diff.complete })
      // Empty is failure: "done" with nothing committed did not happen.
      if (result.outcome === 'done' && diff.commits === 0) result = { ...result, outcome: 'failed', summary: `Reported done but committed nothing. ${result.summary}` }
      const decision = pushDecision(check, diff.commits)
      if (decision === 'blocked') result = { ...result, outcome: 'failed', summary: `Not pushed: ${check.blockers.join('; ')}. ${result.summary}` }
      else if (decision === 'hold') {
        const kept = holdOnMini(dir, state, `${night}-${short}`, spec.workdir)
        const why = check.holds.join('; ')
        log(`${short}: held on the mini: ${why}`)
        cc.update(item.id, `Mainline lane held this on the mini, not pushed: the diff ${why}. A workflow the lane wrote would run on GitHub with the repo's secrets before anyone reviewed it, so a person looks first. The work is at ${kept} (commit ${sha.slice(0, 8)} on ${branch}). Review it there, then push the branch by hand; or drop that change from the item and set it approved again. ${result.summary}`.slice(0, 3800), 'triaged', config.actor)
        reports.push({ id: item.id, title: item.title, outcome: 'held', detail: `${why}; kept at ${kept}`, stats })
        continue
      }
      if (result.outcome === 'done') {
        const t = await runTests({ dir, workdir: spec.workdir, command: testCommand, state, runDir, short, deadline: new Date(Math.min(Date.now() + config.testMinutes * 60_000, hardStop.getTime() + 5 * 60_000)) })
        log(`${short}: tests ${t.ok ? 'passed' : 'FAILED'}`)
        const tests = `${result.tests ?? 'not reported'}. Runner: ${t.summary}`
        result = t.ok ? { ...result, tests } : { ...result, outcome: 'failed', tests, summary: `No PR: ${t.summary}. ${result.summary}` }
      }
      // From the pristine repo, to the URL built from config.json, as the SHA from the bundle.
      const push = async () => {
        if (decision !== 'push') return false
        const r = await pushWork({ pristine, pristineSnapshot, repo: spec.repo, config, sha, branch, ...WORK_GIT })
        if (!r.ok) log(`${short}: push failed${r.timedOut ? ' (timed out)' : ''}: ${r.err.slice(0, 300)}`)
        return r.ok
      }

      if (result.outcome === 'done') {
        if (!(await push())) result = { ...result, outcome: 'failed', summary: `Could not push the branch. ${result.summary}` }
        else {
          const bodyFile = path.join(runDir, `pr-${short}.md`)
          writeFileSync(bodyFile, prBody(item, spec, result, stats, { flags: check.flags, strategyMemo: memo, sessionUrl: SESSION_URL }))
          // Run from runDir, not the clone: with --repo and --head gh needs no local repo, so it never reads the model's .git.
          const pr = await run(GH ?? 'gh', ['pr', 'create', '--repo', spec.repo, '--base', 'main', '--head', branch, '--title', `${item.title} (Mainline lane)`.slice(0, 200), '--body-file', bodyFile], { cwd: runDir, env: { HOME, PATH: BASE_PATH, LANG: 'en_US.UTF-8', GH_PROMPT_DISABLED: '1', GH_NO_UPDATE_NOTIFIER: '1', GIT_TERMINAL_PROMPT: '0' }, timeoutMs: 2 * 60_000 })
          if (!pr.ok) result = { ...result, outcome: 'failed', summary: `Branch ${branch} pushed but the PR did not open${pr.timedOut ? ' (timed out)' : ''}: ${pr.err.slice(0, 200)}` }
          else {
            const url = pr.out.split('\n').pop()
            attempts = clearAttempts(attempts, item.id); saveAttempts()
            cc.update(item.id, `Mainline lane opened ${url} (PR only, not merged). ${result.summary} Tests: ${result.tests}.`, 'review', config.actor)
            reports.push({ id: item.id, title: item.title, outcome: 'pr', pr: url, detail: check.flags.join('; '), stats })
          }
        }
      }
      if (result.outcome === 'blocked') {
        const pushed = await push()
        cc.update(item.id, `Mainline lane is blocked: ${result.question ?? result.summary}${pushed ? ` Partial work is on ${branch}.` : ''} Answer in a note and set it approved again; it expires in ${config.blockedExpiryDays} days otherwise.`, 'triaged', config.actor)
        reports.push({ id: item.id, title: item.title, outcome: 'blocked', detail: result.question ?? result.summary, stats })
      }
      if (result.outcome === 'failed') {
        const pushed = await push()
        const f = afterFailure(attempts, item.id, night, result.summary.slice(0, 300), config.maxFailures)
        attempts = f.state; saveAttempts()
        const where = pushed ? ` Work so far is on ${branch}.` : ''
        if (f.park) {
          cc.update(item.id, `Mainline lane failed again and parked it: ${result.summary}${where}`, 'deferred', config.actor)
          reports.push({ id: item.id, title: item.title, outcome: 'parked', detail: result.summary, stats })
        } else {
          cc.update(item.id, `Mainline lane failed (attempt ${f.failures}); it retries next run: ${result.summary}${where}`, 'approved', config.actor)
          reports.push({ id: item.id, title: item.title, outcome: 'failed', detail: result.summary, stats })
        }
      }
    } catch (e) {
      const msg = String(e.message).slice(0, 300)
      log(`ERROR: ${short}: ${e.stack ?? msg}`)
      cc.update(item.id, `Mainline lane hit a runner error and left it queued: ${msg}`, 'approved', config.actor)
      reports.push({ id: item.id, title: item.title, outcome: 'failed', detail: `runner error: ${msg}` })
    } finally {
      // Every path out of an item, `continue` included. A held clone was already moved away.
      await killProcessesIn([dir, itemTmp.dir])
      rmSync(dir, { recursive: true, force: true })
      rmSync(path.join(runDir, `pristine-${short}.git`), { recursive: true, force: true })
      rmSync(path.join(runDir, `out-${short}`), { recursive: true, force: true })
      rmSync(path.join(runDir, `work-${short}.verified.bundle`), { force: true })
      itemTmp.cleanup(); TMPS.delete(itemTmp); TMP = RUN_TMP
    }
  }
  if (stopReason) extra.push(`Stopped early: ${stopReason}.`)

  // 4. Report, one-line summary, history; fail loudly.
  const verdict = nightVerdict(reports, validCount, fatal)
  const held = validCount > 0 && picked.length === 0 && !dryRun
  laneState.holdNights = held ? (laneState.holdNights ?? 0) + 1 : 0
  if (held && laneState.holdNights >= config.holdAlertNights) {
    extra.push(`**${validCount} item(s) have waited ${laneState.holdNights} nights without running** (${gate.go ? plan.reason : gate.reason}).`)
    cc.alert(`Mainline lane: ${validCount} item(s) held ${laneState.holdNights} nights`, `Queued Mainline items have not run for ${laneState.holdNights} nights. Last reason: ${gate.go ? plan.reason : gate.reason}. Report: ${path.join(state, 'latest.md')}`, config)
  }
  if (!verdict.ok) cc.alert(`Mainline lane ${night}: queued work produced nothing`, `${verdict.why}. Report: ${path.join(state, 'latest.md')}. Logs: ${runDir}`, config)

  const historyFile = path.join(state, 'history.jsonl')
  const entry = { at: new Date().toISOString(), night, verdict: verdict.label, prs: reports.filter((r) => r.outcome === 'pr').length, blocked: reports.filter((r) => r.outcome === 'blocked').length, failed: reports.filter((r) => ['failed', 'parked'].includes(r.outcome)).length, codexCalls, claudeUtilization: claudeUsage?.utilization ?? null, dryRun }
  if (!dryRun) appendFileSync(historyFile, JSON.stringify(entry) + '\n')
  const history = existsSync(historyFile) ? readFileSync(historyFile, 'utf8').split('\n').filter(Boolean).map((l) => { try { return JSON.parse(l) } catch { return null } }) : []
  const weekStart = claudeUsage ? new Date(claudeUsage.resetsAt.getTime() - 7 * 86_400_000) : new Date(Date.now() - 7 * 86_400_000)
  const week = weekTotals(history, weekStart)

  const report = renderReport({ night, runnerSha, gate, plan, claudeUsage, codexUsage, reports, extra, verdict })
  const line = summaryLine({ night, verdict, reports, claudeUsage, codexUsage, week, gate, plan })
  writeFileSync(path.join(runDir, 'report.md'), report)
  if (!dryRun) {
    writeFileSync(path.join(state, 'latest.md'), report)
    writeFileSync(path.join(state, 'summary.txt'), line + '\n')
    writeFileSync(statePath, JSON.stringify(laneState, null, 2))
  }
  log(line)
  if (!verdict.ok) process.exit(1)
}

main().catch((e) => { log(`ERROR: ${e?.stack ?? e}`); process.exit(1) })
