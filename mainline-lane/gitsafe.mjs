/**
 * Mainline build lane: the runner's own git, on a clone the model has written to.
 *
 * Rule (security review, 11/29 and 11/30): after the model run, nothing the model wrote may be
 * executed, or have its config read, by an unsandboxed process. The clone is data. So:
 *
 * 1. Filesystem checks first, no git: the .git snapshot (config, hooks, info/exclude, and the files
 *    that change how git reads a repo) must be unchanged, and a walk of the whole tree must find no
 *    nested repository: no `.git` file, dir or symlink below the root and no dir that holds git
 *    data (HEAD + objects + refs, e.g. a separate git dir or a bare repo). A nested repo makes the
 *    runner's git run git inside it, which reads that repo's config (filter drivers): proven
 *    11/30. Any hit = the item is held and no git runs on the clone at all.
 * 2. Local git on the clone (status, add, commit, rev-parse, bundle) runs under the Seatbelt
 *    profile (no network, no secrets, writes only in the clone and this run's tmp), with GIT_DIR
 *    and GIT_WORK_TREE set so nothing is discovered by walking up. Its only output the runner uses
 *    is a bundle file: plain pack data.
 * 3. Everything unsandboxed happens in the pristine repo: a bare clone the runner made from GitHub
 *    before the model ran, which the model never had write access to. The bundle is fetched into
 *    it (fsck on), and the diff, secret scan, gitlink check and push all run there. Push goes to
 *    https://github.com/<repo>.git built from config.json, as the commit SHA from the bundle.
 *
 * Every runner git call is hermetic: no system or global config (the credential helper is passed
 * explicitly), no hooks, no fsmonitor, no attributes file, no external diff or textconv, no
 * submodule recursion, no replace refs, https only, clean environment.
 */
import { createHash } from 'node:crypto'
import { closeSync, constants, existsSync, fstatSync, lstatSync, openSync, readFileSync, readSync, readdirSync, realpathSync, rmSync, statSync, unlinkSync } from 'node:fs'
import path from 'node:path'

/** Files and dirs under .git that change how git reads the repo. A fresh clone has none. */
export const RISKY_GIT_PATHS = [
  'objects/info/alternates', 'objects/info/http-alternates', 'info/attributes', 'info/grafts',
  'config.worktree', 'commondir', 'gitdir', 'modules', 'worktrees', 'refs/replace', 'shallow',
]

export const REPO_RE = /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/
export const BRANCH_RE = /^mainline-lane\/[a-z0-9][a-z0-9-]{0,80}$/

/** `-c` settings on every runner git call. Highest precedence, so the repo cannot override them. */
export function hardenedConfig({ ghBinary, userName, userEmail } = {}) {
  const c = [
    'core.hooksPath=/dev/null', 'core.fsmonitor=false', 'core.attributesFile=/dev/null', 'core.pager=cat',
    'core.editor=false', 'core.askPass=', 'core.sshCommand=false', 'core.untrackedCache=false', 'diff.external=',
    'commit.gpgSign=false', 'protocol.allow=never', 'protocol.https.allow=always', 'credential.helper=',
    'push.recurseSubmodules=no', 'submodule.recurse=false', 'fetch.recurseSubmodules=false',
    'diff.ignoreSubmodules=all', 'status.submoduleSummary=false', 'fetch.fsckObjects=true',
    'core.alternateRefsCommand=', 'core.alternateRefsPrefixes=',
  ]
  if (ghBinary) c.push(`credential.https://github.com.helper=!${ghBinary} auth git-credential`)
  if (userName) c.push(`user.name=${userName}`)
  if (userEmail) c.push(`user.email=${userEmail}`)
  return c.flatMap((kv) => ['-c', kv])
}

/**
 * The whole environment of a runner git call: nothing from the runner's own env. With `clone`,
 * GIT_DIR and GIT_WORK_TREE are fixed, so git never discovers a repo by walking up or down.
 */
export function gitEnv({ home, pathEnv, tmp, clone }) {
  return {
    HOME: home, PATH: pathEnv, LANG: 'en_US.UTF-8', ...(tmp ? { TMPDIR: tmp } : {}),
    GIT_CONFIG_NOSYSTEM: '1', GIT_CONFIG_GLOBAL: '/dev/null', GIT_ATTR_NOSYSTEM: '1',
    GIT_NO_REPLACE_OBJECTS: '1', GIT_TERMINAL_PROMPT: '0', GIT_PROTOCOL_FROM_USER: '0', GIT_OPTIONAL_LOCKS: '0',
    ...(clone ? { GIT_DIR: path.join(clone, '.git'), GIT_WORK_TREE: clone, GIT_CEILING_DIRECTORIES: path.dirname(clone) } : {}),
  }
}

/** Where a branch is pushed: rebuilt from the repo name config.json maps the item to. */
export function pushUrl(repo, config) {
  if (typeof repo !== 'string' || !REPO_RE.test(repo)) throw new Error(`refusing to push: bad repo name ${repo}`)
  if (!Object.values(config.repos).includes(repo)) throw new Error(`refusing to push: ${repo} is not in config.json repos`)
  return `https://github.com/${repo}.git`
}

export function pushArgs({ repo, config, sha, branch }) {
  if (!/^[0-9a-f]{40}$/.test(sha ?? '')) throw new Error(`refusing to push: bad commit ${sha}`)
  if (!BRANCH_RE.test(branch ?? '')) throw new Error(`refusing to push: bad branch ${branch}`)
  return ['push', '--no-verify', '-q', pushUrl(repo, config), `${sha}:refs/heads/${branch}`]
}

const sha256 = (buf) => createHash('sha256').update(buf).digest('hex')

function listTree(dir, rel = '') {
  if (!existsSync(dir)) return []
  const out = []
  for (const name of readdirSync(dir).sort()) {
    const p = path.join(dir, name); const r = rel ? `${rel}/${name}` : name
    const st = lstatSync(p)
    if (st.isSymbolicLink()) out.push(`${r} -> symlink`)
    else if (st.isDirectory()) out.push(`${r}/`, ...listTree(p, r))
    else out.push(`${r} ${sha256(readFileSync(p))}`)
  }
  return out
}

// An empty dir is not a risk: Claude Code itself makes an empty .git/worktrees at session start
// (seen on 2.1.332, 11/30). Any file, symlink or non-empty dir is.
function present(p) {
  if (!existsSync(p) && !isLink(p)) return false
  const st = lstatSync(p)
  return !st.isDirectory() || readdirSync(p).length > 0
}
function isLink(p) { try { return lstatSync(p).isSymbolicLink() } catch { return false } }

function fileHash(p) {
  try { const st = lstatSync(p); return st.isFile() ? sha256(readFileSync(p)) : st.isSymbolicLink() ? 'symlink' : 'not-a-file' } catch { return 'missing' }
}

/** What the runner checks has not changed between the clone and the model run's end. */
export function snapshotGitDir(clone) {
  const g = path.join(clone, '.git')
  let isDir = false
  try { isDir = lstatSync(g).isDirectory() } catch { /* missing */ }
  if (!isDir) return { gitDir: false, config: null, exclude: null, hooks: [], risky: [] }
  return {
    gitDir: true,
    config: fileHash(path.join(g, 'config')),
    // The model could drop `.ml/` from here and the runner's add would commit .ml/result.json.
    exclude: fileHash(path.join(g, 'info/exclude')),
    hooks: listTree(path.join(g, 'hooks')),
    risky: RISKY_GIT_PATHS.filter((p) => present(path.join(g, p))),
  }
}

/** Problems between the snapshot taken after the clone and one taken after the model run. */
export function gitTamper(before, after) {
  const problems = []
  if (!after.gitDir) problems.push('.git is no longer a directory')
  if (before.config !== after.config) problems.push('.git/config changed')
  if (before.exclude !== after.exclude) problems.push('.git/info/exclude changed')
  if (JSON.stringify(before.hooks) !== JSON.stringify(after.hooks)) problems.push('.git/hooks changed')
  for (const p of after.risky) if (!before.risky.includes(p)) problems.push(`.git/${p} appeared`)
  return problems
}

// Code points HFS+ drops when it compares names (git utf8.c next_hfs_char, checked 11/30).
const HFS_IGNORABLE = /[‌-‏‪-‮⁪-⁯﻿]/g

/**
 * Whether git (or this filesystem) could treat `name` as `.git`: git's protectHFS and protectNTFS
 * rules (utf8.c is_hfs_dotgit, path.c is_ntfs_dotgit), plus APFS case and normalization folding.
 * Over-matching is fine; it only holds an item.
 */
export function isDotGitName(name) {
  const n = String(name).replace(HFS_IGNORABLE, '').normalize('NFKC').toLowerCase()
  return /^(\.git|git~1)[. ]*(:.*)?$/.test(n)
}

function startsWithGitdir(abs) {
  let fd
  try {
    fd = openSync(abs, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK)
    const buf = Buffer.alloc(16)
    const n = readSync(fd, buf, 0, 16, 0)
    return /^\s*gitdir:/i.test(buf.subarray(0, n).toString('latin1'))
  } catch { return false } finally { if (fd !== undefined) closeSync(fd) }
}

/**
 * Walks the whole clone (no git, symlinks not followed) for anything git could treat as a nested
 * repository: an entry whose name folds to `.git` (any type, see isDotGitName), any regular file
 * whose content starts with `gitdir:` whatever it is called (a gitfile can point outside the
 * clone), and any dir holding git data (HEAD + objects + refs, names case-folded). The root's own
 * `.git` dir is skipped; snapshotGitDir covers it. Also returns a fingerprint of the whole tree
 * outside the root .git (path, type, size, mtime, inode), so a later walk can prove nothing changed.
 */
export function scanClone(clone, { maxEntries = 750_000 } = {}) {
  const problems = []
  const hash = createHash('sha256')
  const stack = ['']
  let seen = 0
  while (stack.length) {
    const rel = stack.pop()
    const abs = rel ? path.join(clone, rel) : clone
    let names
    try { names = readdirSync(abs).sort() } catch (e) { problems.push(`cannot read ${rel || '.'}: ${e.code}`); continue }
    const lower = new Set(names.map((n) => n.toLowerCase()))
    if (rel && lower.has('head') && lower.has('objects') && lower.has('refs')) problems.push(`git repository data at ${rel}/`)
    for (const name of names) {
      if (++seen > maxEntries) { problems.push(`more than ${maxEntries} files; not scanned to the end`); return { problems, fingerprint: null } }
      const r = rel ? `${rel}/${name}` : name
      let st
      try { st = lstatSync(path.join(clone, r)) } catch { problems.push(`${r} vanished during the walk`); continue }
      if (!rel && name === '.git' && st.isDirectory()) continue
      const type = st.isDirectory() ? 'd' : st.isFile() ? 'f' : st.isSymbolicLink() ? 'l' : 'o'
      hash.update(`${r}\0${type}\0${st.size}\0${st.mtimeMs}\0${st.ino}\n`)
      if (isDotGitName(name)) { problems.push(`nested .git at ${r}`); continue }
      if (type === 'f' && startsWithGitdir(path.join(clone, r))) { problems.push(`gitdir: pointer file at ${r}`); continue }
      if (type === 'o') problems.push(`special file at ${r}`)
      if (type === 'd') stack.push(r)
    }
  }
  return { problems, fingerprint: hash.digest('hex') }
}

/** What must not change in the runner's pristine bare repo between its clone and the push. */
export function snapshotBare(dir) {
  return JSON.stringify({
    config: fileHash(path.join(dir, 'config')),
    hooks: listTree(path.join(dir, 'hooks')),
    objectsInfo: listTree(path.join(dir, 'objects/info')),
    info: listTree(path.join(dir, 'info')),
    risky: RISKY_GIT_PATHS.filter((p) => present(path.join(dir, p))),
  })
}

/**
 * Opens a file the runner will hand to git, refusing a symlink (O_NOFOLLOW) or anything but a
 * regular file, and returns its bytes. The caller writes them to a runner-only path.
 */
export function readRegularNoFollow(abs, maxBytes = 2_000_000_000) {
  const fd = openSync(abs, constants.O_RDONLY | constants.O_NOFOLLOW)
  try {
    const st = fstatSync(fd)
    if (!st.isFile()) throw new Error(`${path.basename(abs)} is not a regular file`)
    if (st.size > maxBytes) throw new Error(`${path.basename(abs)} is ${st.size} bytes, over the cap`)
    return readFileSync(fd)
  } finally { closeSync(fd) }
}

/** Mode-160000 entries (gitlinks) in `git ls-tree -r` output. */
export function gitlinksIn(lsTree) {
  return String(lsTree ?? '').split('\n').filter((l) => l.startsWith('160000 ')).map((l) => l.split('\t').pop())
}

/** True when `abs` resolves (symlinks followed) to a path inside `root`. */
export function resolvesInside(root, abs) {
  try {
    const r = realpathSync(root); const p = realpathSync(abs)
    return p === r || p.startsWith(r + path.sep)
  } catch { return false }
}

/**
 * Reads a file the model may have written, as data, only if it really is a regular file inside
 * the clone (a symlink to ~/.ssh/... would make the runner read and publish a secret).
 */
export function readInside(clone, rel, maxBytes = 64 * 1024) {
  const abs = path.join(clone, rel)
  if (!resolvesInside(clone, abs)) return null
  try {
    const st = statSync(abs)
    if (!st.isFile() || st.size > maxBytes) return null
    return readFileSync(abs, 'utf8')
  } catch { return null }
}

/** rm -rf of a path inside the clone, refused when it resolves outside it (a symlinked dir). */
export function rmInside(clone, rel) {
  const abs = path.join(clone, rel)
  if (!existsSync(abs) && !isLink(abs)) return false
  if (isLink(abs)) { unlinkSync(abs); return true }
  if (!resolvesInside(clone, abs)) return false
  rmSync(abs, { recursive: true, force: true })
  return true
}
