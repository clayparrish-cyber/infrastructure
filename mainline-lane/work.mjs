/**
 * Mainline build lane: getting the model's work out of its clone without trusting the clone.
 * See gitsafe.mjs for the rule. Order after a model run:
 *
 *   killProcessesIn()  (proc.mjs) leftover model processes with a cwd or open file in the clone/tmp
 *   checkClone()       filesystem only: .git snapshot unchanged, no nested repo, tree fingerprint
 *   exportWork()       sandboxed git: commit leftovers, squash base..HEAD into ONE commit on base,
 *                      bundle it into a dir the model cannot write, then re-walk: the tree must
 *                      still match the fingerprint
 *   importWork()       copy the bundle (O_NOFOLLOW, regular file) to a runner-only path, fetch it
 *                      into the runner's pristine bare repo (fsck)
 *   inspectWork()      in the pristine repo: ancestry, files, added lines (-a), gitlinks; a scan cut
 *                      short is reported, never passed
 *   pushWork()         from the pristine repo (unchanged since its clone), explicit URL and SHA
 *
 * Squashing makes the pushed history one commit whose tree is exactly the tree that was checked,
 * so a secret or workflow added in one commit and removed in a later one cannot ride along.
 */
import { lstatSync, realpathSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { testProfile } from './lib.mjs'
import { gitEnv, gitTamper, gitlinksIn, hardenedConfig, pushArgs, readRegularNoFollow, scanClone, snapshotBare, snapshotGitDir } from './gitsafe.mjs'
import { run } from './proc.mjs'

export const GIT_BIN = '/usr/bin/git'
export const SQUASH_REF = 'refs/mainline-lane/squash'

/** Filesystem checks before any git touches the clone. problems [] = clean. */
export function checkClone(clone, snapshot) {
  const walk = scanClone(clone)
  return { problems: [...gitTamper(snapshot, snapshotGitDir(clone)), ...walk.problems], fingerprint: walk.fingerprint }
}

/** One local git command on the clone, under the Seatbelt profile, with GIT_DIR fixed. */
export async function sandboxedGit({ clone: c, args, tmp: t, outDir, home, stateDir, profileFile, pathEnv, ident, timeoutMs = 120_000, maxOut }) {
  // Seatbelt matches real paths: resolve symlinks (/var -> /private/var) first.
  const clone = realpathSync(c); const tmp = realpathSync(t)
  writeFileSync(profileFile, testProfile({ clone, home, stateDir, tmp, gitWritable: true, writable: outDir ? [realpathSync(outDir)] : [] }))
  return run('/usr/bin/sandbox-exec', ['-f', profileFile, GIT_BIN, ...hardenedConfig(ident ?? {}), ...args], {
    cwd: clone, env: gitEnv({ home, pathEnv, tmp, clone }), timeoutMs, ...(maxOut ? { maxOut } : {}),
  })
}

/**
 * Sandboxed: commits anything left uncommitted (never .ml/), squashes base..HEAD into one commit
 * whose parent is base, and bundles it into outDir (writable by this sandboxed git, not by the
 * model's sandbox). Then re-walks the clone: if the tree changed since `fingerprint` (a process the
 * kill missed), it fails with changed: true. Returns { ok, why, sha, commits, bundle, changed }.
 */
export async function exportWork({ clone, base, tmp, outDir, home, stateDir, runDir, short, pathEnv, ident, message, fingerprint }) {
  const g = (args, timeoutMs) => sandboxedGit({ clone, args, tmp, outDir, home, stateDir, pathEnv, ident, timeoutMs, profileFile: path.join(runDir, `git-${short}.sb`) })
  const st = await g(['status', '--porcelain', '--ignore-submodules=all'])
  if (!st.ok) return { ok: false, why: `git status failed: ${st.err.slice(0, 200)}` }
  if (st.out) {
    const add = await g(['add', '-A'])
    if (!add.ok) return { ok: false, why: `git add failed: ${add.err.slice(0, 200)}` }
    // .ml/ is excluded (and info/exclude is in the snapshot); drop it from the index regardless.
    await g(['rm', '-r', '-q', '--cached', '--ignore-unmatch', '--', '.ml'])
    const c = await g(['commit', '-q', '--no-verify', '-m', 'Mainline lane: work left uncommitted when the run ended'])
    if (!c.ok && !/nothing (added )?to commit/.test(c.out + c.err)) return { ok: false, why: `git commit failed: ${c.err.slice(0, 200)}` }
  }
  const head = await g(['rev-parse', '--verify', 'HEAD^{commit}'])
  if (!head.ok || !/^[0-9a-f]{40}$/.test(head.out)) return { ok: false, why: 'no HEAD commit' }
  const anc = await g(['merge-base', '--is-ancestor', base, head.out])
  if (!anc.ok) return { ok: false, why: `HEAD ${head.out.slice(0, 8)} does not descend from main at ${base.slice(0, 8)}` }
  const trees = await g(['rev-parse', `${base}^{tree}`, `${head.out}^{tree}`])
  const [baseTree, headTree] = trees.out.split('\n')
  if (!trees.ok || !/^[0-9a-f]{40}$/.test(headTree ?? '')) return { ok: false, why: 'could not read the trees' }
  if (baseTree === headTree) return { ok: true, sha: base, commits: 0, bundle: null, changed: false }
  const subjects = (await g(['log', '--format=- %s', `${base}..${head.out}`])).out.split('\n').slice(0, 30).join('\n')
  const squash = await g(['commit-tree', headTree, '-p', base, '-m', `${message}\n\n${subjects}\n\nCo-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`])
  if (!squash.ok || !/^[0-9a-f]{40}$/.test(squash.out)) return { ok: false, why: `git commit-tree failed: ${squash.err.slice(0, 200)}` }
  const ref = await g(['update-ref', SQUASH_REF, squash.out])
  if (!ref.ok) return { ok: false, why: `git update-ref failed: ${ref.err.slice(0, 200)}` }
  const bundle = path.join(realpathSync(outDir), `work-${short}.bundle`)
  const b = await g(['bundle', 'create', bundle, SQUASH_REF, `^${base}`], 5 * 60_000)
  if (!b.ok) return { ok: false, why: `git bundle failed: ${b.err.slice(0, 300)}` }
  if (fingerprint) {
    const again = scanClone(clone)
    if (again.problems.length || again.fingerprint !== fingerprint) {
      return { ok: false, changed: true, why: `the clone changed between the safety walk and the bundle${again.problems.length ? ` (${again.problems.slice(0, 3).join('; ')})` : ''}` }
    }
  }
  return { ok: true, sha: squash.out, commits: 1, bundle, changed: false }
}

const pristineGit = ({ pristine, args, home, pathEnv, ghBinary, extra = [], timeoutMs = 5 * 60_000, maxOut }) =>
  run(GIT_BIN, [...hardenedConfig({ ghBinary }), ...extra, ...args], { cwd: pristine, env: gitEnv({ home, pathEnv }), timeoutMs, ...(maxOut ? { maxOut } : {}) })

/**
 * Copies the bundle to `verified` (a runner-only path) through an O_NOFOLLOW open of a regular
 * file, then fetches that copy into the pristine repo. A dir or symlink swapped in at the bundle
 * path is refused. Returns the squash commit, or throws.
 */
export async function importWork({ pristine, bundle, verified, expectSha, home, pathEnv, ghBinary }) {
  const ref = 'refs/mainline-lane/work'
  writeFileSync(verified, readRegularNoFollow(bundle), { flag: 'wx', mode: 0o600 })
  const f = await pristineGit({ pristine, home, pathEnv, ghBinary, extra: ['-c', 'protocol.file.allow=always'], args: ['fetch', '-q', '--no-write-fetch-head', '--no-tags', verified, `+${SQUASH_REF}:${ref}`] })
  if (!f.ok) throw new Error(`could not read the work bundle: ${f.err.slice(0, 300)}`)
  const r = await pristineGit({ pristine, home, pathEnv, ghBinary, args: ['rev-parse', '--verify', `${ref}^{commit}`] })
  if (!r.ok || r.out !== expectSha) throw new Error(`bundle holds ${r.out.slice(0, 8) || 'nothing'}, expected ${expectSha.slice(0, 8)}`)
  return r.out
}

/** Everything the push decision needs, computed in the pristine repo only. complete false = do not pass. */
export async function inspectWork({ pristine, base, sha, home, pathEnv, ghBinary, maxOut = 200_000_000 }) {
  const g = (args) => pristineGit({ pristine, home, pathEnv, ghBinary, args, maxOut })
  const descends = (await g(['merge-base', '--is-ancestor', base, sha])).ok
  const names = await g(['diff', '--no-ext-diff', '--no-textconv', '--no-renames', '--name-only', base, sha])
  // -a: a file with a NUL byte would otherwise print "Binary files differ" and skip the scan.
  const patch = await g(['diff', '--no-ext-diff', '--no-textconv', '--no-renames', '-a', '-U0', base, sha])
  const count = await g(['rev-list', '--count', `${base}..${sha}`])
  const tree = await g(['ls-tree', '-r', '--full-tree', sha])
  if (!names.ok || !patch.ok || !count.ok || !tree.ok) throw new Error(`could not inspect the work: ${(names.err || patch.err || count.err || tree.err).slice(0, 200)}`)
  return {
    descends,
    complete: !(names.truncated || patch.truncated || tree.truncated),
    files: names.out.split('\n').filter(Boolean),
    added: patch.out.split('\n').filter((l) => l.startsWith('+') && !l.startsWith('+++')),
    commits: Number(count.out) || 0,
    gitlinks: gitlinksIn(tree.out),
  }
}

/** The push: from the pristine repo, explicit URL, explicit SHA, refused if the repo changed. */
export async function pushWork({ pristine, pristineSnapshot, repo, config, sha, branch, home, pathEnv, ghBinary }) {
  if (pristineSnapshot !== undefined && snapshotBare(pristine) !== pristineSnapshot) {
    return { ok: false, code: -1, timedOut: false, out: '', err: 'refusing to push: the pristine repo config, hooks or info changed since its clone' }
  }
  return pristineGit({ pristine, home, pathEnv, ghBinary, args: pushArgs({ repo, config, sha, branch }) })
}
