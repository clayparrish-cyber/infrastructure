/**
 * Mainline build lane: running a subprocess so it cannot hang the night or outlive it.
 *
 * Every child starts in its own process group (detached), so a timeout or a stop kills the whole
 * group, grandchildren included (a plain child.kill() left `npm`/`git-remote-https`/test workers
 * running). Every call has a timeout. `onLine` sees output line by line and can stop the run early
 * (the overage watch on `claude -p`). Children still running when the lane exits are killed too.
 */
import { spawn } from 'node:child_process'
import { closeSync, openSync, writeSync } from 'node:fs'

const LIVE = new Set()

function killGroup(child, signal) {
  if (!child.pid) return
  try { process.kill(-child.pid, signal) } catch { try { child.kill(signal) } catch { /* gone */ } }
}

/** Kills every process group this module started that is still running. */
export function killAll(signal = 'SIGKILL') { for (const c of LIVE) killGroup(c, signal) }
process.on('exit', () => killAll('SIGKILL'))

/**
 * Runs cmd with argv (no shell). Resolves { code, ok, timedOut, stoppedFor, out, err }; never rejects.
 * timeoutMs is required. logFile, when given, gets stdout and stderr as they arrive.
 * onLine(line) returning a non-empty string stops the run with that reason.
 */
export function run(cmd, args, { cwd, env, timeoutMs, logFile, onLine, maxOut = 4_000_000, graceMs = 10_000 } = {}) {
  if (!(timeoutMs > 0)) throw new Error(`run ${cmd}: timeoutMs is required`)
  return new Promise((resolve) => {
    const fd = logFile ? openSync(logFile, 'w') : null
    let out = ''; let err = ''; let partial = ''
    let timedOut = false; let stoppedFor = null; let settled = false
    let child
    try {
      child = spawn(cmd, args, { cwd, env, detached: true, stdio: ['ignore', 'pipe', 'pipe'] })
    } catch (e) {
      if (fd !== null) closeSync(fd)
      resolve({ code: -1, ok: false, timedOut: false, stoppedFor: null, out: '', err: String(e?.message ?? e) }); return
    }
    LIVE.add(child)
    // TERM, then KILL after the grace period; if a process that left the group still holds the
    // pipes open, give up on them 5 s later rather than hang.
    const stop = () => {
      killGroup(child, 'SIGTERM')
      setTimeout(() => { killGroup(child, 'SIGKILL'); setTimeout(() => finish(-1), 5_000).unref() }, graceMs).unref()
    }
    const timer = setTimeout(() => { timedOut = true; stop() }, timeoutMs)
    const take = (which) => (buf) => {
      const s = buf.toString()
      if (fd !== null) writeSync(fd, s)
      if (which === 'out') { if (out.length < maxOut) out += s } else if (err.length < maxOut) err += s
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
    const finish = (code) => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      // The leader exited; anything it left behind in its group goes too.
      killGroup(child, 'SIGKILL')
      LIVE.delete(child)
      if (fd !== null) closeSync(fd)
      resolve({ code, ok: code === 0 && !timedOut && !stoppedFor, timedOut, stoppedFor, out: out.trim(), err: err.trim() })
    }
    child.on('error', (e) => { err += String(e?.message ?? e); finish(-1) })
    // The leader exited: kill what it left in its group, so pipes close and nothing lingers.
    child.on('exit', () => killGroup(child, 'SIGKILL'))
    child.on('close', (code) => finish(code ?? -1))
  })
}
