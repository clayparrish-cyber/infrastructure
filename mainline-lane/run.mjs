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
import { appendFileSync, closeSync, cpSync, existsSync, mkdirSync, openSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  LANE_TMP, afterFailure, branchName, canStart, checkDiff, claudeSettings, clearAttempts, expiredBlocked, gtGate,
  itemDeadline, localDate, nextAt, nightOf, nightVerdict, parseClaudeRateLimit, parseGtReport, parseResult, parseSpec,
  parseStreamResult, pickItems, planNight, prBody, promptVars, renderPrompt, renderReport, resolveTestCommand,
  sandboxEnv, shouldStopForUsage, strategyPrompt, summaryLine, testProfile, weekTotals, codexAllowed,
} from './lib.mjs'
import { latestCodexUsage, loadConfig, makeImage, strategyMemo } from './codex.mjs'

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

function sh(cmd, args, cwd, opts = {}) {
  const r = spawnSync(cmd, args, { cwd, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, timeout: opts.timeoutMs, env: opts.env ?? process.env })
  return { ok: r.status === 0, out: (r.stdout ?? '').trim(), err: (r.stderr ?? '').trim() }
}
// Hooks off for every git call the runner makes: a model could plant one, and push runs unsandboxed.
const git = (cwd, ...args) => sh('git', ['-c', 'core.hooksPath=/dev/null', ...args], cwd)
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

function resetTmp() { rmSync(LANE_TMP, { recursive: true, force: true }); mkdirSync(LANE_TMP, { mode: 0o700 }) }
const envFor = () => sandboxEnv({ home: HOME, user: process.env.USER ?? '', nodeBin: path.dirname(process.execPath) })

async function runClaude({ cwd, prompt, model, effort, maxTurns, tools, settingsFile, logFile, deadline }) {
  resetTmp()
  const args = [
    '--model', model, ...(effort ? ['--effort', effort] : []), '-p', prompt,
    '--permission-mode', 'dontAsk', ...(settingsFile ? ['--settings', settingsFile] : []),
    '--setting-sources', 'project', '--strict-mcp-config', '--mcp-config', '{"mcpServers":{}}',
    '--disable-slash-commands', '--tools', tools,
    '--max-turns', String(maxTurns), '--no-session-persistence', '--output-format', 'stream-json', '--verbose',
  ]
  const fd = openSync(logFile, 'w')
  const child = spawn(CLAUDE, args, { cwd, env: envFor(), stdio: ['ignore', fd, fd] })
  let killed = false
  const timer = setTimeout(() => { killed = true; child.kill('SIGTERM'); setTimeout(() => child.kill('SIGKILL'), 10_000).unref() }, Math.max(60_000, deadline.getTime() - Date.now()))
  await new Promise((resolve) => { child.on('close', resolve); child.on('error', resolve) })
  clearTimeout(timer)
  closeSync(fd)
  const text = existsSync(logFile) ? readFileSync(logFile, 'utf8') : ''
  return { killed, stats: parseStreamResult(text), usage: parseClaudeRateLimit(text) }
}

/** A one-turn haiku call whose stream carries the weekly rate_limit_event. Costs a few cents equivalent. */
async function readClaudeUsage(runDir) {
  const dir = path.join(LANE_TMP + '-usage'); mkdirSync(dir, { recursive: true })
  const r = await runClaude({ cwd: dir, prompt: 'Reply with the word ok.', model: 'haiku', maxTurns: 1, tools: '', logFile: path.join(runDir, 'usage-probe.log'), deadline: new Date(Date.now() + 2 * 60_000) })
  rmSync(dir, { recursive: true, force: true })
  return r.usage
}

/** The runner's own test run on the committed work, under the Seatbelt profile. */
async function runTests({ dir, workdir, command, state, runDir, short, deadline }) {
  resetTmp()
  const profile = path.join(runDir, `test-${short}.sb`)
  writeFileSync(profile, testProfile({ clone: dir, home: HOME, stateDir: state }))
  const logFile = path.join(runDir, `test-${short}.log`)
  const fd = openSync(logFile, 'w')
  const child = spawn('/usr/bin/sandbox-exec', ['-f', profile, '/bin/sh', '-c', command], { cwd: path.join(dir, workdir), env: envFor(), stdio: ['ignore', fd, fd] })
  let timedOut = false
  const timer = setTimeout(() => { timedOut = true; child.kill('SIGTERM'); setTimeout(() => child.kill('SIGKILL'), 10_000).unref() }, Math.max(60_000, deadline.getTime() - Date.now()))
  const code = await new Promise((resolve) => { child.on('close', resolve); child.on('error', () => resolve(-1)) })
  clearTimeout(timer)
  closeSync(fd)
  const tail = readFileSync(logFile, 'utf8').replace(/\x1b\[[0-9;]*m/g, '').slice(-600)
  const ok = code === 0 && !timedOut
  return { ok, summary: ok ? `\`${command}\` passed (runner, sandboxed)` : timedOut ? `\`${command}\` did not finish in time` : `\`${command}\` failed (exit ${code}): ${tail}` }
}

/** Fresh blob-less clone from GitHub, branch off main, deps installed before the model touches it. */
function prepareClone(repo, dir, branch, workdir) {
  rmSync(dir, { recursive: true, force: true })
  mkdirSync(path.dirname(dir), { recursive: true })
  let r = sh('git', ['clone', '-q', '--filter=blob:none', `https://github.com/${repo}.git`, dir], path.dirname(dir), { timeoutMs: 10 * 60_000 })
  if (!r.ok) throw new Error(`git clone ${repo} failed: ${r.err.slice(0, 200)}`)
  r = git(dir, 'checkout', '-q', '-b', branch)
  if (!r.ok) throw new Error(`git checkout failed: ${r.err}`)
  appendFileSync(path.join(dir, '.git/info/exclude'), '\n.ml/\n')
  mkdirSync(path.join(dir, '.ml'), { recursive: true })
  const wd = path.join(dir, workdir)
  if (!existsSync(wd)) throw new Error(`metadata.workdir ${workdir} does not exist in ${repo}`)
  if (existsSync(path.join(wd, 'package-lock.json'))) {
    r = sh('npm', ['ci', '--no-audit', '--no-fund'], wd, { timeoutMs: 15 * 60_000 })
    if (!r.ok) throw new Error(`npm ci failed in ${workdir}: ${r.err.slice(-300)}`)
  }
  return git(dir, 'rev-parse', 'HEAD').out
}

function diffOf(dir, base) {
  const files = git(dir, 'diff', '--name-only', base, 'HEAD').out.split('\n').filter(Boolean)
  const added = git(dir, 'diff', '-U0', base, 'HEAD').out.split('\n').filter((l) => l.startsWith('+') && !l.startsWith('+++'))
  const commits = Number(git(dir, 'rev-list', '--count', `${base}..HEAD`).out) || 0
  return { files, added, commits }
}

function gtLockAlive(gtState) {
  const lock = path.join(gtState, 'lock')
  if (!existsSync(lock)) return false
  const pid = Number(readFileSync(path.join(lock, 'pid'), 'utf8').trim() || 0)
  if (!pid) return true
  try { process.kill(pid, 0); return true } catch { return false }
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
  const runnerSha = git(runner, 'rev-parse', 'HEAD').out || 'unknown'
  log(`night ${night}, runner ${runnerSha.slice(0, 8)}, hard stop ${hardStop.toLocaleString()}${dryRun ? ' (dry run)' : ''}`)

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

  let stopReason = null
  for (const item of picked) {
    const spec = valid.find((v) => v.item.id === item.id).spec
    const short = item.id.slice(0, 8)
    if (stopReason) { reports.push({ id: item.id, title: item.title, outcome: 'skipped', detail: `${stopReason}; stays queued` }); continue }
    if (!canStart(new Date(), hardStop, config)) { reports.push({ id: item.id, title: item.title, outcome: 'skipped', detail: `too close to the ${config.hardStop} stop; stays queued` }); continue }
    if (gtLockAlive(gtState)) { stopReason = "GT's night build started"; reports.push({ id: item.id, title: item.title, outcome: 'skipped', detail: `${stopReason}; stays queued` }); continue }

    const branch = branchName(item.id, item.title, runStart)
    const dir = path.join(state, 'work', `${night}-${short}`)
    try {
      const base = prepareClone(spec.repo, dir, branch, spec.workdir)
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
      const { killed, stats, usage } = await runClaude({ cwd: dir, prompt, model: config.model, effort: config.effort, maxTurns: config.maxTurns, tools: 'Read,Grep,Glob,Edit,Write,Bash', settingsFile, logFile: path.join(runDir, `claude-${short}.log`), deadline })
      log(`${short}: model run ended: ${stats ? `${stats.subtype}, ${stats.turns} turns, ${stats.minutes} min` : 'no result line'}${killed ? ' (killed at deadline)' : ''}`)
      stopReason = shouldStopForUsage(usage, plan)

      let result = parseResult(existsSync(path.join(dir, '.ml/result.json')) ? readFileSync(path.join(dir, '.ml/result.json'), 'utf8') : null)
      if (!result) result = { outcome: 'failed', summary: killed ? 'Stopped at the time limit before it reported a result.' : `The run ended without a result file (${stats?.subtype ?? 'no result line'}).` }
      if (git(dir, 'status', '--porcelain').out) {
        git(dir, 'add', '-A')
        git(dir, 'commit', '-q', '-m', 'Mainline lane: work left uncommitted when the run ended\n\nCo-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>')
      }
      const diff = diffOf(dir, base)
      const check = checkDiff(diff.files, diff.added)
      // Empty is failure: "done" with nothing committed did not happen.
      if (result.outcome === 'done' && diff.commits === 0) result = { ...result, outcome: 'failed', summary: `Reported done but committed nothing. ${result.summary}` }
      if (check.blockers.length) result = { ...result, outcome: 'failed', summary: `Held on the mini, not pushed: ${check.blockers.join('; ')}. ${result.summary}` }
      if (result.outcome === 'done') {
        const t = await runTests({ dir, workdir: spec.workdir, command: testCommand, state, runDir, short, deadline: new Date(Math.min(Date.now() + config.testMinutes * 60_000, hardStop.getTime() + 5 * 60_000)) })
        log(`${short}: tests ${t.ok ? 'passed' : 'FAILED'}`)
        const tests = `${result.tests ?? 'not reported'}. Runner: ${t.summary}`
        result = t.ok ? { ...result, tests } : { ...result, outcome: 'failed', tests, summary: `No PR: ${t.summary}. ${result.summary}` }
      }
      const push = () => {
        if (diff.commits === 0 || check.blockers.length) return false
        const r = git(dir, 'push', '-q', 'origin', `HEAD:refs/heads/${branch}`)
        if (!r.ok) log(`${short}: push failed: ${r.err.slice(0, 300)}`)
        return r.ok
      }

      if (result.outcome === 'done') {
        if (!push()) result = { ...result, outcome: 'failed', summary: `Could not push the branch. ${result.summary}` }
        else {
          const bodyFile = path.join(runDir, `pr-${short}.md`)
          writeFileSync(bodyFile, prBody(item, spec, result, stats, { flags: check.flags, strategyMemo: memo, sessionUrl: SESSION_URL }))
          const pr = sh('gh', ['pr', 'create', '--repo', spec.repo, '--base', 'main', '--head', branch, '--title', `${item.title} (Mainline lane)`.slice(0, 200), '--body-file', bodyFile], dir)
          if (!pr.ok) result = { ...result, outcome: 'failed', summary: `Branch ${branch} pushed but the PR did not open: ${pr.err.slice(0, 200)}` }
          else {
            const url = pr.out.split('\n').pop()
            attempts = clearAttempts(attempts, item.id); saveAttempts()
            cc.update(item.id, `Mainline lane opened ${url} (PR only, not merged). ${result.summary} Tests: ${result.tests}.`, 'review', config.actor)
            reports.push({ id: item.id, title: item.title, outcome: 'pr', pr: url, detail: check.flags.join('; '), stats })
          }
        }
      }
      if (result.outcome === 'blocked') {
        const pushed = push()
        cc.update(item.id, `Mainline lane is blocked: ${result.question ?? result.summary}${pushed ? ` Partial work is on ${branch}.` : ''} Answer in a note and set it approved again; it expires in ${config.blockedExpiryDays} days otherwise.`, 'triaged', config.actor)
        reports.push({ id: item.id, title: item.title, outcome: 'blocked', detail: result.question ?? result.summary, stats })
      }
      if (result.outcome === 'failed') {
        const pushed = push()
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
    }
    rmSync(dir, { recursive: true, force: true })
  }
  if (stopReason) extra.push(`Stopped early: ${stopReason}.`)

  // 4. Report, one-line summary, history; fail loudly.
  const verdict = nightVerdict(reports, validCount)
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
