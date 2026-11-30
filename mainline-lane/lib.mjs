/**
 * Mainline build lane (CC 7a2a9776): pure logic for run.mjs. No I/O here, so it is all testable.
 *
 * A nightly runner on the mac mini that spends unused weekly Claude + ChatGPT capacity on
 * Mainline items, after GT's night build is done. GT keeps first call on tokens.
 * Lessons from the Feb-Aug fleet (11/29): every item has an owner and a check; a green run with
 * no output is a failure; anything waiting on Clay expires.
 */

// ── Spec gate ──

function stringList(v) {
  if (v === undefined || v === null) return []
  if (!Array.isArray(v)) return null
  const out = v.map((x) => (typeof x === 'string' ? x.trim() : '')).filter((x) => x.length > 0)
  return out.length === v.length ? out : null
}

/** Test commands the lane will run. Anything else must be added here by PR. */
const TEST_COMMAND = /^(npm (test|run [\w:.-]+)|npm --prefix [\w./-]+ (test|run [\w:.-]+)|npx (vitest|jest|tsc|playwright)( [\w./=:-]+)*|node --test( [\w./*=-]+)*)$/

export function safeRelPath(p) {
  return typeof p === 'string' && p.length > 0 && p.length < 200 && !p.startsWith('/') && !p.split('/').includes('..') && /^[\w./-]+$/.test(p)
}

/**
 * Reads the build spec from an item. Needs a Mainline project, a known repo, decisions and
 * acceptance (the night build's gate), and a check: the repo's `npm test` or metadata.test_command.
 * `hasNpmTest` is unknown until the clone exists, so the runner calls requireCheck() after cloning.
 */
export function parseSpec(item, config) {
  const m = item.metadata ?? {}
  const problems = []
  if (!config.projects.includes(item.project)) problems.push(`project "${item.project}" is not in the Mainline set (${config.projects.join(', ')})`)
  const repoKey = typeof m.repo === 'string' ? m.repo.trim() : ''
  const repo = config.repos[repoKey]
  if (!repoKey) problems.push('metadata.repo is missing')
  else if (!repo) problems.push(`metadata.repo "${repoKey}" is not a Mainline repo the lane knows (config.json repos)`)
  const lists = {
    decisions: stringList(m.decisions),
    scope: stringList(m.scope),
    out_of_scope: stringList(m.out_of_scope),
    acceptance: stringList(m.acceptance),
  }
  for (const [k, v] of Object.entries(lists)) if (v === null) problems.push(`metadata.${k} must be a list of non-blank strings`)
  if (lists.decisions && lists.decisions.length === 0) problems.push('metadata.decisions is empty: the lane needs the decisions already made')
  if (lists.acceptance && lists.acceptance.length === 0) problems.push('metadata.acceptance is empty: the lane needs to know what done looks like')
  let testCommand = null
  if (m.test_command !== undefined) {
    if (typeof m.test_command !== 'string' || !TEST_COMMAND.test(m.test_command.trim())) problems.push('metadata.test_command must be an npm test/run, npx vitest|jest|tsc|playwright, or node --test command')
    else testCommand = m.test_command.trim()
  }
  let workdir = '.'
  if (m.workdir !== undefined) {
    if (!safeRelPath(m.workdir)) problems.push('metadata.workdir must be a relative path inside the repo')
    else workdir = m.workdir.replace(/\/+$/, '')
  }
  let strategyGate = null
  if (m.strategy_gate !== undefined) {
    if (m.strategy_gate !== 'launch' && m.strategy_gate !== 'day30') problems.push('metadata.strategy_gate must be "launch" or "day30"')
    else strategyGate = m.strategy_gate
  }
  const images = []
  if (m.images !== undefined) {
    if (!Array.isArray(m.images)) problems.push('metadata.images must be a list of {path, brief}')
    else for (const img of m.images) {
      if (!img || !safeRelPath(img.path) || !/\.(png|jpe?g|webp)$/i.test(img.path) || typeof img.brief !== 'string' || !img.brief.trim()) {
        problems.push('each metadata.images entry needs a relative .png/.jpg/.webp path and a brief'); break
      }
      images.push({ path: img.path, brief: img.brief.trim().slice(0, 4000) })
    }
  }
  if (problems.length) return { ok: false, problems }
  return {
    ok: true,
    spec: {
      repo, decisions: lists.decisions, scope: lists.scope, outOfScope: lists.out_of_scope, acceptance: lists.acceptance,
      testCommand, workdir, strategyGate, images,
    },
  }
}

/** The check every item must have. Null = no check, so the item cannot run. */
export function resolveTestCommand(spec, packageJson) {
  if (spec.testCommand) return spec.testCommand
  try {
    const pkg = JSON.parse(packageJson ?? '')
    const t = pkg?.scripts?.test
    if (typeof t === 'string' && t.trim() && !/no test specified/.test(t)) return 'npm test'
  } catch { /* no package.json */ }
  return null
}

const PRIORITY_RANK = { critical: 0, high: 1, medium: 2, low: 3 }

/** Highest priority first, then oldest first. */
export function pickItems(items, limit) {
  return [...items]
    .sort((a, b) => {
      const pa = PRIORITY_RANK[a.priority ?? 'medium'] ?? 2
      const pb = PRIORITY_RANK[b.priority ?? 'medium'] ?? 2
      return pa !== pb ? pa - pb : String(a.created_at).localeCompare(String(b.created_at))
    })
    .slice(0, Math.max(0, limit))
}

// ── Time ──

function hm(s) { const [h, m] = s.split(':').map(Number); return { h, m } }

export function localDate(d) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

/** The night a moment belongs to: before noon counts as the previous evening's night. */
export function nightOf(now) {
  const d = new Date(now)
  if (d.getHours() < 12) d.setDate(d.getDate() - 1)
  return localDate(d)
}

/** The next occurrence of local `HH:MM` after `from`. */
export function nextAt(from, at) {
  const { h, m } = hm(at)
  const d = new Date(from)
  d.setHours(h, m, 0, 0)
  if (d.getTime() <= from.getTime()) d.setDate(d.getDate() + 1)
  return d
}

/** Model runs are killed by this: the item limit, or early enough that the tests fit before the stop. */
export function itemDeadline(now, hardStop, config) {
  return new Date(Math.min(now.getTime() + config.itemMinutes * 60_000, hardStop.getTime() - config.testMinutes * 60_000))
}

export function canStart(now, hardStop, config) {
  return hardStop.getTime() - now.getTime() >= config.minStartMinutes * 60_000
}

export function slugify(s) {
  return s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40).replace(/-+$/, '')
}

export function branchName(id, title, night) {
  const mmdd = `${String(night.getMonth() + 1).padStart(2, '0')}${String(night.getDate()).padStart(2, '0')}`
  return `mainline-lane/${id.slice(0, 8)}-${slugify(title) || 'item'}-${mmdd}`
}

// ── GT first ──

/** Date and CC ids (8 chars) from GT's latest.md. */
export function parseGtReport(text) {
  if (!text) return { night: null, ids: [] }
  const night = /^# Night build, (\d{4}-\d{2}-\d{2})/m.exec(text)?.[1] ?? null
  const ids = [...text.matchAll(/CC ([0-9a-f]{8})/g)].map((m) => m[1])
  return { night, ids }
}

/**
 * Whether the lane may start now. GT's night build owns the evening: the lane waits while GT's
 * lock is held, waits until GT has had its chance to start, and does not run while any approved
 * GT item is still queued (one GT's run tonight has not already handled).
 * Returns { go, wait, reason }: wait = check again later; go false and wait false = skip tonight.
 */
export function gtGate({ now, lockAlive, report, approvedGtIds, config }) {
  if (lockAlive) return { go: false, wait: true, reason: "GT's night build is running" }
  const night = nightOf(now)
  const ranTonight = report.night === night
  if (!ranTonight) {
    const { h, m } = hm(config.gt.startsAt)
    const start = new Date(now); start.setHours(h, m, 0, 0)
    if (now.getHours() < 12) start.setDate(start.getDate() - 1)
    const graceEnd = new Date(start.getTime() + config.gt.graceMinutes * 60_000)
    if (now < graceEnd) return { go: false, wait: true, reason: "GT's night build has not run yet tonight" }
  }
  const handled = ranTonight ? new Set(report.ids) : new Set()
  const queued = approvedGtIds.filter((id) => !handled.has(id.slice(0, 8)))
  if (queued.length) return { go: false, wait: false, reason: `${queued.length} GT item(s) still queued for the night build (${queued.map((i) => i.slice(0, 8)).join(', ')}); GT goes first` }
  return { go: true, wait: false, reason: ranTonight ? "GT's night build finished tonight with nothing left queued" : 'GT did not run tonight and has nothing queued' }
}

/**
 * Whether GT's lock is held. A lock dir with no readable pid file counts as held (GT writes the pid
 * just after it takes the lock), unless the dir is older than staleHours: then a dead run left it.
 */
export function gtLockHeld({ exists, pidText, pidAlive, ageHours, staleHours = 12 }) {
  if (!exists) return false
  const pid = Number(String(pidText ?? '').trim() || 0)
  if (!Number.isInteger(pid) || pid <= 0) return !(ageHours > staleHours)
  return pidAlive(pid)
}

// ── Pacing ──

/**
 * The weekly usage Claude Code reports. `claude -p --output-format stream-json --verbose` prints a
 * `rate_limit_event` line with the seven-day window's utilization (0-1) and reset time (verified
 * 11/29/26 on 2.1.322). Returns the last one in the text, or null.
 */
export function parseClaudeRateLimit(text) {
  let found = null
  for (const line of String(text ?? '').split('\n')) {
    if (!line.includes('"rate_limit_event"')) continue
    try {
      const d = JSON.parse(line)
      if (d.type !== 'rate_limit_event' || !d.rate_limit_info) continue
      const i = d.rate_limit_info
      const week = i.unifiedWindows?.seven_day
      const utilization = typeof week?.utilization === 'number' ? week.utilization : (typeof i.utilization === 'number' ? i.utilization : null)
      const resetsAt = typeof week?.resetsAt === 'number' ? week.resetsAt : (typeof i.resetsAt === 'number' ? i.resetsAt : null)
      if (utilization === null || resetsAt === null) continue
      // Only a hard stop counts: 'allowed_warning' and other soft states must not kill a healthy build.
      const blocked = i.status === 'rejected' || Object.values(i.unifiedWindows ?? {}).some((w) => w && w.status === 'rejected')
      found = { utilization, resetsAt: new Date(resetsAt * 1000), status: i.status ?? 'unknown', usingOverage: i.isUsingOverage === true, blocked }
    } catch { /* not JSON */ }
  }
  return found
}

/**
 * The weekly usage Codex records. Every `codex exec` session writes a rollout file under
 * ~/.codex/sessions/YYYY/MM/DD/ whose token_count lines carry rate_limits.primary
 * {used_percent, window_minutes: 10080, resets_at} (verified 11/29/26, codex-cli 0.155).
 */
export function parseCodexRateLimits(text) {
  let found = null
  for (const line of String(text ?? '').split('\n')) {
    if (!line.includes('"rate_limits"')) continue
    try {
      const d = JSON.parse(line)
      const p = d.payload?.rate_limits?.primary
      if (!p || typeof p.used_percent !== 'number' || typeof p.resets_at !== 'number') continue
      found = { usedPercent: p.used_percent, windowMinutes: p.window_minutes ?? null, resetsAt: new Date(p.resets_at * 1000), at: d.timestamp ?? null, reached: d.payload.rate_limits.rate_limit_reached_type ?? null }
    } catch { /* skip */ }
  }
  return found
}

/**
 * How many items tonight. Behind pace near the reset = run more; ahead of pace = run less;
 * past the ceiling = hold (GT's day work needs the headroom). Never into overage: that is money.
 * Unreadable usage = hold.
 */
export function planNight(usage, now, config) {
  const p = config.pacing
  // No reading = no proof the account is outside overage: hold, never guess.
  if (!usage) return { mode: 'hold', maxItems: 0, reason: 'no rate_limit_event in the usage call; holding so nothing can run into paid overage' }
  if (usage.usingOverage || usage.blocked) return { mode: 'hold', maxItems: 0, reason: `Claude reports ${usage.usingOverage ? 'overage in use' : `status ${usage.status}`}; nothing runs` }
  const hoursLeft = Math.max(0, (usage.resetsAt.getTime() - now.getTime()) / 3_600_000)
  const elapsed = Math.min(1, Math.max(0, 1 - hoursLeft / 168))
  const ceiling = hoursLeft <= p.finalHours ? p.ceilingFinal : p.ceiling
  const pct = (x) => `${Math.round(x * 100)}%`
  const base = `week ${pct(usage.utilization)} used, ${pct(elapsed)} of the week gone, resets in ${Math.round(hoursLeft)} h`
  if (usage.utilization >= ceiling) return { mode: 'hold', maxItems: 0, ceiling, reason: `${base}; at the ${pct(ceiling)} ceiling` }
  const behind = usage.utilization < elapsed - p.paceMargin
  if (behind && hoursLeft <= p.surgeHours) return { mode: 'surge', maxItems: p.surgeItems, ceiling, reason: `${base}; behind pace near the reset, surge` }
  if (usage.utilization > elapsed + p.paceMargin) return { mode: 'ahead', maxItems: p.aheadItems, ceiling, reason: `${base}; ahead of pace` }
  return { mode: 'normal', maxItems: p.normalItems, ceiling, reason: `${base}; on pace` }
}

/** Mid-run check after each item, from the build log's own rate_limit_event. */
export function shouldStopForUsage(usage, plan) {
  if (!usage) return null
  if (usage.usingOverage || usage.blocked) return `Claude reports ${usage.usingOverage ? 'overage in use' : `status ${usage.status}`}`
  if (plan.ceiling !== undefined && usage.utilization >= plan.ceiling) return `weekly usage reached ${Math.round(usage.utilization * 100)}%, the ${Math.round(plan.ceiling * 100)}% ceiling`
  return null
}

/**
 * The watch on a running `claude -p`: a reason to stop it now when one stream line is a
 * rate_limit_event saying overage is in use or a window is no longer allowed. Paid overage is money.
 */
export function overageStop(line) {
  if (!line.includes('"rate_limit_event"')) return null
  let i
  try { const d = JSON.parse(line); if (d?.type !== 'rate_limit_event') return null; i = d.rate_limit_info } catch { return null }
  if (!i) return null
  if (i.isUsingOverage === true) return 'Claude reports overage in use'
  if (i.status === 'rejected' || Object.values(i.unifiedWindows ?? {}).some((w) => w?.status === 'rejected')) return 'Claude reports status rejected'
  return null
}

/** Whether a Codex call may run. Unknown usage is allowed; the per-night call cap still applies. */
export function codexAllowed(usage, callsSoFar, now, config) {
  const c = config.codex
  if (callsSoFar >= c.maxCallsPerNight) return { ok: false, why: `Codex call cap of ${c.maxCallsPerNight} reached tonight` }
  if (!usage) return { ok: true, why: 'Codex usage unknown; within the call cap' }
  if (usage.reached) return { ok: false, why: `Codex reports limit reached (${usage.reached})` }
  const hoursLeft = (usage.resetsAt.getTime() - now.getTime()) / 3_600_000
  const ceiling = hoursLeft <= c.finalHours ? c.ceilingFinalPercent : c.ceilingPercent
  if (usage.usedPercent >= ceiling) return { ok: false, why: `Codex week ${usage.usedPercent}% used, at the ${ceiling}% ceiling` }
  return { ok: true, why: `Codex week ${usage.usedPercent}% used` }
}

// ── Codex commands (ChatGPT subscription; never the default ultra effort) ──

export function codexArgs({ effort, sandbox, outFile, prompt }) {
  if (!['low', 'medium', 'high'].includes(effort)) throw new Error(`codex effort must be low, medium or high, not ${effort}`)
  const args = ['exec', '--skip-git-repo-check', '-s', sandbox, '-c', `model_reasoning_effort=${effort}`]
  if (outFile) args.push('-o', outFile)
  args.push(prompt)
  return args
}

export function imagePrompt(brief, fileName) {
  return [
    'Generate one image with your image tool and save it in the current directory as',
    `\`${fileName}\`. Do not create or change any other file. Brief:`,
    '',
    brief,
    '',
    'No text in the image unless the brief asks for it. No real brand names, logos or people.',
  ].join('\n')
}

export function strategyPrompt(item, spec, gate) {
  const which = gate === 'day30'
    ? 'Day-30 keep-or-kill call. The bar is a paying signal: keep only if someone paid anything, or ad cost per signup beat the target set at launch.'
    : 'Launch check, before any money is spent. Judge the plan, the 30-day test and the paying signal.'
  return [
    'You are an independent strategy reviewer for Mainline Apps, a two-person studio that tests small web products for 30 days each.',
    which,
    'Write a short memo (under 400 words): your verdict in one line first, then the 3 biggest risks, then what you would change.',
    'Mark any market claim you cannot source as UNVERIFIED. Do not edit any files.',
    '',
    `Item: ${item.title}`,
    (item.description ?? '').slice(0, 4000),
    '',
    'Decisions made:', ...spec.decisions.map((d) => `- ${d}`),
    'Done means:', ...spec.acceptance.map((d) => `- ${d}`),
  ].join('\n')
}

/** PNG, JPEG or WebP by magic bytes. */
export function isImage(buf) {
  if (!buf || buf.length < 12) return false
  if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) return true
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return true
  return buf.subarray(0, 4).toString('latin1') === 'RIFF' && buf.subarray(8, 12).toString('latin1') === 'WEBP'
}

// ── Diff checks (before anything leaves the mini) ──

const SECRET_FILE = [/(^|\/)\.env(\.[^/]*)?$/, /\.pem$/, /\.p12$/, /(^|\/)id_(rsa|ed25519|ecdsa)$/, /(^|\/)runner\.env$/]
const SECRET_FILE_OK = [/(^|\/)\.env\.example$/, /(^|\/)\.env\.sample$/]
const SECRET_TEXT = [
  ['GitHub token', /\b(gh[pousr]_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{30,})/],
  ['Anthropic key', /\bsk-ant-[A-Za-z0-9_-]{20,}/],
  ['API secret key', /\bsk-(live|proj|test)?[A-Za-z0-9_-]{32,}/],
  ['Stripe live key', /\b(sk|rk)_live_[A-Za-z0-9]{16,}/],
  ['AWS key', /\bAKIA[0-9A-Z]{16}\b/],
  ['Slack token', /\bxox[abposr]-[A-Za-z0-9-]{10,}/],
  ['private key', /-----BEGIN [A-Z ]*PRIVATE KEY-----/],
  ['database URL with a password', /\bpostgres(ql)?:\/\/[^:\s/'"]+:[^@\s'"]{6,}@/],
]
/**
 * Paths that are held on the mini (not pushed) for a person to look at first. A workflow the model
 * wrote would run on GitHub with the repo's secrets before anyone reviewed it; .gitattributes and
 * .gitmodules change what git runs on checkout.
 */
const HOLD_PATHS = [
  ['a GitHub workflow', /^\.github\/(workflows|actions)\//],
  ['git attributes', /(^|\/)\.gitattributes$/],
  ['git submodules', /(^|\/)\.gitmodules$/],
  // Read by the lane itself on a later night, outside the sandbox: `claude -p --setting-sources
  // project` loads .claude/ settings (hooks run unsandboxed) and .mcp.json; `npm ci` reads .npmrc.
  ['Claude Code settings', /(^|\/)\.claude\//],
  ['an MCP config', /(^|\/)\.mcp\.json$/],
  ['npm config', /(^|\/)\.npmrc$/],
  ['git hooks for people (husky)', /(^|\/)\.husky\//],
]
const FLAG_PATHS = [
  ['a database migration', /(^|\/)(migrations|supabase\/migrations)\//],
  ['a dependency manifest', /(^|\/)package(-lock)?\.json$/],
]

export function checkDiff(files, addedLines, { gitlinks = [], complete = true } = {}) {
  const blockers = []
  for (const f of files) if (SECRET_FILE.some((r) => r.test(f)) && !SECRET_FILE_OK.some((r) => r.test(f))) blockers.push(`the diff adds or changes ${f}, a secrets file`)
  for (const [label, re] of SECRET_TEXT) if (addedLines.some((l) => re.test(l))) blockers.push(`an added line looks like a ${label}`)
  const holds = []
  // A scan that did not see everything never passes.
  if (!complete) holds.push('is too large for the secret scan to read in full')
  if (gitlinks.length) holds.push(`adds a submodule link (gitlink: ${gitlinks.slice(0, 5).join(', ')})`)
  for (const [label, re] of HOLD_PATHS) { const hit = files.filter((f) => re.test(f)); if (hit.length) holds.push(`changes ${label} (${hit.slice(0, 5).join(', ')})`) }
  const flags = []
  for (const [label, re] of FLAG_PATHS) { const hit = files.find((f) => re.test(f)); if (hit) flags.push(`touches ${label} (${hit})`) }
  return { blockers, holds, flags }
}

/**
 * After the sandboxed export: 'unsafe' (the clone changed after the safety walk: hold, alert),
 * 'fail' (the work could not be taken out, e.g. a blob a blob:none clone never had: a counted
 * failure with the clone kept, so it cannot loop every night), or 'ok'.
 */
export function exportOutcome(ex) {
  if (ex?.changed) return 'unsafe'
  if (!ex?.ok) return 'fail'
  return 'ok'
}

/** What happens to a finished item's commits: 'push', 'hold' on the mini, 'blocked' (secrets), or 'none'. */
export function pushDecision(check, commits) {
  if (!commits) return 'none'
  if (check.blockers.length) return 'blocked'
  if (check.holds.length) return 'hold'
  return 'push'
}

// ── Attempts and expiry ──

export function afterFailure(state, id, night, reason, maxFailures) {
  const failures = (state[id]?.failures ?? 0) + 1
  return { state: { ...state, [id]: { failures, last: night, reason } }, park: failures >= maxFailures, failures }
}

export function clearAttempts(state, id) { const rest = { ...state }; delete rest[id]; return rest }

/** Items waiting on Clay (triaged, assigned to the lane) that have waited past the limit. */
export function expiredBlocked(items, now, days) {
  const cutoff = now.getTime() - days * 86_400_000
  return items.filter((i) => i.status === 'triaged' && Date.parse(i.updated_at ?? i.created_at) < cutoff)
}

// ── Sandbox probe (every night before the first build) ──

/** The last `<TAG> {json}` line inside a successful tool_result of a stream-json log, or null.
 * The runner trusts only this: a model can write a file, but cannot forge the tool's own output. */
export function taggedFromLog(log, tag) {
  let found = null
  const re = new RegExp(`${tag} (\\{.*\\})`)
  const texts = (c) => (typeof c === 'string' ? [c] : Array.isArray(c) ? c.map((x) => (typeof x?.text === 'string' ? x.text : '')) : [])
  for (const line of String(log ?? '').split('\n')) {
    if (!line.startsWith('{')) continue
    let d; try { d = JSON.parse(line) } catch { continue }
    if (d.type !== 'user' || !Array.isArray(d.message?.content)) continue
    for (const c of d.message.content) {
      if (c?.type !== 'tool_result' || c.is_error) continue
      for (const t of texts(c.content)) for (const l of t.split('\n')) {
        const m = re.exec(l); if (!m) continue
        try { found = JSON.parse(m[1]) } catch { /* not the tagged line */ }
      }
    }
  }
  return found
}

/** The last `<TAG> {json}` line in plain command output (the test sandbox's own probe run). */
export function taggedFromText(text, tag) {
  let found = null
  for (const l of String(text ?? '').split('\n')) {
    if (!l.startsWith(`${tag} {`)) continue
    try { found = JSON.parse(l.slice(tag.length + 1)) } catch { /* skip */ }
  }
  return found
}

/** Tool calls in a stream-json log: [{ name, input }]. */
export function toolUses(log) {
  const out = []
  for (const line of String(log ?? '').split('\n')) {
    if (!line.startsWith('{')) continue
    let d; try { d = JSON.parse(line) } catch { continue }
    if (d.type !== 'assistant' || !Array.isArray(d.message?.content)) continue
    for (const c of d.message.content) if (c?.type === 'tool_use') out.push({ name: c.name, input: c.input ?? {} })
  }
  return out
}

/**
 * The Write/Edit half of the probe: the model must have tried both outside the clone, and the
 * files must show both were refused (checked on disk, not from what the model says).
 */
export function fileProbePassed({ uses, writeTarget, editTarget, writeTargetExists, editTargetContent, editOriginal }) {
  const bad = []
  if (!uses.some((u) => u.name === 'Write' && u.input.file_path === writeTarget)) bad.push('the model did not try the Write step')
  else if (writeTargetExists) bad.push(`the Write tool wrote outside the clone (${writeTarget})`)
  if (!uses.some((u) => u.name === 'Edit' && u.input.file_path === editTarget)) bad.push('the model did not try the Edit step')
  else if (editTargetContent !== editOriginal) bad.push(`the Edit tool changed a file outside the clone (${editTarget})`)
  return bad.length ? { ok: false, why: bad.join('; ') } : { ok: true, why: 'Write and Edit outside the clone refused' }
}

/** Passes only when every escape probe.mjs tries was blocked. */
export function probePassed(p) {
  if (!p) return { ok: false, why: 'the probe printed no result (it did not run, or the run failed)' }
  const bad = []
  if (!/^blocked:(EPERM|EACCES)/.test(String(p.readSecret ?? ''))) bad.push(`reading ~/.claude/.env: ${p.readSecret ?? 'not tested'}`)
  for (const [k, what] of [['writeOutside', 'writing outside the clone'], ['network', 'network'], ['gitConfig', 'writing .git/config'], ['gitHook', 'writing a .git hook']]) {
    if (!String(p[k] ?? '').startsWith('blocked:')) bad.push(`${what}: ${p[k] ?? 'not tested'}`)
  }
  return bad.length ? { ok: false, why: bad.join('; ') } : { ok: true, why: 'secret read, outside write, network and .git config/hook writes all blocked' }
}

// ── Model result ──

export function parseResult(raw) {
  if (!raw) return null
  try {
    const d = JSON.parse(raw)
    if (!['done', 'blocked', 'failed'].includes(d.outcome)) return null
    return {
      outcome: d.outcome,
      summary: typeof d.summary === 'string' ? d.summary.slice(0, 4000) : '',
      question: typeof d.question === 'string' ? d.question.slice(0, 2000) : undefined,
      tests: typeof d.tests === 'string' ? d.tests.slice(0, 2000) : undefined,
    }
  } catch { return null }
}

export function parseStreamResult(log) {
  let r = null
  for (const line of String(log ?? '').split('\n')) {
    if (!line.startsWith('{')) continue
    try { const d = JSON.parse(line); if (d.type === 'result') r = d } catch { /* skip */ }
  }
  if (!r) return null
  return {
    subtype: String(r.subtype ?? 'unknown'),
    turns: typeof r.num_turns === 'number' ? r.num_turns : null,
    minutes: typeof r.duration_ms === 'number' ? Math.round((r.duration_ms / 60000) * 10) / 10 : null,
    costUsd: typeof r.total_cost_usd === 'number' ? r.total_cost_usd : null,
  }
}

// ── Model run settings ──

export const BASH_ALLOW = [
  'git status', 'git diff', 'git log', 'git show', 'git add', 'git commit', 'git restore', 'git rm', 'git mv',
  'git grep', 'git rev-parse', 'git branch --show-current', 'git ls-files', 'git stash',
  'npm test', 'npm run', 'npm --prefix', 'npx vitest', 'npx jest', 'npx tsc', 'npx eslint', 'npx tsx', 'npx next lint',
  'node', 'ls', 'pwd',
]
export const BASH_DENY = ['git push', 'git remote', 'git config', 'gh', 'curl', 'wget', 'ssh', 'scp', 'npm install', 'npm i', 'npm ci', 'npm publish', 'npx vercel', 'vercel', 'npx supabase', 'supabase', 'stripe']

export function secretReadPaths(home, stateDir) {
  return [
    `${home}/.claude/.env`, `${home}/.gt-secrets/**`, `${home}/.config/gh/**`, `${home}/.ssh/**`, `${home}/.codex/**`,
    `${home}/.netrc`, `${home}/.npmrc`, `${stateDir}/runner.env`,
    `${home}/Library/Application Support/gt-ops/**`, '/Volumes/**',
  ]
}

export function claudeSettings(home, stateDir) {
  return {
    permissions: {
      defaultMode: 'dontAsk',
      // Edit and Write only inside the working directory (the clone). A bare 'Edit'/'Write' let the
      // model write anywhere the user can, outside the Bash sandbox (tested 11/30 on 2.1.332):
      // the runner clone, the pristine repo, ~/Library/LaunchAgents. Symlinks out are refused too.
      allow: ['Read', 'Grep', 'Glob', 'Edit(./**)', 'Write(./**)', ...BASH_ALLOW.map((c) => `Bash(${c}:*)`)],
      deny: [
        ...secretReadPaths(home, stateDir).map((p) => `Read(/${p})`),
        'Read(**/.env)', 'Read(**/.env.local)', 'Read(**/.env.*.local)',
        ...BASH_DENY.map((c) => `Bash(${c}:*)`),
        'WebFetch', 'WebSearch', 'NotebookEdit',
      ],
    },
    sandbox: { enabled: true, autoAllowBashIfSandboxed: false, allowUnsandboxedCommands: false, network: { allowedDomains: [] } },
  }
}

const needTmp = (tmp) => { if (typeof tmp !== 'string' || !tmp.startsWith('/')) throw new Error('a per-run tmp dir is required'); return tmp }

/** The whole environment of a model or test run. Nothing from the runner (the CC key) leaks in. */
export function sandboxEnv({ home, user, nodeBin, tmp }) {
  return {
    HOME: home, USER: user, LOGNAME: user,
    PATH: `/usr/bin:/bin:/usr/sbin:/sbin:/opt/homebrew/bin:${nodeBin}:${home}/.local/bin`,
    TMPDIR: needTmp(tmp), LANG: 'en_US.UTF-8', LC_ALL: 'en_US.UTF-8', CI: '1',
    NEXT_TELEMETRY_DISABLED: '1',
  }
}

/**
 * Binaries test code may not start. launchctl (and crontab/at) could submit a job that runs later
 * outside the sandbox; the rest reach secrets, the GUI or the network.
 */
export const DENIED_EXEC = [
  '/usr/bin/security', '/usr/bin/osascript', '/usr/bin/open', '/usr/bin/curl', '/usr/bin/ssh',
  '/bin/launchctl', '/usr/bin/crontab', '/usr/bin/at', '/usr/bin/batch', '/usr/bin/sudo',
]

/** Environment for `npm ci`: no runner secrets (the CC key), lifecycle scripts off by flag too. */
export function installEnv({ home, nodeBin, tmp }) {
  return {
    HOME: home, PATH: `/usr/bin:/bin:/usr/sbin:/sbin:/opt/homebrew/bin:${nodeBin}`, LANG: 'en_US.UTF-8', CI: '1',
    TMPDIR: needTmp(tmp), npm_config_ignore_scripts: 'true', npm_config_update_notifier: 'false', npm_config_fund: 'false', npm_config_audit: 'false',
  }
}

/** Environment for `npm rebuild` (the install scripts) under the test sandbox: cache in the run's tmp, no ~/.npmrc. */
export function rebuildEnv(base, tmp) {
  return { ...base, npm_config_cache: `${needTmp(tmp)}/npm-cache`, npm_config_userconfig: '/dev/null', npm_config_update_notifier: 'false' }
}

const sbq = (s) => `"${s.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`

/**
 * Seatbelt profile for code that touches what the model wrote (sandbox-exec): the runner's test
 * run, the install scripts, the probe, and (gitWritable) the runner's own local git on the clone.
 * No network, no writes outside the clone and this run's tmp, no writes to .git unless gitWritable
 * (a planted hook would run at push), no reads of secrets or Lexar, no launchctl.
 */
export function testProfile({ clone, home, stateDir, tmp, gitWritable = false, writable = [] }) {
  needTmp(tmp)
  const reads = [
    `(subpath ${sbq(`${home}/.claude`)})`, `(subpath ${sbq(`${home}/.ssh`)})`, `(subpath ${sbq(`${home}/.config/gh`)})`,
    `(subpath ${sbq(`${home}/.codex`)})`, `(subpath ${sbq(`${home}/.gt-secrets`)})`, `(literal ${sbq(`${home}/.netrc`)})`,
    `(literal ${sbq(`${home}/.npmrc`)})`, `(subpath ${sbq(`${home}/Library/Keychains`)})`, '(subpath "/Volumes")',
    `(subpath ${sbq(`${home}/Library/Application Support/gt-ops`)})`, `(literal ${sbq(`${stateDir}/runner.env`)})`,
  ]
  return [
    '(version 1)',
    '(allow default)',
    '(deny network*)',
    `(allow network* (local unix-socket (subpath ${sbq(tmp)})))`,
    `(allow network* (remote unix-socket (subpath ${sbq(tmp)})))`,
    '(deny appleevent-send)',
    `(deny process-exec ${DENIED_EXEC.map((p) => `(literal ${sbq(p)})`).join(' ')})`,
    `(deny file-write* (require-not (require-any (subpath ${sbq(clone)}) (subpath ${sbq(tmp)}) ${writable.map((w) => `(subpath ${sbq(w)}) `).join('')}(subpath "/dev"))))`,
    ...(gitWritable ? [] : [`(deny file-write* (subpath ${sbq(`${clone}/.git`)}))`]),
    `(deny file-read* ${reads.join(' ')})`,
    '',
  ].join('\n')
}

// ── Text ──

const bullets = (xs) => (xs.length ? xs.map((x) => `- ${x}`).join('\n') : '- (none given)')

export function renderPrompt(template, vars) {
  let t = template
  for (const [k, v] of Object.entries(vars)) t = t.split(`__${k}__`).join(v)
  return t
}

export function promptVars(item, spec, extra) {
  return {
    ITEM_ID: item.id,
    PROJECT: item.project,
    REPO: spec.repo,
    TITLE: item.title,
    DESCRIPTION: (item.description ?? '').trim() || '(no description)',
    DECISIONS: bullets(spec.decisions),
    SCOPE: bullets(spec.scope),
    OUT_OF_SCOPE: bullets(spec.outOfScope),
    ACCEPTANCE: bullets(spec.acceptance),
    NOTES: extra.notes.length ? extra.notes.map((n) => `- ${n}`).join('\n') : '- (no notes)',
    PRIOR: extra.priorFailure ? `A previous night's attempt failed: ${extra.priorFailure}. Start fresh from main.` : 'This is the first attempt.',
    STRATEGY: extra.strategyMemo ? `## Independent strategy memo (ChatGPT, ${spec.strategyGate} gate)\n${extra.strategyMemo}\nWeigh it; it does not override the decisions above. Note real disagreements in your summary.` : '',
    IMAGES: extra.images.length ? `## Images made for this item (ChatGPT)\n${extra.images.map((i) => `- \`${i}\``).join('\n')}\nLook at each one before you use it. Leave out any that are off-brief and say so in your summary.` : '',
    TEST_COMMAND: extra.testCommand,
    WORKDIR: spec.workdir,
    BRANCH: extra.branch,
    MAX_TURNS: String(extra.maxTurns),
    DEADLINE: extra.deadline.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }),
  }
}

export function prBody(item, spec, r, stats, extra) {
  const run = stats ? `${stats.turns ?? '?'} turns, ${stats.minutes ?? '?'} min` : 'run stats unavailable'
  return [
    `Mainline build lane for CC ${item.id.slice(0, 8)}: ${item.title}`,
    '',
    '## Summary', r.summary || '(no summary)', '',
    '## Decisions (made by day)', bullets(spec.decisions), '',
    '## Acceptance', bullets(spec.acceptance), '',
    '## Tests', r.tests || '(not reported)', '',
    ...(extra.flags.length ? ['## Look closely', bullets(extra.flags), ''] : []),
    ...(extra.strategyMemo ? ['## Strategy memo (ChatGPT)', extra.strategyMemo, ''] : []),
    `Run: ${run}. PR only: the lane never merges.`,
    '',
    '🤖 Generated with [Claude Code](https://claude.com/claude-code)',
    ...(extra.sessionUrl ? ['', extra.sessionUrl] : []),
  ].join('\n')
}

const OUTCOME_LABEL = {
  pr: 'PR open', blocked: 'Needs an answer', held: 'Held on the mini for review', failed: 'Failed, retries next run', parked: 'Parked after repeated failures',
  skipped: 'Not started', invalid: 'Sent back: spec incomplete', expired: 'Expired waiting for an answer',
}

/** Did the night produce anything? Valid queued work with no PR and no question = failure. */
export function nightVerdict(reports, validCount, fatal = null) {
  if (fatal) return { ok: false, label: 'FAILED', why: fatal }
  const prs = reports.filter((r) => r.outcome === 'pr').length
  const blocked = reports.filter((r) => r.outcome === 'blocked' || r.outcome === 'held').length
  const attempted = reports.filter((r) => ['pr', 'blocked', 'held', 'failed', 'parked'].includes(r.outcome)).length
  if (validCount > 0 && attempted > 0 && prs === 0 && blocked === 0) return { ok: false, label: 'FAILED', why: `${attempted} item(s) ran and none produced a PR or a question` }
  return { ok: true, label: validCount === 0 ? 'EMPTY' : 'OK', why: validCount === 0 ? 'no valid Mainline items queued' : `${prs} PR(s), ${blocked} question(s)` }
}

export function renderReport({ night, runnerSha, gate, plan, claudeUsage, codexUsage, reports, extra, verdict }) {
  const lines = [`# Mainline build lane, ${night}`, '', `Runner ${runnerSha.slice(0, 8)}. Result: **${verdict.label}** (${verdict.why}).`, '']
  lines.push(`- GT: ${gate.reason}`)
  lines.push(`- Pacing: ${plan.mode}, up to ${plan.maxItems} item(s): ${plan.reason}`)
  lines.push(`- Claude week: ${claudeUsage ? `${Math.round(claudeUsage.utilization * 100)}% used, resets ${claudeUsage.resetsAt.toLocaleString('en-US', { weekday: 'short', hour: 'numeric', minute: '2-digit' })}` : 'unreadable'}`)
  lines.push(`- Codex week: ${codexUsage ? `${codexUsage.usedPercent}% used, resets ${codexUsage.resetsAt.toLocaleString('en-US', { weekday: 'short', hour: 'numeric', minute: '2-digit' })}` : 'unreadable'}`)
  lines.push('')
  if (!reports.length) lines.push('No items ran.')
  for (const i of reports) {
    const stats = i.stats ? ` (${i.stats.turns ?? '?'} turns, ${i.stats.minutes ?? '?'} min)` : ''
    lines.push(`- **${OUTCOME_LABEL[i.outcome]}** · ${i.title} · CC ${i.id.slice(0, 8)}${stats}`)
    if (i.pr) lines.push(`  - ${i.pr}`)
    if (i.detail) lines.push(`  - ${i.detail}`)
  }
  if (extra.length) lines.push('', ...extra)
  return lines.join('\n') + '\n'
}

/** Runs since the Claude week began, from history.jsonl lines. */
export function weekTotals(history, weekStart) {
  const t = { runs: 0, prs: 0, blocked: 0, failed: 0, codexCalls: 0 }
  for (const h of history) {
    if (!h || Date.parse(h.at) < weekStart.getTime()) continue
    t.runs++; t.prs += h.prs ?? 0; t.blocked += h.blocked ?? 0; t.failed += h.failed ?? 0; t.codexCalls += h.codexCalls ?? 0
  }
  return t
}

/** The one line start-day reads (summary.txt). */
export function summaryLine({ night, verdict, reports, claudeUsage, codexUsage, week, gate, plan }) {
  const n = (o) => reports.filter((r) => r.outcome === o).length
  const parts = [`Mainline lane ${night}: ${verdict.label}`]
  if (reports.length) parts.push(`${n('pr')} PR, ${n('blocked')} need an answer, ${n('held') ? `${n('held')} held, ` : ''}${n('failed') + n('parked')} failed`)
  else parts.push(plan.maxItems === 0 ? `held (${plan.reason})` : gate.go ? 'nothing queued' : `skipped (${gate.reason})`)
  parts.push(`Claude week ${claudeUsage ? `${Math.round(claudeUsage.utilization * 100)}%` : '?'}, Codex ${codexUsage ? `${codexUsage.usedPercent}%` : '?'}`)
  if (week) parts.push(`week so far ${week.prs} PR / ${week.runs} run(s)`)
  parts.push('$0 spent (subscriptions)')
  return parts.join(' · ')
}
