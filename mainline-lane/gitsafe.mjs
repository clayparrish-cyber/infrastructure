/**
 * Mainline build lane: the runner's own git, on a clone the model has written to.
 *
 * The model works in the clone, so after its run the clone's .git and work tree are untrusted
 * input. The runner's git runs outside the sandbox and holds the GitHub credential, so it must not
 * let anything in the clone run code or redirect the push. Three layers (security review, 11/29):
 *
 * 1. Hermetic git: no system or global config (the credential helper is passed explicitly), no
 *    hooks, no fsmonitor, no attributes file, no external diff or textconv, no replace refs, and
 *    only the https transport. Every call has a timeout and a clean environment (no CC key).
 * 2. Tamper check: .git/config, .git/hooks and the files that change how git reads a repo
 *    (alternates, info/attributes, grafts, config.worktree, commondir, modules, worktrees,
 *    refs/replace) are snapshotted right after the clone. Any change by push time = no push.
 *    Claude Code's sandbox already blocks writes to .git/config and .git/hooks (EPERM, checked on
 *    2.1.332 on 11/29) but not to the rest of .git; the nightly probe re-checks the first part.
 * 3. Explicit push: to https://github.com/<repo>.git built from config.json, never a named remote,
 *    and the commit SHA the runner resolved, after checking it descends from the base commit.
 */
import { createHash } from 'node:crypto'
import { existsSync, lstatSync, readFileSync, readdirSync } from 'node:fs'
import path from 'node:path'

/** Files and dirs under .git that change how git reads the repo. A fresh clone has none. */
export const RISKY_GIT_PATHS = [
  'objects/info/alternates', 'objects/info/http-alternates', 'info/attributes', 'info/grafts',
  'config.worktree', 'commondir', 'gitdir', 'modules', 'worktrees', 'refs/replace', 'shallow',
]

export const REPO_RE = /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/
export const BRANCH_RE = /^mainline-lane\/[a-z0-9][a-z0-9-]{0,80}$/

/** `-c` settings on every runner git call. Highest precedence, so the repo cannot override them. */
export function hardenedConfig({ ghBinary, userName, userEmail }) {
  const c = [
    'core.hooksPath=/dev/null', 'core.fsmonitor=false', 'core.attributesFile=/dev/null', 'core.pager=cat',
    'core.editor=false', 'core.askPass=', 'core.sshCommand=false', 'diff.external=', 'commit.gpgSign=false',
    'protocol.allow=never', 'protocol.https.allow=always', 'credential.helper=',
  ]
  if (ghBinary) c.push(`credential.https://github.com.helper=!${ghBinary} auth git-credential`)
  if (userName) c.push(`user.name=${userName}`)
  if (userEmail) c.push(`user.email=${userEmail}`)
  return c.flatMap((kv) => ['-c', kv])
}

/** The whole environment of a runner git call: nothing from the runner's own env. */
export function gitEnv({ home, pathEnv }) {
  return {
    HOME: home, PATH: pathEnv, LANG: 'en_US.UTF-8',
    GIT_CONFIG_NOSYSTEM: '1', GIT_CONFIG_GLOBAL: '/dev/null', GIT_ATTR_NOSYSTEM: '1',
    GIT_NO_REPLACE_OBJECTS: '1', GIT_TERMINAL_PROMPT: '0', GIT_PROTOCOL_FROM_USER: '0', GIT_OPTIONAL_LOCKS: '0',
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
  if (!existsSync(p)) return false
  const st = lstatSync(p)
  return !st.isDirectory() || readdirSync(p).length > 0
}

/** What the runner checks has not changed between the clone and the push. */
export function snapshotGitDir(clone) {
  const g = path.join(clone, '.git')
  if (!existsSync(g) || !lstatSync(g).isDirectory()) return { gitDir: false, config: null, hooks: [], risky: [] }
  const cfg = path.join(g, 'config')
  return {
    gitDir: true,
    config: existsSync(cfg) && !lstatSync(cfg).isSymbolicLink() ? sha256(readFileSync(cfg)) : 'missing-or-symlink',
    hooks: listTree(path.join(g, 'hooks')),
    risky: RISKY_GIT_PATHS.filter((p) => present(path.join(g, p))),
  }
}

/** Problems between the snapshot taken after the clone and one taken before the push. */
export function gitTamper(before, after) {
  const problems = []
  if (!after.gitDir) problems.push('.git is no longer a directory')
  if (before.config !== after.config) problems.push('.git/config changed')
  if (JSON.stringify(before.hooks) !== JSON.stringify(after.hooks)) problems.push('.git/hooks changed')
  for (const p of after.risky) if (!before.risky.includes(p)) problems.push(`.git/${p} appeared`)
  return problems
}
