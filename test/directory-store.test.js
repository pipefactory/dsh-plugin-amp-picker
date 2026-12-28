import test, { after } from 'node:test'
import assert from 'node:assert/strict'
import { promises as fs } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import {
  DirectoryStore, PickerError, MODES, rankEntries, filterByMode, normalizeMode,
  compareEntries, parseListRequest,
} from '../lib/directory-store.js'
import { apply, handleList, ROUTE } from '../index.js'

const tempRoots = []
async function fixture() {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'amp-picker-test-'))
  tempRoots.push(root)
  return root
}
async function touch(file, text = '') {
  await fs.mkdir(path.dirname(file), { recursive: true })
  await fs.writeFile(file, text)
}

after(async () => {
  await Promise.all(tempRoots.map(root => fs.rm(root, { recursive: true, force: true }).catch(() => {})))
})

test('rankEntries prioritizes matches without dropping non-matches', () => {
  const entries = [
    { name: 'my-src', kind: 'directory' },
    { name: 'src', kind: 'directory' },
    { name: 'Src-lib', kind: 'directory' },
    { name: 'xsrc', kind: 'file' },
    { name: 'src-file.js', kind: 'file' },
    { name: 'unrelated.js', kind: 'file' },
  ].sort(compareEntries)
  const result = rankEntries(entries, 'src')
  assert.deepEqual(result.items.map(item => item.name), [
    'src', 'Src-lib', 'my-src', 'src-file.js', 'xsrc', 'unrelated.js',
  ])
  assert.equal(result.matchTotal, 5)
  assert.equal(result.total, 6)
  assert.deepEqual(rankEntries(entries, '').items.map(item => item.name), [
    'my-src', 'src', 'Src-lib', 'src-file.js', 'unrelated.js', 'xsrc',
  ])
})

test('rankEntries puts matching files before unmatched directories and keeps all on zero matches', () => {
  const entries = [
    { name: 'assets', kind: 'directory' },
    { name: 'report', kind: 'directory' },
    { name: 'annual-report.pdf', kind: 'file' },
    { name: 'notes.md', kind: 'file' },
    { name: 'report.md', kind: 'file' },
  ].sort(compareEntries)
  const normal = entries.map(item => item.name)
  const ranked = rankEntries(entries, 'REPORT')
  assert.deepEqual(ranked.items.map(item => item.name), [
    'report', 'report.md', 'annual-report.pdf', 'assets', 'notes.md',
  ])
  assert.equal(ranked.matchTotal, 3)
  assert.equal(ranked.total, 5)
  assert.deepEqual(entries.map(item => item.name), normal, 'must not mutate the snapshot')

  const none = rankEntries(entries, 'missing')
  assert.deepEqual(none.items.map(item => item.name), normal)
  assert.equal(none.matchTotal, 0)
  assert.equal(none.total, entries.length)
})

test('mode helpers preserve target kinds, including links and broken links', () => {
  assert.deepEqual(MODES, ['all', 'directories', 'files'])
  assert.equal(normalizeMode(), 'all')
  assert.equal(normalizeMode('files'), 'files')
  assert.throws(() => normalizeMode('both'), error => error.code === 'BAD_REQUEST')
  const entries = [
    { name: 'real-dir', kind: 'directory', drillable: true, symlink: false },
    { name: 'dir-link', kind: 'directory', drillable: false, symlink: true },
    { name: 'real.txt', kind: 'file', drillable: false, symlink: false },
    { name: 'file-link.txt', kind: 'file', drillable: false, symlink: true },
    { name: 'broken-link', kind: 'file', drillable: false, symlink: true },
  ]
  assert.deepEqual(filterByMode(entries, 'all'), entries)
  assert.deepEqual(filterByMode(entries, 'directories').map(item => item.name), ['real-dir', 'dir-link'])
  assert.deepEqual(filterByMode(entries, 'files').map(item => item.name), ['real.txt', 'file-link.txt', 'broken-link'])
})

test('listing is shallow, shows hidden and ignored entries, and sorts folders first', async () => {
  const root = await fixture()
  await fs.mkdir(path.join(root, 'alpha', 'nested'), { recursive: true })
  await touch(path.join(root, 'alpha', 'inside.txt'), 'inside')
  await touch(path.join(root, 'nested', 'deep.txt'), 'deep')
  await touch(path.join(root, 'a.txt'), 'a')
  await touch(path.join(root, '.hidden'), 'hidden')
  await touch(path.join(root, '.gitignore'), 'node_modules\nignored.txt\n')
  await touch(path.join(root, 'ignored.txt'), 'still visible')
  await touch(path.join(root, 'node_modules', 'package', 'index.js'), 'module')
  const store = new DirectoryStore()
  const listing = await store.list({ root, segments: [], query: '', refresh: true })
  assert.equal(listing.ok, true)
  assert.equal(listing.complete, true)
  assert.equal(listing.capped, false)
  assert.equal(listing.directoryTotal, 7)
  assert.deepEqual(listing.items.map(item => item.name), [
    'alpha', 'nested', 'node_modules', '.gitignore', '.hidden', 'a.txt', 'ignored.txt',
  ])
  assert.ok(listing.items.some(item => item.name === '.hidden'))
  assert.ok(listing.items.some(item => item.name === 'ignored.txt'))
  assert.ok(listing.items.some(item => item.name === 'node_modules' && item.drillable))
  assert.equal(listing.items.find(item => item.name === 'nested').absolute, path.join(root, 'nested'))
  assert.equal(listing.items.some(item => item.name === 'deep.txt'), false, 'must not recurse')

  const child = await store.list({ root, segments: ['nested'], query: '', refresh: true })
  assert.deepEqual(child.items.map(item => item.name), ['deep.txt'])
  assert.deepEqual(child.segments, ['nested'])
})

test('directory navigation rejects traversal, missing directories, and files', async () => {
  const root = await fixture()
  await touch(path.join(root, 'dir', 'file.txt'))
  await touch(path.join(root, 'plain.txt'))
  const store = new DirectoryStore()
  await assert.rejects(store.list({ root, segments: ['..'], refresh: true }), error => error.code === 'BAD_REQUEST')
  await assert.rejects(store.list({ root, segments: ['dir', '..'], refresh: true }), error => error.code === 'BAD_REQUEST')
  await assert.rejects(store.list({ root, segments: ['dir\\..'], refresh: true }), error => error.code === 'BAD_REQUEST')
  await assert.rejects(store.list({ root, segments: ['C:'], refresh: true }), error => error.code === 'BAD_REQUEST')
  await assert.rejects(store.list({ root, segments: ['missing'], refresh: true }), error => error.code === 'NOT_FOUND')
  await assert.rejects(store.list({ root, segments: ['plain.txt'], refresh: true }), error => error.code === 'NOT_DIRECTORY')
  await assert.rejects(store.list({ root: path.join(root, 'missing-root'), segments: [], refresh: true }), error => error.code === 'WORKSPACE_UNAVAILABLE')
})

test('links are visible but never marked drillable or entered', async (t) => {
  const root = await fixture()
  await fs.mkdir(path.join(root, 'real', 'inside'), { recursive: true })
  await touch(path.join(root, 'real', 'inside', 'child.txt'))
  await fs.mkdir(path.join(root, 'links'))
  const link = path.join(root, 'links', 'junction-to-real')
  try {
    await fs.symlink(path.join(root, 'real'), link, process.platform === 'win32' ? 'junction' : 'dir')
  } catch (error) {
    t.diagnostic(`link creation unavailable: ${error.code ?? error.message}`)
    return
  }
  const store = new DirectoryStore()
  const listing = await store.list({ root, segments: ['links'], refresh: true })
  const entry = listing.items.find(item => item.name === 'junction-to-real')
  assert.equal(entry.kind, 'directory')
  assert.equal(entry.symlink, true)
  assert.equal(entry.drillable, false)
  const onlyDirs = await store.list({ root, segments: ['links'], refresh: false, mode: 'directories' })
  assert.deepEqual(onlyDirs.items.map(item => item.name), ['junction-to-real'])
  assert.equal(onlyDirs.items[0].drillable, false)
  assert.equal(onlyDirs.modeTotal, 1)
  const onlyFiles = await store.list({ root, segments: ['links'], refresh: false, mode: 'files' })
  assert.deepEqual(onlyFiles.items, [])
  assert.equal(onlyFiles.mode, 'files')
  assert.equal(onlyFiles.complete, true)
  assert.equal(onlyFiles.capped, false)
  await assert.rejects(
    store.list({ root, segments: ['links', 'junction-to-real'], refresh: true }),
    error => error.code === 'SYMLINK_NOT_ALLOWED',
  )
})

test('modes narrow candidates before ranking and counting keyword matches', async () => {
  const root = await fixture()
  await fs.mkdir(path.join(root, 'data'))
  await fs.mkdir(path.join(root, 'src'))
  await touch(path.join(root, 'notes.txt'))
  await touch(path.join(root, 'zeta.md'))
  const store = new DirectoryStore()

  const dirs = await store.list({ root, segments: [], refresh: true, mode: 'directories' })
  assert.equal(dirs.mode, 'directories')
  assert.deepEqual(dirs.items.map(item => item.name), ['data', 'src'])
  assert.equal(dirs.directoryTotal, 4, 'raw directory total stays available for empty-state wording')
  assert.equal(dirs.modeTotal, 2)
  assert.equal(dirs.matchTotal, 2)
  assert.equal(dirs.complete, true)
  assert.equal(dirs.capped, false)
  assert.equal(store.reads, 1)

  const files = await store.list({ root, segments: [], query: 'ta', refresh: false, mode: 'files' })
  assert.deepEqual(files.items.map(item => item.name), ['notes.txt', 'zeta.md'],
    'a complete mode set travels whole so the client can rank later keystrokes locally')
  assert.equal(files.directoryTotal, 4)
  assert.equal(files.modeTotal, 2)
  assert.equal(files.matchTotal, 1, 'hidden directories never count toward a files query')
  assert.equal(store.reads, 1)

  const noDirs = await store.list({ root, segments: [], query: 'notes', refresh: false, mode: 'directories' })
  assert.deepEqual(noDirs.items.map(item => item.name), ['data', 'src'])
  assert.equal(noDirs.modeTotal, 2)
  assert.equal(noDirs.matchTotal, 0)
  assert.equal(noDirs.complete, true)
  assert.equal(noDirs.capped, false)

  await assert.rejects(
    store.list({ root, segments: [], refresh: false, mode: 'unknown' }),
    error => error.code === 'BAD_REQUEST',
  )
})

test('mode limits and keyword ranking are measured inside the selected kind', async () => {
  const root = await fixture()
  for (const dir of ['data', 'src', 'tools']) await fs.mkdir(path.join(root, dir))
  for (const name of ['alpha.txt', 'beta.txt', 'gamma.txt', 'delta.txt']) await touch(path.join(root, name))
  const store = new DirectoryStore({ limit: 3 })

  const all = await store.list({ root, segments: [], refresh: true })
  assert.equal(all.mode, 'all')
  assert.equal(all.complete, false)
  assert.equal(all.capped, true)
  assert.equal(all.directoryTotal, 7)
  assert.equal(all.modeTotal, 7)
  assert.equal(all.matchTotal, 7)
  assert.deepEqual(all.items.map(item => item.name), ['data', 'src', 'tools'])
  assert.equal(store.reads, 1)

  const dirs = await store.list({ root, segments: [], refresh: false, mode: 'directories' })
  assert.equal(dirs.complete, true, 'a mode set of exactly the limit is complete')
  assert.equal(dirs.capped, false, 'a large raw directory does not cap a small mode set')
  assert.deepEqual(dirs.items.map(item => item.name), ['data', 'src', 'tools'])
  assert.equal(dirs.modeTotal, 3)
  assert.equal(dirs.directoryTotal, 7)

  const files = await store.list({ root, segments: [], refresh: false, mode: 'files' })
  assert.equal(files.complete, false)
  assert.equal(files.capped, true)
  assert.equal(files.modeTotal, 4)
  assert.equal(files.matchTotal, 4)
  assert.equal(files.directoryTotal, 7)
  assert.deepEqual(files.items.map(item => item.name), ['alpha.txt', 'beta.txt', 'delta.txt'])

  const narrowedFiles = await store.list({ root, segments: [], query: 'ta', refresh: false, mode: 'files' })
  assert.equal(narrowedFiles.matchTotal, 2, 'the matching directory "data" is not counted in files mode')
  assert.deepEqual(narrowedFiles.items.map(item => item.name), ['beta.txt', 'delta.txt', 'alpha.txt'])
  assert.equal(narrowedFiles.modeTotal, 4)
  assert.equal(narrowedFiles.directoryTotal, 7)
  assert.equal(store.reads, 1, 'all mode queries reuse the same raw directory snapshot')

  const narrowedDirs = await store.list({ root, segments: [], query: 'ta', refresh: false, mode: 'directories' })
  assert.equal(narrowedDirs.matchTotal, 1)
  assert.deepEqual(narrowedDirs.items.map(item => item.name), ['data', 'src', 'tools'],
    'a complete mode set is returned whole and ranked locally by the client')
  assert.equal(narrowedDirs.modeTotal, 3)
})

test('oversized directories page at 500, rank the full snapshot, and reuse cache', async () => {
  const root = await fixture()
  await Promise.all(Array.from({ length: 520 }, (_, index) => fs.writeFile(
    path.join(root, `item-${String(index).padStart(4, '0')}.txt`), '',
  )))
  const store = new DirectoryStore()
  const first = await store.list({ root, segments: [], query: '', refresh: true })
  assert.equal(first.complete, false)
  assert.equal(first.capped, true)
  assert.equal(first.directoryTotal, 520)
  assert.equal(first.items.length, 500)
  assert.equal(first.matchTotal, 520)
  assert.equal(store.reads, 1)

  const ranked = await store.list({ root, segments: [], query: 'item-051', refresh: false })
  assert.equal(store.reads, 1, 'ranking uses the cached full directory snapshot')
  assert.equal(ranked.matchTotal, 10)
  assert.equal(ranked.items.length, 500)
  assert.deepEqual(ranked.items.slice(0, 10).map(item => item.name), [
    'item-0510.txt', 'item-0511.txt', 'item-0512.txt', 'item-0513.txt', 'item-0514.txt',
    'item-0515.txt', 'item-0516.txt', 'item-0517.txt', 'item-0518.txt', 'item-0519.txt',
  ])
  assert.equal(ranked.items[10].name, 'item-0000.txt', 'unmatched items fill the remaining slots in normal order')
  assert.ok(ranked.items.slice(10).every(item => !item.name.includes('item-051')))

  const none = await store.list({ root, segments: [], query: 'missing', refresh: false })
  assert.equal(none.matchTotal, 0)
  assert.equal(none.items.length, 500)
  assert.equal(none.items[0].name, 'item-0000.txt')
  assert.equal(none.modeTotal, 520)

  const refreshed = await store.list({ root, segments: [], query: '', refresh: true })
  assert.equal(store.reads, 2)
  assert.equal(refreshed.directoryTotal, 520)
})

test('oversized ranking returns only hits when more than 500 match', async () => {
  const root = await fixture()
  await Promise.all([
    ...Array.from({ length: 505 }, (_, index) => fs.writeFile(
      path.join(root, `hit-${String(index).padStart(4, '0')}.txt`), '',
    )),
    ...Array.from({ length: 5 }, (_, index) => fs.writeFile(
      path.join(root, `other-${String(index).padStart(4, '0')}.txt`), '',
    )),
  ])
  const store = new DirectoryStore()
  const hits = await store.list({ root, segments: [], query: 'hit', refresh: true })
  assert.equal(hits.modeTotal, 510)
  assert.equal(hits.matchTotal, 505)
  assert.equal(hits.items.length, 500)
  assert.ok(hits.items.every(item => item.name.startsWith('hit-')))
  assert.equal(hits.items[0].name, 'hit-0000.txt')
  assert.equal(hits.items[499].name, 'hit-0499.txt')
  assert.equal(store.reads, 1)

  const others = await store.list({ root, segments: [], query: 'other', refresh: false })
  assert.equal(others.matchTotal, 5)
  assert.equal(others.items.length, 500)
  assert.deepEqual(others.items.slice(0, 5).map(item => item.name), [
    'other-0000.txt', 'other-0001.txt', 'other-0002.txt', 'other-0003.txt', 'other-0004.txt',
  ])
  assert.equal(others.items[5].name, 'hit-0000.txt', 'unmatched items keep their normal order after hits')
  assert.equal(store.reads, 1)
})

test('parseListRequest validates request shapes', () => {
  assert.deepEqual(parseListRequest({ sessionId: 's' }),
    { sessionId: 's', segments: [], query: '', refresh: true, mode: 'all' })
  assert.deepEqual(parseListRequest({ sessionId: 's', segments: ['a'], query: 'x', refresh: false }),
    { sessionId: 's', segments: ['a'], query: 'x', refresh: false, mode: 'all' })
  assert.equal(parseListRequest({ sessionId: 's', mode: 'directories' }).mode, 'directories')
  assert.equal(parseListRequest({ sessionId: 's', mode: 'files' }).mode, 'files')
  assert.throws(() => parseListRequest(null), error => error.code === 'BAD_REQUEST')
  assert.throws(() => parseListRequest({}), error => error.code === 'BAD_REQUEST')
  assert.throws(() => parseListRequest({ sessionId: 's', query: 3 }), error => error.code === 'BAD_REQUEST')
  assert.throws(() => parseListRequest({ sessionId: 's', refresh: 'yes' }), error => error.code === 'BAD_REQUEST')
  assert.throws(() => parseListRequest({ sessionId: 's', mode: 'unknown' }), error => error.code === 'BAD_REQUEST')
  assert.throws(() => parseListRequest({ sessionId: 's', mode: 3 }), error => error.code === 'BAD_REQUEST')
})

function fakeContext(root, { remote = false, session = true } = {}) {
  const routes = []
  const connection = { fetch: { register: route => { routes.push(route); return async () => {} } } }
  const ctx = {
    effects: [],
    connection,
    get(name) {
      if (name === 'sessions') return { get: id => session && id === 's1' ? { id } : undefined }
      if (name === 'workingDirectory') return {
        host: () => remote ? { id: 'ssh', cwd: '/remote' } : undefined,
        get: () => root,
      }
      if (name === 'connection') return connection
      return undefined
    },
    effect(fn) {
      const dispose = fn()
      ctx.effects.push(dispose)
      return dispose
    },
  }
  return { ctx, routes }
}

test('host route resolves the live session cwd and returns JSON errors', async () => {
  const root = await fixture()
  await touch(path.join(root, 'ok.txt'))
  const { ctx, routes } = fakeContext(root)
  apply(ctx)
  assert.equal(routes.length, 2)
  assert.equal(routes[0].path, ROUTE)
  assert.equal(routes[1].path, '/api/amp-picker.replies')
  assert.deepEqual(routes[0].methods, ['POST'])
  assert.equal(routes[0].requestBody, 'buffered')
  const ok = await routes[0].fetch(new Request('http://127.0.0.1/api/amp-picker.list', {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ sessionId: 's1', segments: [], query: '', refresh: true }),
  }))
  assert.equal(ok.status, 200)
  assert.equal(ok.headers.get('cache-control'), 'no-store')
  const payload = await ok.json()
  assert.equal(payload.ok, true)
  assert.equal(payload.mode, 'all')
  assert.deepEqual(payload.items.map(item => item.name), ['ok.txt'])

  const onlyDirs = await routes[0].fetch(new Request('http://127.0.0.1/api/amp-picker.list', {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ sessionId: 's1', mode: 'directories' }),
  }))
  assert.equal(onlyDirs.status, 200)
  const dirsPayload = await onlyDirs.json()
  assert.equal(dirsPayload.mode, 'directories')
  assert.equal(dirsPayload.modeTotal, 0)
  assert.equal(dirsPayload.directoryTotal, 1)
  assert.deepEqual(dirsPayload.items, [])

  const invalidMode = await routes[0].fetch(new Request('http://127.0.0.1/api/amp-picker.list', {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ sessionId: 's1', mode: 'symlinks' }),
  }))
  assert.equal(invalidMode.status, 400)
  assert.equal((await invalidMode.json()).error.code, 'BAD_REQUEST')

  const bad = await routes[0].fetch(new Request('http://127.0.0.1/api/amp-picker.list', {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: 'not json',
  }))
  assert.equal(bad.status, 400)
  assert.equal((await bad.json()).error.code, 'BAD_REQUEST')

  const remote = await handleList(
    fakeContext(root, { remote: true }).ctx, new DirectoryStore(),
    new Request('http://127.0.0.1/api/amp-picker.list', {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ sessionId: 's1' }),
    }),
  )
  assert.equal(remote.status, 409)
  assert.equal((await remote.json()).error.code, 'REMOTE_WORKSPACE_UNSUPPORTED')

  const gone = await handleList(
    fakeContext(root, { session: false }).ctx, new DirectoryStore(),
    new Request('http://127.0.0.1/api/amp-picker.list', {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ sessionId: 's1' }),
    }),
  )
  assert.equal(gone.status, 409)
  assert.equal((await gone.json()).error.code, 'WORKSPACE_UNAVAILABLE')
})
