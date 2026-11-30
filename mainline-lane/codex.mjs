#!/usr/bin/env node
/**
 * ChatGPT hooks for the Mainline lane (CC 7a2a9776), through `codex exec` on the ChatGPT
 * subscription (auth_mode chatgpt, so no API dollars). Effort is always set per call: the global
 * default is ultra, which pipeline work must never use.
 *
 *   node mainline-lane/codex.mjs image --out <dir> --name hero.png "<brief>"     # effort low
 *   node mainline-lane/codex.mjs strategy --out memo.md [--day30] "<context>"    # effort medium (day30: high)
 *   node mainline-lane/codex.mjs usage                                          # Codex weekly usage, JSON
 *
 * run.mjs imports the same functions. Review whatever comes back before using it.
 */
import { spawn } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { codexArgs, imagePrompt, isImage, parseCodexRateLimits } from './lib.mjs'

const HERE = path.dirname(fileURLToPath(import.meta.url))
export function loadConfig() { return JSON.parse(readFileSync(path.join(HERE, 'config.json'), 'utf8')) }

/** Runs codex with argv (no shell), killed after `minutes`. */
export function runCodex({ binary, args, cwd, minutes, logFile }) {
  return new Promise((resolve) => {
    const child = spawn(binary, args, { cwd, env: { HOME: os.homedir(), PATH: '/usr/bin:/bin:/usr/sbin:/sbin:/opt/homebrew/bin', LANG: 'en_US.UTF-8' }, stdio: ['ignore', 'pipe', 'pipe'] })
    let out = ''
    const add = (b) => { if (out.length < 2_000_000) out += b.toString() }
    child.stdout.on('data', add); child.stderr.on('data', add)
    let timedOut = false
    const timer = setTimeout(() => { timedOut = true; child.kill('SIGTERM'); setTimeout(() => child.kill('SIGKILL'), 10_000).unref() }, minutes * 60_000)
    child.on('error', (e) => { out += String(e) })
    child.on('close', (code) => {
      clearTimeout(timer)
      if (logFile) writeFileSync(logFile, out)
      resolve({ ok: code === 0 && !timedOut, code, timedOut, out })
    })
  })
}

/** Newest rollout file under ~/.codex/sessions, read for its last rate_limits line. */
export function latestCodexUsage(home = os.homedir()) {
  const root = path.join(home, '.codex', 'sessions')
  const newestChild = (dir, filter) => {
    if (!existsSync(dir)) return null
    const names = readdirSync(dir).filter(filter).sort()
    return names.length ? path.join(dir, names[names.length - 1]) : null
  }
  try {
    const y = newestChild(root, (n) => /^\d{4}$/.test(n)); if (!y) return null
    const m = newestChild(y, (n) => /^\d{2}$/.test(n)); if (!m) return null
    const d = newestChild(m, (n) => /^\d{2}$/.test(n)); if (!d) return null
    const files = readdirSync(d).filter((n) => n.endsWith('.jsonl')).map((n) => path.join(d, n)).sort((a, b) => statSync(b).mtimeMs - statSync(a).mtimeMs)
    for (const f of files.slice(0, 5)) {
      const u = parseCodexRateLimits(readFileSync(f, 'utf8'))
      if (u) return { ...u, file: f }
    }
  } catch { /* unreadable: caller treats as unknown */ }
  return null
}

/** One image, effort low. Returns the saved file path, or throws with the reason. */
export async function makeImage({ config, brief, outDir, name, logFile }) {
  if (!/^[\w.-]+\.(png|jpe?g|webp)$/i.test(name)) throw new Error(`bad image name ${name}`)
  mkdirSync(outDir, { recursive: true })
  const work = mkdtempSync(path.join(os.tmpdir(), 'ml-codex-img-'))
  try {
    const r = await runCodex({ binary: config.codex.binary, args: codexArgs({ effort: config.codex.imageEffort, sandbox: 'workspace-write', prompt: imagePrompt(brief, name) }), cwd: work, minutes: config.codex.callMinutes, logFile })
    const file = path.join(work, name)
    if (!existsSync(file)) throw new Error(`codex did not save ${name}${r.timedOut ? ' (timed out)' : ''}`)
    const buf = readFileSync(file)
    if (buf.length > config.codex.maxImageBytes) throw new Error(`${name} is ${buf.length} bytes, over the cap`)
    if (!isImage(buf)) throw new Error(`${name} is not a PNG, JPEG or WebP`)
    const dest = path.join(outDir, name)
    writeFileSync(dest, buf)
    return dest
  } finally {
    rmSync(work, { recursive: true, force: true })
  }
}

/** A strategy memo: effort medium (launch) or the day-30 effort. Read-only sandbox. */
export async function strategyMemo({ config, prompt, day30 = false, logFile }) {
  const work = mkdtempSync(path.join(os.tmpdir(), 'ml-codex-memo-'))
  const out = path.join(work, 'memo.md')
  try {
    const r = await runCodex({ binary: config.codex.binary, args: codexArgs({ effort: day30 ? config.codex.day30Effort : config.codex.strategyEffort, sandbox: 'read-only', outFile: out, prompt }), cwd: work, minutes: config.codex.callMinutes, logFile })
    const memo = existsSync(out) ? readFileSync(out, 'utf8').trim() : ''
    if (!memo) throw new Error(`codex wrote no memo${r.timedOut ? ' (timed out)' : ` (exit ${r.code})`}`)
    return memo.slice(0, 6000)
  } finally {
    rmSync(work, { recursive: true, force: true })
  }
}

async function cli() {
  const [cmd, ...rest] = process.argv.slice(2)
  const flag = (f) => { const i = rest.indexOf(f); if (i < 0) return undefined; const v = rest[i + 1]; rest.splice(i, 2); return v }
  const config = loadConfig()
  if (cmd === 'usage') { console.log(JSON.stringify(latestCodexUsage())); return }
  if (cmd === 'image') {
    const out = flag('--out') ?? process.cwd(); const name = flag('--name') ?? 'image.png'
    console.log(await makeImage({ config, brief: rest.join(' '), outDir: out, name })); return
  }
  if (cmd === 'strategy') {
    const out = flag('--out'); const day30 = rest.includes('--day30'); const text = rest.filter((x) => x !== '--day30').join(' ')
    const memo = await strategyMemo({ config, prompt: text, day30 })
    if (out) writeFileSync(out, memo + '\n'); else console.log(memo)
    return
  }
  console.error('usage: codex.mjs image --out <dir> --name <file> "<brief>" | strategy [--out file] [--day30] "<context>" | usage')
  process.exit(64)
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  cli().catch((e) => { console.error(String(e?.message ?? e)); process.exit(1) })
}
