#!/usr/bin/env node
// Build the site and deploy it to Cloudflare Pages (project `fractals`, served at fractals.cashil.dev).
//   pnpm run deploy                  from a clean main that is level with origin/main: build dist/,
//                                    upload it to the `staging` branch and print its URL. Nothing is live yet.
//   pnpm run deploy -- --promote     upload that same commit to production (main)
//   pnpm run deploy -- --preview     build and deploy a preview from any branch (preview.fractals.pages.dev)
//   pnpm run deploy -- --dry         build only, no upload
// Needs `pnpm exec wrangler login` once on the machine. Builds run locally, never in GitHub Actions
// or a Cloudflare build. The Pages project is created the first time if it doesn't exist.
import { spawnSync } from 'node:child_process'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const PROJECT = 'fractals'
const DOMAIN = 'https://fractals.cashil.dev'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const dist = join(root, 'dist')
const marker = join(root, '.staged.json')
const args = process.argv.slice(2)
const preview = args.includes('--preview')
const dry = args.includes('--dry')
const promoting = args.includes('--promote')
const win = process.platform === 'win32'

function run(cmd, cmdArgs, options = {}) {
  // Windows can only start pnpm.cmd through a shell.
  const r = spawnSync(win && cmd === 'pnpm' ? 'pnpm.cmd' : cmd, cmdArgs, { cwd: root, encoding: 'utf8', shell: win && cmd === 'pnpm', ...options })
  if (r.error) throw r.error
  return r
}
const git = (...a) => run('git', a).stdout.trim()
const wrangler = (a, options) => run('pnpm', ['exec', 'wrangler', ...a], options)
function stop(message) {
  console.error(message)
  process.exit(1)
}

const branch = git('rev-parse', '--abbrev-ref', 'HEAD')
const dirty = git('status', '--porcelain')
if (!preview && !dry) {
  if (branch !== 'main') stop(`deploy only from main (now: ${branch}); use --preview for a preview`)
  if (dirty) stop(`uncommitted changes:\n${dirty}`)
  run('git', ['fetch', '--quiet', 'origin', 'main'], { stdio: 'inherit' })
  if (git('rev-parse', 'HEAD') !== git('rev-parse', 'origin/main')) stop('main is not level with origin/main: git pull first')
}
const sha = git('rev-parse', 'HEAD')

function upload(to) {
  const r = wrangler(['pages', 'deploy', dist, '--project-name', PROJECT, '--branch', to,
    '--commit-hash', sha, '--commit-message', `fractals ${sha.slice(0, 7)}`, '--commit-dirty', String(Boolean(dirty))])
  process.stdout.write(r.stdout ?? '')
  process.stderr.write(r.stderr ?? '')
  return r
}

if (promoting) {
  const staged = existsSync(marker) ? JSON.parse(readFileSync(marker, 'utf8')) : null
  if (staged?.sha !== sha) {
    stop(`nothing staged for ${sha.slice(0, 7)} (staged: ${staged?.sha?.slice(0, 7) ?? 'none'}): run pnpm run deploy first and check the staging URL`)
  }
  if (upload('main').status !== 0) stop('uploading to production failed')
  console.log(`Live: ${DOMAIN}`)
  process.exit(0)
}

const build = run('pnpm', ['run', 'build'], { stdio: 'inherit' })
if (build.status !== 0) stop('build failed; nothing was published')
if (dry) process.exit(0)

const list = wrangler(['pages', 'project', 'list'])
if (list.status !== 0) stop(`wrangler doesn't work (first: pnpm exec wrangler login):\n${list.stderr}`)
if (!list.stdout.split(/\r?\n/).some((line) => line.split(/[\s│|]+/).includes(PROJECT))) {
  console.log(`Pages project ${PROJECT} doesn't exist yet; creating it`)
  // --force: newer wrangler versions otherwise offer to make a Workers project instead.
  const make = wrangler(['pages', 'project', 'create', PROJECT, '--production-branch', 'main', '--force'], { stdio: 'inherit' })
  if (make.status !== 0) stop('creating the project failed')
}

if (preview) process.exit(upload('preview').status ?? 1)

const r = upload('staging')
if (r.status !== 0) stop('uploading to staging failed')
const url = `${r.stdout}${r.stderr}`.match(/https:\/\/staging\.[a-z0-9-]+\.pages\.dev/)?.[0] ?? '(see the wrangler output above)'
writeFileSync(marker, `${JSON.stringify({ sha, url }, null, 2)}\n`)
console.log(`Staged at ${url}. Nothing is live yet: check it, then pnpm run deploy -- --promote`)
