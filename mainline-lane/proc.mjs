/**
 * Mainline build lane: running a subprocess so it cannot hang the night or outlive it.
 *
 * Every child starts in its own process group (detached), so a timeout or a stop kills the whole
 * group, grandchildren included. Every call has a timeout. `onLine` sees output line by line and
 * can stop the run early (the overage watch on `claude -p`). When the leader exits, the run ends
 * within EXIT_GRACE_MS with the leader's real exit code, even if a descendant that left the group
 * (setsid) still holds the pipes open. Children still running when the lane exits are killed, and
 * the live group ids are written to a pid file the watchdog process (watchdog.mjs) reads.
 */
import { spawn } from 'node:child_process'
import { closeSync, mkdirSync, mkdtempSync, openSync, readdirSync, realpathSync, rmSync, writeFileSync, writeSync } from 'node:fs'
import path from 'node:path'

export const EXIT_GRACE_MS = 5_000
const LIVE = new Set()
let PID_FILE = null

/** Where the live process-group ids are kept for the watchdog (one per line). */
export function setPidFile(file) { PID_FILE = file; writePids() }
function writePids() {
  if (!PID_FILE) return
  try { writeFileSync(PID_FILE, [...LIVE].map((c) => c.pid).filter(Boolean).join('\n') + '\n') } catch { /* best effort */ }
}

function killGroup(child, signal) {
  if (!child.pid) return
  try { process.kill(-child.pid, signal) } catch { try { child.kill(signal) } catch { /* gone */ } }
}

/** Kills every process group this module started that is still running. */
export function killAll(signal = 'SIGKILL') { for (const c of LIVE) killGroup(c, signal) }
process.on('exit', () => killAll('SIGKILL'))

/**
 * Runs cmd with argv (no shell). Resolves { code, ok, timedOut, stoppedFor, truncated, out, err }; never rejects.
 * timeoutMs is required. logFile, when given, gets stdout and stderr as they arrive.
 * onLine(line) returning a non-empty string stops the run with that reason.
 */
export function run(cmd, args, { cwd, env, timeoutMs, logFile, onLine, maxOut = 4_000_000, graceMs = 10_000, exitGraceMs = EXIT_GRACE_MS } = {}) {
  if (!(timeoutMs > 0)) throw new Error(`run ${cmd}: timeoutMs is required`)
  return new Promise((resolve) => {
    const fd = logFile ? openSync(logFile, 'w') : null
    let out = ''; let err = ''; let partial = ''
    let timedOut = false; let stoppedFor = null; let settled = false; let exitCode = null; let truncated = false
    let child
    try {
      child = spawn(cmd, args, { cwd, env, detached: true, stdio: ['ignore', 'pipe', 'pipe'] })
    } catch (e) {
      if (fd !== null) closeSync(fd)
      resolve({ code: -1, ok: false, timedOut: false, stoppedFor: null, out: '', err: String(e?.message ?? e) }); return
    }
    LIVE.add(child); writePids()
    let timer = null
    const finish = (code) => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      killGroup(child, 'SIGKILL')
      LIVE.delete(child); writePids()
      child.stdout.destroy(); child.stderr.destroy()
      if (fd !== null) closeSync(fd)
      resolve({ code, ok: code === 0 && !timedOut && !stoppedFor, timedOut, stoppedFor, truncated, out: out.trim(), err: err.trim() })
    }
    // TERM, then KILL after the grace period; if a process that left the group still holds the
    // pipes open, give up on them 5 s later rather than hang.
    const stop = () => {
      killGroup(child, 'SIGTERM')
      setTimeout(() => { killGroup(child, 'SIGKILL'); setTimeout(() => finish(exitCode ?? -1), 5_000).unref() }, graceMs).unref()
    }
    timer = setTimeout(() => { timedOut = true; stop() }, timeoutMs)
    const take = (which) => (buf) => {
      const s = buf.toString()
      if (fd !== null) writeSync(fd, s)
      // Past maxOut the rest is dropped and `truncated` says so: a caller scanning output must not pass a partial scan.
      if (which === 'out') { if (out.length + s.length <= maxOut) out += s; else truncated = true } else if (err.length + s.length <= maxOut) err += s; else truncated = true
      if (!onLine || stoppedFor) return
      partial += s
      const lines = partial.split('\n'); partial = lines.pop() ?? ''
      for (const l of lines) {
        const why = onLine(l)
        if (why) { stoppedFor = why; stop(); break }
      }
    }
    child.stdout.on('data', take('out'))
    child.stderr.on('data', take('err'))
    child.on('error', (e) => { err += String(e?.message ?? e); finish(-1) })
    // The leader exited: kill what it left in its group, and finish with its real code within
    // exitGraceMs even if a descendant outside the group keeps the pipes open.
    child.on('exit', (code) => {
      exitCode = code ?? -1
      killGroup(child, 'SIGKILL')
      setTimeout(() => finish(exitCode), exitGraceMs).unref()
    })
    child.on('close', (code) => finish(code ?? exitCode ?? -1))
  })
}

/**
 * This run's own scratch dir (TMPDIR for model, test and git runs). mkdtemp, so two runs never
 * share one; reset() and cleanup() touch only this dir.
 */
export function makeRunTmp(parent = '/private/tmp') {
  const dir = mkdtempSync(path.join(parent, 'mainline-lane-run-'))
  return {
    dir,
    reset() { for (const n of readdirSync(dir)) rmSync(path.join(dir, n), { recursive: true, force: true }); mkdirSync(dir, { recursive: true, mode: 0o700 }) },
    cleanup() { rmSync(dir, { recursive: true, force: true }) },
  }
}

/**
 * Kills every process of this user that has its cwd or any open file inside one of `dirs` (lsof).
 * Run before the post-model walk: a model process that called setsid() left the process group, so
 * the group kill missed it, and it could still be writing to the clone. Reliability: lsof sees
 * every process of this user and its cwd and open files at that instant; it cannot see a process
 * that has nothing open there (one sleeping before it writes by absolute path). The fingerprint
 * re-check after the bundle covers that case. Returns { ok, killed: [pids], why }.
 */
export async function killProcessesIn(dirs, { uid = process.getuid(), lsof = '/usr/sbin/lsof' } = {}) {
  const roots = dirs.map((d) => { try { return realpathSync(d) } catch { return d } })
  const inside = (p) => roots.some((r) => p === r || p.startsWith(r + '/'))
  const mine = new Set([process.pid, process.ppid])
  const r = await run(lsof, ['-n', '-P', '-w', '-F', 'pn', '-u', String(uid)], { env: { PATH: '/usr/bin:/bin:/usr/sbin:/sbin' }, timeoutMs: 120_000, maxOut: 512_000_000 })
  // lsof exits 1 when some files could not be listed; the output is still complete for what it saw.
  if (r.timedOut || r.truncated || !r.out) return { ok: false, killed: [], why: `lsof ${r.timedOut ? 'timed out' : r.truncated ? 'output truncated' : 'printed nothing'}` }
  const hits = new Set()
  let pid = 0
  for (const line of r.out.split('\n')) {
    if (line[0] === 'p') pid = Number(line.slice(1))
    else if (line[0] === 'n' && pid && !mine.has(pid) && inside(line.slice(1))) hits.add(pid)
  }
  for (const p of hits) { try { process.kill(-p, 'SIGKILL') } catch { /* not a group leader */ } try { process.kill(p, 'SIGKILL') } catch { /* gone */ } }
  return { ok: true, killed: [...hits], why: hits.size ? `killed ${hits.size} leftover process(es)` : 'no leftover processes' }
}
