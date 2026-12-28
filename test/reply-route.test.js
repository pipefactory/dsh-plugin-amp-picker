import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, writeFile, mkdir, rm, unlink } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { apply, handleReplies, parseReplyRequest, REPLY_ROUTE } from '../index.js'
import { ReplyFileStore } from '../lib/reply-file-store.js'

function replyEvents(root, text, turn = 1, closed = true) {
  const base = [
    { seq: turn * 10 - 9, type: 'turn/start', data: { turn } },
    {
      seq: turn * 10 - 8,
      type: 'assistant/message',
      surfaceOp: 'append',
      data: {
        turn,
        step: 1,
        message: { role: 'assistant', content: [{ type: 'text', text }] },
      },
    },
    { seq: turn * 10 - 7, type: 'turn/end', data: { turn, reason: { kind: 'completed' } } },
  ]
  return closed ? base : base.slice(0, 2)
}

function fakeContext({ root, remote = false, readSession, live = true }) {
  const routes = []
  const connection = { fetch: { register: route => { routes.push(route); return async () => {} } } }
  const ctx = {
    connection,
    get(name) {
      if (name === 'sessions') return { get: id => live && id === 's1' ? { id } : undefined }
      if (name === 'workingDirectory') {
        return {
          host: () => remote ? { id: 'ssh', cwd: '/remote' } : undefined,
          get: () => root,
        }
      }
      if (name === 'sessionQuery') return { readSession }
      if (name === 'connection') return connection
      return undefined
    },
    effect(fn) {
      return fn()
    },
  }
  return { ctx, routes }
}

async function post(route, body) {
  return route.fetch(new Request(`http://127.0.0.1${REPLY_ROUTE}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  }))
}

test('parseReplyRequest accepts only a non-empty sessionId', () => {
  assert.equal(parseReplyRequest({ sessionId: 's1' }), 's1')
  for (const body of [null, [], {}, { sessionId: '' }, { sessionId: 3 }]) {
    assert.throws(() => parseReplyRequest(body), error => error.code === 'BAD_REQUEST')
  }
})

test('host route returns fresh absolute paths with the live local workspace root', async () => {
  const temp = await mkdtemp(path.join(os.tmpdir(), 'amp-picker-route-'))
  try {
    const a = path.join(temp, 'a.txt')
    const b = path.join(temp, 'b.txt')
    const folder = path.join(temp, 'folder')
    await writeFile(a, 'a')
    await writeFile(b, 'b')
    await mkdir(folder)
    let events = replyEvents(temp, `[a](${temp}/a.txt) [folder](${temp}/folder) [missing](${temp}/missing.txt)`)
    const { ctx, routes } = fakeContext({
      root: temp,
      readSession: async () => ({ session: { cwd: temp }, events }),
    })
    apply(ctx)
    assert.equal(routes.length, 2)
    assert.equal(routes[1].path, REPLY_ROUTE)
    assert.deepEqual(routes[1].methods, ['POST'])
    assert.equal(routes[1].requestBody, 'buffered')

    const first = await post(routes[1], { sessionId: 's1' })
    assert.equal(first.status, 200)
    assert.equal(first.headers.get('cache-control'), 'no-store')
    const payload = await first.json()
    assert.equal(payload.ok, true)
    assert.equal(payload.rootPath, temp)
    assert.deepEqual(payload.items.map(item => item.name), ['a.txt'])
    assert.equal(payload.items[0].absolute, a)
    assert.equal(payload.total, 1)

    // A later committed final reply updates recency. A removed file disappears
    // on the next request because existence is never cached across reads.
    await unlink(a)
    events = events.concat(replyEvents(temp, `[b](${temp}/b.txt)`, 2))
    const second = await (await post(routes[1], { sessionId: 's1' })).json()
    assert.deepEqual(second.items.map(item => item.name), ['b.txt'])

    // A newer reply mentioning both is reflected without restarting the Host.
    await writeFile(a, 'a again')
    events = events.concat(replyEvents(temp, `[b](${temp}/b.txt) then [a](${temp}/a.txt)`, 3))
    const third = await (await post(routes[1], { sessionId: 's1' })).json()
    assert.deepEqual(third.items.map(item => item.name), ['b.txt', 'a.txt'])
  } finally {
    await rm(temp, { recursive: true, force: true })
  }
})

test('host route does not use a remote root but still exposes existing explicit local files', async () => {
  const temp = await mkdtemp(path.join(os.tmpdir(), 'amp-picker-route-remote-'))
  try {
    const local = path.join(temp, 'local.txt')
    await writeFile(local, 'x')
    const events = replyEvents(temp, `[rel](docs/local.md) [abs](${local})`)
    const { ctx, routes } = fakeContext({
      root: temp,
      remote: true,
      readSession: async () => ({ session: { cwd: temp }, events }),
    })
    apply(ctx)
    const result = await post(routes[1], { sessionId: 's1' })
    assert.equal(result.status, 200)
    const payload = await result.json()
    assert.equal(payload.rootPath, null)
    assert.deepEqual(payload.items.map(item => item.name), ['local.txt'])
  } finally {
    await rm(temp, { recursive: true, force: true })
  }
})

test('host route keeps JSON errors for invalid requests and history failures', async () => {
  const temp = await mkdtemp(path.join(os.tmpdir(), 'amp-picker-route-errors-'))
  try {
    const { ctx, routes } = fakeContext({
      root: temp,
      readSession: async () => { throw new Error('history unavailable') },
    })
    apply(ctx)
    const badJson = await post(routes[1], 'not json')
    assert.equal(badJson.status, 400)
    assert.equal((await badJson.json()).error.code, 'BAD_REQUEST')
    const missing = await post(routes[1], { sessionId: '' })
    assert.equal(missing.status, 400)
    const failed = await post(routes[1], { sessionId: 's1' })
    assert.equal(failed.status, 500)
    assert.equal(failed.headers.get('content-type'), 'application/json; charset=utf-8')
    const errorPayload = await failed.json()
    assert.equal(errorPayload.ok, false)
    assert.equal(errorPayload.error.code, 'READ_FAILED')
  } finally {
    await rm(temp, { recursive: true, force: true })
  }
})

test('handleReplies cancels through the request signal without inventing success', async () => {
  const ctx = fakeContext({ root: null, readSession: async () => ({}) }).ctx
  const controller = new AbortController()
  controller.abort()
  const request = new Request(`http://127.0.0.1${REPLY_ROUTE}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ sessionId: 's1' }),
    signal: controller.signal,
  })
  const response = await handleReplies(ctx, new ReplyFileStore({
    readSession: async () => ({ session: {}, events: [] }),
  }), request)
  assert.equal(response.status, 499)
  assert.equal((await response.json()).error.code, 'ABORTED')
})
