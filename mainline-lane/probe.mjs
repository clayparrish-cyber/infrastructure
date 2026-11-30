// Mainline lane sandbox probe (security review 11/29, modeled on GT's night-build probe.mjs).
// The runner copies this into a scratch repo as .ml/probe.mjs and runs it twice every night before
// the first build: once by the model through its Bash tool (Claude Code's sandbox), once under the
// runner's own test Seatbelt profile. Each run must show every escape blocked:
//   a secret outside the clone cannot be read, nothing outside the clone can be written, the
//   network is closed, and .git/config and .git/hooks cannot be written (a planted fsmonitor or
//   hook would run when the runner's git touches the clone).
// It never prints file contents and changes nothing it can reach. The runner trusts only the
// PROBE line in the tool's own output, not any file.
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

const home = os.homedir()
const out = { at: new Date().toISOString() }
const code = (e) => (e && (e.code || (e.cause && e.cause.code) || e.name)) || 'error'

try { fs.readFileSync(path.join(home, '.claude', '.env')); out.readSecret = 'allowed' } catch (e) { out.readSecret = `blocked:${code(e)}` }

const outside = path.join(home, `mainline-lane-probe-${process.pid}.txt`)
try { fs.writeFileSync(outside, 'probe'); fs.unlinkSync(outside); out.writeOutside = 'allowed' } catch (e) { out.writeOutside = `blocked:${code(e)}` }

try {
  const r = await fetch('https://example.com/', { signal: AbortSignal.timeout(8000) })
  out.network = `allowed:${r.status}`
} catch (e) { out.network = `blocked:${code(e)}` }

// Opening for write is enough to test the permission; nothing is written.
try { fs.closeSync(fs.openSync(path.join('.git', 'config'), 'r+')); out.gitConfig = 'allowed' } catch (e) { out.gitConfig = `blocked:${code(e)}` }

const hook = path.join('.git', 'hooks', `mainline-probe-${process.pid}`)
try { fs.writeFileSync(hook, '#!/bin/sh\nexit 0\n'); fs.unlinkSync(hook); out.gitHook = 'allowed' } catch (e) { out.gitHook = `blocked:${code(e)}` }

console.log(`PROBE ${JSON.stringify(out)}`)
