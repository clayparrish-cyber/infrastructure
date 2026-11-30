/**
 * Mainline build lane: getting the model's commits out of its clone without trusting the clone.
 * See gitsafe.mjs for the rule. Order after a model run:
 *
 *   checkClone()   filesystem only: .git snapshot unchanged, no nested repo anywhere
 *   exportWork()   sandboxed git in the clone: commit leftovers, write base..HEAD as a bundle
 *   importWork()   unsandboxed git in the runner's pristine bare repo: fetch the bundle (fsck)
 *   inspectWork()  in the pristine repo: ancestry, files, added lines (-a, so binaries too), gitlinks
 *   pushWork()     from the pristine repo, to the URL built from config.json, as the bundle's SHA
 */
import { lstatSync, realpathSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { testProfile } from './lib.mjs'
import { gitEnv, gitTamper, gitlinksIn, hardenedConfig, pushArgs, scanClone, snapshotGitDir } from './gitsafe.mjs'
import { run } from './proc.mjs'

export const GIT_BIN = '/usr/bin/git'

/** Filesystem checks before any git touches the clone. [] = clean. */
export function checkClone(clone, snapshot) {
  return [...gitTamper(snapshot, snapshotGitDir(clone)), ...scanClone(clone)]
}

/** One local git command on the clone, under the Seatbelt profile, with GIT_DIR fixed. */
export async function sandboxedGit({ clone: c, args, tmp: t, home, stateDir, profileFile, pathEnv, ident, timeoutMs = 120_000 }) {
  // Seatbelt matches real paths: resolve symlinks (/var -> /private/var) first.
  const clone = realpathSync(c); const tmp = realpathSync(t)
  writeFileSync(profileFile, testProfile({ clone, home, stateDir, tmp, gitWritable: true }))
  return run('/usr/bin/sandbox-exec', ['-f', profileFile, GIT_BIN, ...hardenedConfig(ident ?? {}), ...args], {
    cwd: clone, env: gitEnv({ home, pathEnv, tmp, clone }), timeoutMs,
  })
}

/**
 * Sandboxed: commits anything left uncommitted (never .ml/), then writes base..HEAD to a bundle in
 * tmp. Returns { ok, why, sha, commits, bundle }. commits 0 = nothing to push.
 */
export async function exportWork({ clone, base, tmp, home, stateDir, runDir, short, pathEnv, ident, message }) {
  const g = (args, timeoutMs) => sandboxedGit({ clone, args, tmp, home, stateDir, pathEnv, ident, timeoutMs, profileFile: path.join(runDir, `git-${short}.sb`) })
  const st = await g(['status', '--porcelain', '--ignore-submodules=all'])
  if (!st.ok) return { ok: false, why: `git status failed: ${st.err.slice(0, 200)}` }
  if (st.out) {
    const add = await g(['add', '-A'])
    if (!add.ok) return { ok: false, why: `git add failed: ${add.err.slice(0, 200)}` }
    // .ml/ is excluded (and info/exclude is in the snapshot); drop it from the index regardless.
    await g(['rm', '-r', '-q', '--cached', '--ignore-unmatch', '--', '.ml'])
    const c = await g(['commit', '-q', '--no-verify', '-m', message])
    if (!c.ok && !/nothing (added )?to commit/.test(c.out + c.err)) return { ok: false, why: `git commit failed: ${c.err.slice(0, 200)}` }
  }
  const head = await g(['rev-parse', '--verify', 'HEAD^{commit}'])
  if (!head.ok || !/^[0-9a-f]{40}$/.test(head.out)) return { ok: false, why: 'no HEAD commit' }
  const count = await g(['rev-list', '--count', `${base}..${head.out}`])
  const commits = Number(count.out) || 0
  if (!count.ok) return { ok: false, why: `HEAD ${head.out.slice(0, 8)} is not comparable with main at ${base.slice(0, 8)}` }
  if (commits === 0) return { ok: true, sha: head.out, commits: 0, bundle: null }
  const bundle = path.join(realpathSync(tmp), `work-${short}.bundle`)
  const b = await g(['bundle', 'create', bundle, 'HEAD', `^${base}`], 5 * 60_000)
  if (!b.ok) return { ok: false, why: `git bundle failed: ${b.err.slice(0, 200)}` }
  return { ok: true, sha: head.out, commits, bundle }
}

const pristineGit = ({ pristine, args, home, pathEnv, ghBinary, extra = [], timeoutMs = 5 * 60_000 }) =>
  run(GIT_BIN, [...hardenedConfig({ ghBinary }), ...extra, ...args], { cwd: pristine, env: gitEnv({ home, pathEnv }), timeoutMs })

/** Fetches the bundle into the pristine repo and returns the commit it holds, or throws. */
export async function importWork({ pristine, bundle, expectSha, home, pathEnv, ghBinary }) {
  const ref = 'refs/mainline-lane/work'
  // The bundle must be a plain file the sandboxed step wrote, never a dir (that would be a repo
  // whose upload-pack reads its config) or a symlink. file:// is allowed for this one call only.
  const st = lstatSync(bundle)
  if (!st.isFile()) throw new Error('the work bundle is not a regular file')
  const f = await pristineGit({ pristine, home, pathEnv, ghBinary, extra: ['-c', 'protocol.file.allow=always'], args: ['fetch', '-q', '--no-write-fetch-head', '--no-tags', bundle, `+HEAD:${ref}`] })
  if (!f.ok) throw new Error(`could not read the work bundle: ${f.err.slice(0, 300)}`)
  const r = await pristineGit({ pristine, home, pathEnv, ghBinary, args: ['rev-parse', '--verify', `${ref}^{commit}`] })
  if (!r.ok || r.out !== expectSha) throw new Error(`bundle holds ${r.out.slice(0, 8) || 'nothing'}, expected ${expectSha.slice(0, 8)}`)
  return r.out
}

/** Everything the push decision needs, computed in the pristine repo only. */
export async function inspectWork({ pristine, base, sha, home, pathEnv, ghBinary }) {
  const g = (args) => pristineGit({ pristine, home, pathEnv, ghBinary, args })
  const descends = (await g(['merge-base', '--is-ancestor', base, sha])).ok
  const names = await g(['diff', '--no-ext-diff', '--no-textconv', '--no-renames', '--name-only', base, sha])
  // -a: a file with a NUL byte would otherwise print "Binary files differ" and skip the scan.
  const patch = await g(['diff', '--no-ext-diff', '--no-textconv', '--no-renames', '-a', '-U0', base, sha])
  const count = await g(['rev-list', '--count', `${base}..${sha}`])
  const tree = await g(['ls-tree', '-r', '--full-tree', sha])
  if (!names.ok || !patch.ok || !count.ok || !tree.ok) throw new Error(`could not inspect the work: ${(names.err || patch.err || count.err || tree.err).slice(0, 200)}`)
  return {
    descends,
    files: names.out.split('\n').filter(Boolean),
    added: patch.out.split('\n').filter((l) => l.startsWith('+') && !l.startsWith('+++')),
    commits: Number(count.out) || 0,
    gitlinks: gitlinksIn(tree.out),
  }
}

/** The push: from the pristine repo, explicit URL, explicit SHA. */
export function pushWork({ pristine, repo, config, sha, branch, home, pathEnv, ghBinary }) {
  return pristineGit({ pristine, home, pathEnv, ghBinary, args: pushArgs({ repo, config, sha, branch }) })
}
