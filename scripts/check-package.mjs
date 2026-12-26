#!/usr/bin/env node
/**
 * Check the invariants DSH needs from a Web plugin package before it is packed
 * or published. Run with `npm run check`; `npm pack` and `npm publish` invoke it
 * through `prepack`.
 */
import { existsSync, readFileSync, statSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = resolve(process.argv[2] ?? join(dirname(fileURLToPath(import.meta.url)), '..'))
const read = path => readFileSync(join(root, path), 'utf8')
const problems = []
const fail = message => problems.push(message)

let manifest
try {
  manifest = JSON.parse(read('package.json'))
} catch (error) {
  console.error(`check-package: cannot read package.json: ${error.message}`)
  process.exit(1)
}

const { name, version } = manifest
if (manifest.private === true) fail('package.json must not set "private": true for npm publication')
if (manifest.publishConfig?.access !== 'public') fail('package.json must set "publishConfig": { "access": "public" }')
if (manifest.license !== 'MIT') fail('package.json must declare the MIT license')
if (manifest.repository?.url !== 'git+https://github.com/pipefactory/dsh-plugin-amp-picker.git') {
  fail('package.json repository.url does not match the public GitHub repository')
}

// The Host bundle patch mounts the package by its registry name.
const patchPath = manifest.dsh?.bundle?.patch
if (typeof patchPath !== 'string') fail('package.json must declare dsh.bundle.patch')
else {
  const patch = read(patchPath)
  if (!patch.includes(`id: amp-picker`) || !patch.includes(`name: '${name}'`)) {
    fail(`${patchPath} must mount row id "amp-picker" with name "${name}"`)
  }
}

// DSH's client loader matches this factory id against the package name. A
// mismatch silently discards the browser half after a package rename.
const clientSource = read('client.js')
const clientId = /window\.__ModuleLoader__\.load\(\{\s*id:\s*'([^']+)'/.exec(clientSource)?.[1]
if (clientId === undefined) fail('client.js does not register a literal module id with __ModuleLoader__.load')
else if (clientId !== name) fail(`client.js registers "${clientId}" but package.json name is "${name}"`)

const clientExport = manifest.exports?.['./client']
if (clientExport !== './client.js') fail('package.json must export "./client" as "./client.js"')
const hostExport = manifest.exports?.['.']
if (typeof hostExport !== 'string' || !existsSync(join(root, hostExport))) {
  fail('package.json must export "." to the existing Host entry')
}
if (manifest.exports?.['./package.json'] !== './package.json') {
  fail('package.json must export "./package.json" for the Host package inventory')
}

for (const file of ['locale/en.json', 'locale/zh.json']) {
  try {
    const locale = JSON.parse(read(file))
    if (typeof locale.meta?.title !== 'string' || typeof locale.meta?.description !== 'string') {
      fail(`${file} must contain meta.title and meta.description`)
    }
  } catch (error) {
    fail(`${file} is not valid JSON: ${error.message}`)
  }
}

const iconPath = manifest.exports?.['./icon']
if (typeof iconPath !== 'string' || !existsSync(join(root, iconPath))) {
  fail('package.json must export an existing "./icon"')
} else if (statSync(join(root, iconPath)).size > 256 * 1024) {
  fail('icon exceeds the 256 KiB DSH limit')
}

for (const required of [hostExport, clientExport, patchPath, 'README.md', 'LICENSE', 'icon.svg']) {
  if (typeof required !== 'string' || !existsSync(join(root, required))) fail(`required package file is missing: ${required}`)
}
for (const entry of ['index.js', 'client.js', 'lib', 'cordis.patch.yml', 'locale/*.json', 'icon.svg', 'README.md']) {
  if (!manifest.files?.some(pattern => pattern === entry || pattern === `${entry}/` || entry.startsWith(`${pattern}/`))) {
    fail(`package.json "files" must include ${entry}`)
  }
}

if (problems.length > 0) {
  for (const problem of problems) console.error(`check-package: ${problem}`)
  process.exit(1)
}
console.log(`check-package: ${name}@${version} is ready for npm packaging`)
