import test, { after } from 'node:test'
import assert from 'node:assert/strict'
import { promises as fs } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import {
  DirectoryStore, PickerError, filterEntries, compareEntries, parseListRequest,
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

test('filterEntries keeps directories first and ranks prefixes inside each group', () => {
  const entries = [
    { name: 'my-src', kind: 'directory' },
    { name: 'src', kind: 'directory' },
    { name: 'Src-lib', kind: 'directory' },
    { name: 'xsrc', kind: 'file' },
    { name: 'src-file.js', kind: 'file' },
    { name: 'unrelated.js', kind: 'file' },
  ].sort(compareEntries)
  const result = filterEntries(entries, 'src')
  assert.deepEqual(result.items.map(item => item.name), ['src', 'Src-lib', 'my-src', 'src-file.js', 'xsrc'])
  assert.equal(result.matchTotal, 5)
  assert.equal(result.total, 6)
  assert.deepEqual(filterEntries(entries, '').items.map(item => item.name), [
    'my-src', 'src', 'Src-lib', 'src-file.js', 'unrelated.js', 'xsrc',
  ])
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
  await assert.rejects(
    store.list({ root, segments: ['links', 'junction-to-real'], refresh: true }),
    error => error.code === 'SYMLINK_NOT_ALLOWED',
  )
})

test('oversized directories page at 500, filter the full snapshot, and reuse cache', async () => {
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

  const filtered = await store.list({ root, segments: [], query: 'item-051', refresh: false })
  assert.equal(store.reads, 1, 'filtering uses the cached full directory snapshot')
  assert.equal(filtered.matchTotal, 10)
  assert.equal(filtered.items.length, 10)
  assert.ok(filtered.items.some(item => item.name === 'item-0519.txt'))
  assert.ok(filtered.items.every(item => item.name.includes('item-051')))

  const refreshed = await store.list({ root, segments: [], query: '', refresh: true })
  assert.equal(store.reads, 2)
  assert.equal(refreshed.directoryTotal, 520)
})

test('parseListRequest validates request shapes', () => {
  assert.deepEqual(parseListRequest({ sessionId: 's' }), { sessionId: 's', segments: [], query: '', refresh: true })
  assert.deepEqual(parseListRequest({ sessionId: 's', segments: ['a'], query: 'x', refresh: false }),
    { sessionId: 's', segments: ['a'], query: 'x', refresh: false })
  assert.throws(() => parseListRequest(null), error => error.code === 'BAD_REQUEST')
  assert.throws(() => parseListRequest({}), error => error.code === 'BAD_REQUEST')
  assert.throws(() => parseListRequest({ sessionId: 's', query: 3 }), error => error.code === 'BAD_REQUEST')
  assert.throws(() => parseListRequest({ sessionId: 's', refresh: 'yes' }), error => error.code === 'BAD_REQUEST')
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
  assert.equal(routes.length, 1)
  assert.equal(routes[0].path, ROUTE)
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
  assert.deepEqual(payload.items.map(item => item.name), ['ok.txt'])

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
