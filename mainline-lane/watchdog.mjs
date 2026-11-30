#!/usr/bin/env node
/**
 * Mainline lane watchdog: a separate process, so it fires even while run.mjs is stuck in a
 * synchronous call or wedged. run.mjs starts it detached at the start of a run:
 *
 *   node watchdog.mjs <lanePid> <deadlineEpochMs> <pidFile> <summaryFile|-> <night>
 *
 * Every 15 s: if the lane is gone, kill the process groups it left in pidFile and exit. At the
 * deadline: SIGTERM the lane, 20 s later SIGKILL it and every group in pidFile, and write a FAILED
 * summary line (unless summaryFile is "-", the dry run).
 */
import { readFileSync, writeFileSync } from 'node:fs'

const [lanePid, deadline, pidFile, summaryFile, night] = process.argv.slice(2)
const pid = Number(lanePid); const at = Number(deadline)
if (!pid || !at || !pidFile) { console.error('usage: watchdog.mjs <lanePid> <deadlineMs> <pidFile> <summaryFile|-> <night>'); process.exit(64) }

const alive = (p) => { try { process.kill(p, 0); return true } catch { return false } }
function killGroups(signal) {
  let ids = []
  try { ids = readFileSync(pidFile, 'utf8').split('\n').map(Number).filter((n) => n > 1) } catch { /* none */ }
  for (const g of ids) { try { process.kill(-g, signal) } catch { /* gone */ } }
}

const tick = setInterval(() => {
  if (!alive(pid)) { killGroups('SIGKILL'); clearInterval(tick); process.exit(0) }
  if (Date.now() < at) return
  clearInterval(tick)
  try { process.kill(pid, 'SIGTERM') } catch { /* gone */ }
  killGroups('SIGTERM')
  setTimeout(() => {
    try { process.kill(pid, 'SIGKILL') } catch { /* gone */ }
    killGroups('SIGKILL')
    if (summaryFile && summaryFile !== '-') {
      try { writeFileSync(summaryFile, `Mainline lane ${night}: FAILED · watchdog killed a run still going at ${new Date(at).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })}\n`) } catch { /* best effort */ }
    }
    process.exit(0)
  }, Number(process.env.MAINLINE_WATCHDOG_GRACE_MS ?? 20_000))
}, Number(process.env.MAINLINE_WATCHDOG_TICK_MS ?? 15_000))
