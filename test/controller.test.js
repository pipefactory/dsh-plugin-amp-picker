import test from 'node:test'
import assert from 'node:assert/strict'

function listenerStore() {
  const listeners = new Map()
  return {
    addEventListener(type, listener) {
      const list = listeners.get(type) ?? []
      list.push(listener)
      listeners.set(type, list)
    },
    removeEventListener(type, listener) {
      const list = listeners.get(type)
      if (list === undefined) return
      const index = list.indexOf(listener)
      if (index >= 0) list.splice(index, 1)
    },
    dispatch(type, event) {
      for (const listener of [...(listeners.get(type) ?? [])]) {
        if (event.immediateStopped === true) break
        listener(event)
      }
      return event
    },
  }
}

const windowEvents = listenerStore()
const documentEvents = listenerStore()
let definition
function createMemoryStorage() {
  const values = new Map()
  return {
    values,
    failReads: false,
    failWrites: false,
    getItem(key) {
      if (this.failReads) throw new Error('storage unavailable')
      return values.has(key) ? values.get(key) : null
    },
    setItem(key, value) {
      if (this.failWrites) throw new Error('quota exceeded')
      values.set(key, String(value))
    },
    removeItem(key) {
      if (this.failWrites) throw new Error('storage unavailable')
      values.delete(key)
    },
    clear() {
      values.clear()
    },
  }
}
const memoryStorage = createMemoryStorage()
globalThis.window = {
  ...windowEvents,
  localStorage: memoryStorage,
  __ModuleLoader__: {
    load(input) {
      definition = input
    },
  },
}
globalThis.document = {
  ...documentEvents,
  baseURI: 'http://amp-picker.test/',
}
await import('../client.js')
const plugin = definition.factory(name => {
  if (name === 'react') return { createElement() {} }
  throw new Error(`unexpected module ${name}`)
})
const t = plugin.__test

const ROOT = 'C:\\ws'
const tick = () => new Promise(resolve => setTimeout(resolve, 0))
async function settle() {
  for (let index = 0; index < 5; index += 1) await tick()
}

let sessionCounter = 0

function directory(name, absolute) {
  return { name, kind: 'directory', absolute, drillable: true, symlink: false }
}

function file(name, absolute) {
  return { name, kind: 'file', absolute, drillable: false, symlink: false }
}

function defaultTree() {
  return new Map([
    ['', [
      directory('A', `${ROOT}\\A`),
      file('loose.txt', `${ROOT}\\loose.txt`),
      file('你好.txt', `${ROOT}\\你好.txt`),
    ]],
    ['A', [
      directory('B', `${ROOT}\\A\\B`),
      file('a-file.txt', `${ROOT}\\A\\a-file.txt`),
    ]],
    ['A/B', [
      directory('C', `${ROOT}\\A\\B\\C`),
      file('b-file.txt', `${ROOT}\\A\\B\\b-file.txt`),
    ]],
    ['A/B/C', [
      file('inside.txt', `${ROOT}\\A\\B\\C\\inside.txt`),
    ]],
  ])
}

function createHost(options = {}) {
  const tree = options.tree ?? defaultTree()
  const requests = []
  const host = {
    root: options.root ?? ROOT,
    tree,
    requests,
    intercept: null,
    replyIntercept: null,
    replies: { ok: true, rootPath: ROOT, items: [], total: 0 },
  }

  function listing(request) {
    const key = request.segments.join('/')
    const node = host.tree.get(key)
    if (node === undefined) {
      return { ok: false, error: { code: 'NOT_FOUND', message: 'missing' } }
    }
    const all = node
    const items = request.mode === 'directories'
      ? all.filter(item => item.kind === 'directory')
      : request.mode === 'files' ? all.filter(item => item.kind === 'file') : all
    return {
      ok: true,
      mode: request.mode,
      segments: request.segments,
      directory: key === '' ? host.root : `${host.root}\\${request.segments.join('\\')}`,
      rootPath: host.root,
      rootName: 'ws',
      items,
      complete: true,
      directoryTotal: all.length,
      modeTotal: items.length,
      matchTotal: items.length,
      fetchedAt: 1,
    }
  }
  host.listing = listing

  function replyListing() {
    const payload = typeof host.replies === 'function' ? host.replies() : host.replies
    return payload
  }
  host.replyListing = replyListing

  globalThis.fetch = async (url, init) => {
    const request = JSON.parse(init.body)
    const repliesRoute = String(url).endsWith(t.__test?.REPLY_ROUTE ?? '/api/amp-picker.replies')
    requests.push({ ...request, route: repliesRoute ? 'replies' : 'list', signal: init.signal })
    const intercepted = repliesRoute
      ? host.replyIntercept?.(request, requests.length - 1)
      : host.intercept?.(request, requests.length - 1)
    if (intercepted !== undefined) return intercepted
    return { ok: true, json: async () => repliesRoute ? replyListing() : listing(request) }
  }
  return host
}

function createFacade() {
  let text = ''
  let caret = 0
  let draftRev = 0
  let phase = 'plain'
  let claim
  let failInsertReferences = false
  const references = []
  const subscribers = new Set()
  const facade = {}
  Object.defineProperty(facade, 'projection', {
    get() {
      return { detectText: text, caret }
    },
  })
  facade.state = {
    subscribe(listener) {
      subscribers.add(listener)
      return () => subscribers.delete(listener)
    },
    getSnapshot() {
      return {
        draft: text,
        draftRev,
        phase,
        ...(claim === undefined ? {} : { claim }),
      }
    },
  }
  const notify = () => {
    for (const listener of [...subscribers]) listener()
  }
  facade.setText = (nextText, nextCaret = nextText.length) => {
    text = nextText
    caret = nextCaret
    draftRev += 1
    notify()
  }
  facade.setPhase = (nextPhase, nextClaim) => {
    phase = nextPhase
    claim = nextClaim
    notify()
  }
  facade.lockCompact = () => {
    facade.setPhase('submitting', { name: 'compact', token: '/compact ' })
  }
  facade.unlock = () => {
    facade.setPhase('plain', undefined)
  }
  facade.canInsertReferences = () => phase !== 'adjudicating' && phase !== 'submitting' && phase !== 'sending'
  facade.insertText = (value, span) => {
    if (span.draftRev !== draftRev) return false
    if (!facade.canInsertReferences()) return false
    text = `${text.slice(0, span.start)}${value}${text.slice(span.end)}`
    caret = span.start + value.length
    draftRev += 1
    notify()
    return true
  }
  facade.insertReference = (reference, span) => {
    if (failInsertReferences || span.draftRev !== draftRev || !facade.canInsertReferences()) return false
    references.push({ reference, span: { ...span } })
    text = `${text.slice(0, span.start)}${reference.ref}${text.slice(span.end)}`
    caret = span.start + reference.ref.length
    draftRev += 1
    notify()
    return true
  }
  facade.references = references
  facade.failInsertReferences = (fail) => {
    failInsertReferences = fail
  }
  return facade
}

function event(type, properties = {}) {
  const result = {
    key: '',
    target: null,
    ctrlKey: false,
    altKey: false,
    metaKey: false,
    shiftKey: false,
    isComposing: false,
    keyCode: 0,
    repeat: false,
    defaultPrevented: false,
    immediateStopped: false,
    preventDefault() {
      this.defaultPrevented = true
    },
    stopPropagation() {},
    stopImmediatePropagation() {
      this.immediateStopped = true
    },
    ...properties,
  }
  return result
}

function createEnvironment(host, options = {}) {
  if (options.sessionId === undefined) sessionCounter += 1
  const sessionId = options.sessionId ?? `amp-controller-${sessionCounter}`
  const facade = createFacade()
  let currentRoot = Object.hasOwn(options, 'root') ? options.root : ROOT
  let editable = true
  const target = {
    nodeType: 1,
    closest(selector) {
      if (selector.includes('data-composer-input')) return target
      return selector.includes('contenteditable') && editable ? target : null
    },
  }
  const card = {
    contains(element) {
      return element === target
    },
  }
  const anchor = {
    closest(selector) {
      return selector === '[data-composer-card]' ? card : null
    },
  }
  const off = () => {}
  const cwdListeners = new Set()
  const windowListeners = new Set()
  let eventWindow = { entries: [], hasMore: false, revision: 0, change: { kind: 'replace', entries: [] } }
  const eventSource = {
    getSnapshot: () => eventWindow,
    subscribe(listener) {
      windowListeners.add(listener)
      return () => windowListeners.delete(listener)
    },
  }
  const emitWindow = (change) => {
    eventWindow = { ...eventWindow, revision: eventWindow.revision + 1, change }
    for (const listener of [...windowListeners]) listener()
  }
  const ctx = {
    get(name) {
      if (name === 'sessions') {
        return {
          binding() {
            return {
              ctx: {},
              eventSource,
              session: {
                projections: {
                  faceOf() {
                    return {
                      getSnapshot: () => currentRoot,
                      subscribe(listener) {
                        cwdListeners.add(listener)
                        return () => cwdListeners.delete(listener)
                      },
                    }
                  },
                },
              },
            }
          },
          list: { getSnapshot: () => ({}), subscribe: off },
        }
      }
      if (name === 'conversation') return { input: { for: () => facade } }
      return undefined
    },
  }
  const controller = t.createPickerController(ctx, { sessionId, inputActions: facade })
  const unmount = controller.mount()
  controller.setAnchor(anchor)
  const key = properties => event('keydown', { target, ...properties })
  const lockCompact = () => {
    editable = false
    facade.lockCompact()
  }
  const unlock = () => {
    editable = true
    facade.unlock()
  }
  const setEditable = (value) => { editable = value === true }
  const setRoot = (next) => {
    currentRoot = next
    for (const listener of [...cwdListeners]) listener()
  }
  return {
    controller, facade, target, key, unmount, lockCompact, unlock, setEditable, emitWindow,
    sessionId, setRoot,
  }
}

async function openPicker(env) {
  const press = env.key({ key: '&' })
  windowEvents.dispatch('keydown', press)
  env.facade.setText('&', 1)
  await settle()
  assert.equal(env.controller.getSnapshot().open, true)
  return press
}

function replyPayload(absolutes, rootPath = ROOT) {
  return {
    ok: true,
    rootPath,
    items: absolutes.map(absolute => ({ absolute, name: absolute.split('\\').pop(), kind: 'file' })),
    total: absolutes.length,
  }
}

function deferredReply() {
  let settle
  const promise = new Promise(resolve => {
    settle = payload => resolve({ ok: true, json: async () => payload })
  })
  return { promise, resolve: settle }
}

async function switchSpace(env) {
  const press = env.key({ key: 'M', ctrlKey: true, shiftKey: true })
  windowEvents.dispatch('keydown', press)
  await settle()
  return press
}

async function typeQuery(env, query) {
  env.facade.setText(`&${query}`, query.length + 1)
  await settle()
}

function visible(controller) {
  return t.visibleFor(t.activeView(controller.getSnapshot()))
}

function highlightedName(controller) {
  const controllerState = controller.getSnapshot()
  return visible(controller)[controllerState.highlight]?.name
}

async function drillToC(env) {
  env.controller.drillAt(0)
  await settle()
  assert.deepEqual(env.controller.getSnapshot().segments, ['A'])
  env.controller.drillAt(0)
  await settle()
  assert.deepEqual(env.controller.getSnapshot().segments, ['A', 'B'])
  env.controller.drillAt(0)
  await settle()
  assert.deepEqual(env.controller.getSnapshot().segments, ['A', 'B', 'C'])
}

test('path helpers locate upward focus without mixing depths or path spelling', () => {
  const directories = ['C:\\ws', 'C:\\ws\\A', 'C:\\ws\\A\\B', 'c:/ws/a/b/c/']
  assert.equal(t.upwardFocus(directories, 2), 'c:/ws/a/b/c/')
  assert.equal(t.upwardFocus(directories, 1), 'C:\\ws\\A\\B')
  assert.equal(t.upwardFocus(directories, 0), 'C:\\ws\\A')
  assert.equal(t.upwardFocus([], 0), null)
  assert.equal(t.upwardFocus(directories, -1), null)
  const items = [directory('A', 'C:\\ws\\A'), directory('B', 'C:\\ws\\A\\B')]
  assert.equal(t.indexOfPath(items, 'c:/ws/a/b/'), 1)
  assert.equal(t.indexOfPath(items, 'C:\\ws\\missing'), -1)
  assert.equal(t.indexOfPath([], 'C:\\ws\\A'), -1)
})

test('plain back highlights the directory just left, all the way to workspace root', async () => {
  const host = createHost()
  const env = createEnvironment(host)
  try {
    await openPicker(env)
    assert.equal(highlightedName(env.controller), 'A')
    await drillToC(env)

    const backToB = env.key({ key: 'ArrowLeft' })
    windowEvents.dispatch('keydown', backToB)
    await settle()
    assert.equal(backToB.defaultPrevented, true)
    assert.deepEqual(env.controller.getSnapshot().segments, ['A', 'B'])
    assert.equal(highlightedName(env.controller), 'C')

    windowEvents.dispatch('keydown', env.key({ key: 'ArrowLeft' }))
    await settle()
    assert.deepEqual(env.controller.getSnapshot().segments, ['A'])
    assert.equal(highlightedName(env.controller), 'B')

    windowEvents.dispatch('keydown', env.key({ key: 'ArrowLeft' }))
    await settle()
    assert.deepEqual(env.controller.getSnapshot().segments, [])
    assert.equal(highlightedName(env.controller), 'A')

    windowEvents.dispatch('keydown', env.key({ key: 'ArrowLeft' }))
    assert.equal(env.controller.getSnapshot().open, false)
  } finally {
    env.unmount()
  }
})

test('Ctrl+Left jumps straight to workspace root and highlights the first entered directory', async () => {
  const host = createHost()
  const env = createEnvironment(host)
  try {
    await openPicker(env)
    await drillToC(env)

    const modified = env.key({ key: 'ArrowLeft', ctrlKey: true, shiftKey: true })
    windowEvents.dispatch('keydown', modified)
    await settle()
    assert.equal(modified.defaultPrevented, false)
    assert.deepEqual(env.controller.getSnapshot().segments, ['A', 'B', 'C'])

    const jump = env.key({ key: 'ArrowLeft', ctrlKey: true })
    windowEvents.dispatch('keydown', jump)
    await settle()
    assert.equal(jump.defaultPrevented, true)
    assert.deepEqual(env.controller.getSnapshot().segments, [])
    assert.equal(highlightedName(env.controller), 'A')
    const stateAtRoot = env.controller.getSnapshot().highlight

    const repeat = env.key({ key: 'ArrowLeft', ctrlKey: true })
    windowEvents.dispatch('keydown', repeat)
    await settle()
    assert.equal(repeat.defaultPrevented, true)
    assert.equal(env.controller.getSnapshot().open, true)
    assert.deepEqual(env.controller.getSnapshot().segments, [])
    assert.equal(env.controller.getSnapshot().highlight, stateAtRoot)
  } finally {
    env.unmount()
  }
})

test('a vanished target falls back to the first item after the fresh listing arrives', async () => {
  const host = createHost()
  const env = createEnvironment(host)
  try {
    await openPicker(env)
    await drillToC(env)
    host.tree.get('A/B').splice(0, 1)

    windowEvents.dispatch('keydown', env.key({ key: 'ArrowLeft' }))
    assert.equal(highlightedName(env.controller), 'C', 'cached parent still contains the child')
    await settle()
    assert.deepEqual(env.controller.getSnapshot().segments, ['A', 'B'])
    assert.equal(env.controller.getSnapshot().highlight, 0)
    assert.equal(highlightedName(env.controller), 'b-file.txt')
  } finally {
    env.unmount()
  }
})

test('the mode filter can hide the restore target without leaving a stale highlight', async () => {
  const host = createHost()
  const env = createEnvironment(host)
  try {
    await openPicker(env)
    await drillToC(env)
    windowEvents.dispatch('keydown', env.key({ key: 'm', ctrlKey: true }))
    await settle()
    windowEvents.dispatch('keydown', env.key({ key: 'm', ctrlKey: true }))
    await settle()
    assert.equal(env.controller.getSnapshot().mode, 'files')

    windowEvents.dispatch('keydown', env.key({ key: 'ArrowLeft', ctrlKey: true }))
    await settle()
    assert.equal(env.controller.getSnapshot().mode, 'files')
    assert.deepEqual(env.controller.getSnapshot().segments, [])
    assert.equal(env.controller.getSnapshot().highlight, 0)
    assert.equal(visible(env.controller).every(item => item.kind === 'file'), true)
  } finally {
    env.unmount()
  }
})

test('switching back to a cached mode still starts from the first visible item', async () => {
  const host = createHost()
  const env = createEnvironment(host)
  try {
    await openPicker(env)
    windowEvents.dispatch('keydown', env.key({ key: 'm', ctrlKey: true }))
    await settle()
    windowEvents.dispatch('keydown', env.key({ key: 'm', ctrlKey: true }))
    await settle()
    assert.equal(env.controller.getSnapshot().mode, 'files')
    windowEvents.dispatch('keydown', env.key({ key: 'm', ctrlKey: true }))
    await settle()
    assert.equal(env.controller.getSnapshot().mode, 'all')
    assert.equal(env.controller.getSnapshot().highlight, 0)
    assert.equal(highlightedName(env.controller), 'A')
  } finally {
    env.unmount()
  }
})

test('a user move during a pending refresh is not overwritten by the restore target', async () => {
  const host = createHost()
  const env = createEnvironment(host)
  try {
    await openPicker(env)
    await drillToC(env)
    let release
    host.intercept = (request) => {
      if (request.segments.join('/') !== 'A/B') return undefined
      return new Promise(resolve => {
        release = () => resolve({ ok: true, json: async () => host.listing(request) })
      })
    }

    windowEvents.dispatch('keydown', env.key({ key: 'ArrowLeft' }))
    assert.equal(highlightedName(env.controller), 'C')
    windowEvents.dispatch('keydown', env.key({ key: 'ArrowDown' }))
    assert.equal(highlightedName(env.controller), 'b-file.txt')
    release()
    await settle()
    assert.deepEqual(env.controller.getSnapshot().segments, ['A', 'B'])
    assert.equal(highlightedName(env.controller), 'b-file.txt')
  } finally {
    env.unmount()
  }
})

test('pinyin composition keeps the picker open, ignores keys, and filters only after commit', async () => {
  const host = createHost()
  const env = createEnvironment(host)
  try {
    await openPicker(env)
    const initialItems = visible(env.controller).map(item => item.name)
    windowEvents.dispatch('compositionstart', { target: env.target })

    env.facade.setText('nihao', 0)
    await settle()
    assert.equal(env.controller.getSnapshot().open, true)
    assert.equal(env.controller.getSnapshot().query, '')
    assert.deepEqual(visible(env.controller).map(item => item.name), initialItems)

    const enter = env.key({ key: 'Enter' })
    windowEvents.dispatch('keydown', enter)
    assert.equal(enter.defaultPrevented, false)
    assert.equal(env.controller.getSnapshot().open, true)
    assert.equal(highlightedName(env.controller), 'A')

    windowEvents.dispatch('compositionend', { target: env.target, data: '你好' })
    await settle()
    assert.equal(env.controller.getSnapshot().open, true, 'raw pinyin is not mistaken for the committed draft')
    assert.equal(env.controller.getSnapshot().query, '')

    env.facade.setText('&你好', 3)
    await settle()
    assert.equal(env.controller.getSnapshot().open, true)
    assert.equal(env.controller.getSnapshot().query, '你好')
    assert.equal(visible(env.controller)[0].name, '你好.txt')
  } finally {
    env.unmount()
  }
})

test('cancelling composition restores the prior query and keeps normal keys working', async () => {
  const host = createHost()
  const env = createEnvironment(host)
  try {
    await openPicker(env)
    env.controller.drillAt(0)
    await settle()
    assert.deepEqual(env.controller.getSnapshot().segments, ['A'])
    windowEvents.dispatch('compositionstart', { target: env.target })
    env.facade.setText('&nihao', 6)
    await settle()

    const jump = env.key({ key: 'ArrowLeft', ctrlKey: true })
    windowEvents.dispatch('keydown', jump)
    assert.equal(jump.defaultPrevented, false)
    assert.deepEqual(env.controller.getSnapshot().segments, ['A'])
    const escape = env.key({ key: 'Escape' })
    windowEvents.dispatch('keydown', escape)
    assert.equal(escape.defaultPrevented, false)
    assert.equal(env.controller.getSnapshot().open, true)

    windowEvents.dispatch('compositionend', { target: env.target, data: '' })
    await settle()
    assert.equal(env.controller.getSnapshot().open, true)
    env.facade.setText('&', 1)
    await settle()
    assert.equal(env.controller.getSnapshot().open, true)
    assert.equal(env.controller.getSnapshot().query, '')

    await new Promise(resolve => setTimeout(resolve, 20))
    windowEvents.dispatch('keydown', env.key({ key: 'ArrowDown' }))
    assert.equal(env.controller.getSnapshot().highlight, 1)
  } finally {
    env.unmount()
  }
})

test('the picker closes only after composition commits text without an ampersand', async () => {
  const host = createHost()
  const env = createEnvironment(host)
  try {
    await openPicker(env)
    windowEvents.dispatch('compositionstart', { target: env.target })
    env.facade.setText('nihao', 5)
    await settle()
    assert.equal(env.controller.getSnapshot().open, true)

    windowEvents.dispatch('compositionend', { target: env.target, data: '你好' })
    await settle()
    assert.equal(env.controller.getSnapshot().open, true)
    env.facade.setText('你好', 2)
    await settle()
    assert.equal(env.controller.getSnapshot().open, false)
  } finally {
    env.unmount()
  }
})

test('a composed ampersand opens after commit, but a dismissed existing ampersand does not reopen', async () => {
  const host = createHost()
  const env = createEnvironment(host)
  try {
    windowEvents.dispatch('compositionstart', { target: env.target })
    env.facade.setText('n', 1)
    windowEvents.dispatch('compositionend', { target: env.target, data: '&' })
    await settle()
    assert.equal(env.controller.getSnapshot().open, false)
    env.facade.setText('&', 1)
    await settle()
    assert.equal(env.controller.getSnapshot().open, true)
    assert.equal(env.controller.getSnapshot().status, 'ready')

    windowEvents.dispatch('keydown', env.key({ key: 'Escape' }))
    assert.equal(env.controller.getSnapshot().open, false)
    assert.equal(env.facade.projection.detectText, '&')

    windowEvents.dispatch('compositionstart', { target: env.target })
    env.facade.setText('&nihao', 6)
    windowEvents.dispatch('compositionend', { target: env.target, data: '你好' })
    env.facade.setText('&你好', 3)
    await settle()
    assert.equal(env.controller.getSnapshot().open, false)
  } finally {
    env.unmount()
  }
})

test('a composition-closing Enter or ordinary keydown is not handled before reconciliation', async () => {
  const host = createHost()
  const env = createEnvironment(host)
  try {
    await openPicker(env)
    windowEvents.dispatch('compositionstart', { target: env.target })
    env.facade.setText('&nihao', 6)
    windowEvents.dispatch('compositionend', { target: env.target, data: '你好' })

    const closingEnter = env.key({ key: 'Enter' })
    windowEvents.dispatch('keydown', closingEnter)
    assert.equal(closingEnter.defaultPrevented, false)
    assert.equal(env.controller.getSnapshot().open, true)
    assert.equal(env.controller.getSnapshot().query, '')

    env.facade.setText('&你好', 3)
    await settle()
    assert.equal(env.controller.getSnapshot().query, '你好')
    assert.equal(visible(env.controller)[0].name, '你好.txt')
  } finally {
    env.unmount()
  }
})

test('a new ampersand committed through composition is not lost to an immediate keydown', async () => {
  const host = createHost()
  const env = createEnvironment(host)
  try {
    env.facade.setText('& ', 2)
    windowEvents.dispatch('compositionstart', { target: env.target })
    env.facade.setText('& ni', 4)
    windowEvents.dispatch('compositionend', { target: env.target, data: '&' })

    const immediate = env.key({ key: 'a' })
    windowEvents.dispatch('keydown', immediate)
    assert.equal(immediate.defaultPrevented, false)
    assert.equal(env.controller.getSnapshot().open, false)

    env.facade.setText('& &', 3)
    await settle()
    assert.equal(env.controller.getSnapshot().open, true)
    assert.equal(env.controller.getSnapshot().tokenStart, 2)
    assert.equal(env.controller.getSnapshot().status, 'ready')
  } finally {
    env.unmount()
  }
})

test('compact freeze lets & open a detached picker without writing to the draft', async () => {
  const host = createHost()
  const env = createEnvironment(host)
  try {
    env.lockCompact()
    const press = env.key({ key: '&' })
    windowEvents.dispatch('keydown', press)
    await settle()
    assert.equal(press.defaultPrevented, true)
    assert.equal(env.controller.getSnapshot().open, true)
    assert.equal(env.controller.getSnapshot().detached, true)
    assert.equal(env.controller.getSnapshot().status, 'ready')
    assert.equal(env.facade.projection.detectText, '', 'the frozen editor is never touched')
    assert.equal(highlightedName(env.controller), 'A')

    windowEvents.dispatch('keydown', env.key({ key: 'a' }))
    await settle()
    assert.equal(env.controller.getSnapshot().query, 'a')
    assert.equal(highlightedName(env.controller), 'A')
    const ranked = visible(env.controller)
    assert.equal(t.itemView(env.controller.getSnapshot(), ranked[0], true).matched, true)
    assert.deepEqual(new Set(ranked.slice(1).map(item => item.name)), new Set(['loose.txt', '你好.txt']))
    assert.equal(env.facade.projection.detectText, '')

    windowEvents.dispatch('keydown', env.key({ key: 'Backspace' }))
    await settle()
    assert.equal(env.controller.getSnapshot().query, '')
    assert.equal(env.controller.getSnapshot().open, true)

    windowEvents.dispatch('keydown', env.key({ key: 'Tab' }))
    await settle()
    assert.deepEqual(env.controller.getSnapshot().segments, ['A'])
    assert.equal(env.facade.projection.detectText, '')
  } finally {
    env.unmount()
  }
})

test('a detached pick waits for compact to release the editor and then inserts natively', async () => {
  const host = createHost()
  const env = createEnvironment(host)
  try {
    env.lockCompact()
    windowEvents.dispatch('keydown', env.key({ key: '&' }))
    await settle()

    const enter = env.key({ key: 'Enter' })
    windowEvents.dispatch('keydown', enter)
    assert.equal(enter.defaultPrevented, true)
    assert.equal(env.controller.getSnapshot().open, true)
    assert.equal(env.controller.getSnapshot().pendingPick, 'A/')
    assert.equal(env.controller.getSnapshot().detached, true)
    assert.equal(env.facade.references.length, 0, 'selection is staged while the command still owns the draft')
    assert.equal(env.facade.projection.detectText, '')

    env.unlock()
    await settle()
    assert.equal(env.controller.getSnapshot().open, false)
    assert.equal(env.controller.getSnapshot().pendingPick, null)
    assert.equal(env.facade.references.length, 1)
    assert.deepEqual(env.facade.references[0].reference, {
      source: 'reference',
      ref: '@C:\\ws\\A/',
      label: 'A/',
      appearance: 'folder',
      clipboardText: '@C:\\ws\\A/',
    })
    assert.equal(env.facade.references[0].span.start, 0)
    assert.equal(env.facade.references[0].span.end, 0)
    assert.equal(env.facade.projection.detectText, '@C:\\ws\\A/')
  } finally {
    env.unmount()
  }
})

test('Escape cancels a staged compact pick and no reference appears after release', async () => {
  const host = createHost()
  const env = createEnvironment(host)
  try {
    env.lockCompact()
    windowEvents.dispatch('keydown', env.key({ key: '&' }))
    await settle()
    windowEvents.dispatch('keydown', env.key({ key: 'Enter' }))
    assert.equal(env.controller.getSnapshot().pendingPick, 'A/')

    const escape = env.key({ key: 'Escape' })
    windowEvents.dispatch('keydown', escape)
    assert.equal(escape.defaultPrevented, true)
    assert.equal(env.controller.getSnapshot().open, false)
    env.unlock()
    await settle()
    assert.equal(env.facade.references.length, 0)
    assert.equal(env.facade.projection.detectText, '')
  } finally {
    env.unmount()
  }
})

test('a detached query attaches to the editable draft when compact finishes before a pick', async () => {
  const host = createHost()
  const env = createEnvironment(host)
  try {
    env.lockCompact()
    windowEvents.dispatch('keydown', env.key({ key: '&' }))
    await settle()
    windowEvents.dispatch('keydown', env.key({ key: 'a' }))
    await settle()
    assert.equal(env.controller.getSnapshot().query, 'a')

    env.unlock()
    await settle()
    assert.equal(env.controller.getSnapshot().open, true)
    assert.equal(env.controller.getSnapshot().detached, false)
    assert.equal(env.controller.getSnapshot().tokenStart, 0)
    assert.equal(env.controller.getSnapshot().query, 'a')
    assert.equal(env.facade.projection.detectText, '&a')

    windowEvents.dispatch('keydown', env.key({ key: 'Enter' }))
    await settle()
    assert.equal(env.controller.getSnapshot().open, false)
    assert.equal(env.facade.references.length, 1)
    assert.equal(env.facade.references[0].span.start, 0)
    assert.equal(env.facade.references[0].span.end, 2)
    assert.equal(env.facade.projection.detectText, '@C:\\ws\\A/')
  } finally {
    env.unmount()
  }
})

test('other frozen submissions and permanent read-only states do not open the picker', async () => {
  const host = createHost()
  const env = createEnvironment(host)
  try {
    env.setEditable(false)
    env.facade.setPhase('submitting', { name: 'other', token: '/other ' })
    windowEvents.dispatch('keydown', env.key({ key: '&' }))
    await settle()
    assert.equal(env.controller.getSnapshot().open, false)
    assert.equal(env.facade.projection.detectText, '')

    env.facade.setPhase('plain')
    assert.equal(env.controller.getSnapshot().open, false)
  } finally {
    env.unmount()
  }
})

test('a failed staged insert leaves a visible notice and can be retried', async () => {
  const host = createHost()
  const env = createEnvironment(host)
  try {
    env.lockCompact()
    windowEvents.dispatch('keydown', env.key({ key: '&' }))
    await settle()
    windowEvents.dispatch('keydown', env.key({ key: 'Enter' }))
    env.facade.failInsertReferences(true)
    env.unlock()
    await settle()
    assert.equal(env.controller.getSnapshot().open, true)
    assert.equal(env.controller.getSnapshot().pendingPick, null)
    assert.equal(env.controller.getSnapshot().notice, 'notice.insertFailed')
    assert.equal(t.footerNotice(env.controller.getSnapshot()).key, 'notice.insertFailed')
    assert.equal(env.facade.references.length, 0)
    assert.equal(env.facade.projection.detectText, '')

    env.facade.failInsertReferences(false)
    env.controller.pickAt(env.controller.getSnapshot().highlight)
    await settle()
    assert.equal(env.facade.references.length, 1)
    assert.equal(env.controller.getSnapshot().open, false)
    assert.equal(env.facade.projection.detectText, '@C:\\ws\\A/')
  } finally {
    env.unmount()
  }
})

test('unmounting drops a staged compact pick before the editor unlocks', async () => {
  const host = createHost()
  const env = createEnvironment(host)
  env.lockCompact()
  windowEvents.dispatch('keydown', env.key({ key: '&' }))
  await settle()
  windowEvents.dispatch('keydown', env.key({ key: 'Enter' }))
  assert.equal(env.controller.getSnapshot().pendingPick, 'A/')
  env.unmount()
  env.unlock()
  await settle()
  assert.equal(env.facade.references.length, 0)
  assert.equal(env.facade.projection.detectText, '')
})

test('compact freeze still accepts & when read-only moved focus to the document body', async () => {
  const host = createHost()
  const env = createEnvironment(host)
  const body = { nodeType: 1, nodeName: 'BODY' }
  const previousBody = globalThis.document.body
  const previousActive = globalThis.document.activeElement
  try {
    globalThis.document.body = body
    globalThis.document.activeElement = body
    env.lockCompact()
    const press = event('keydown', { key: '&', target: body })
    windowEvents.dispatch('keydown', press)
    await settle()
    assert.equal(press.defaultPrevented, true)
    assert.equal(env.controller.getSnapshot().open, true)
    assert.equal(env.controller.getSnapshot().detached, true)

    windowEvents.dispatch('keydown', event('keydown', { key: 'Escape', target: body }))
    assert.equal(env.controller.getSnapshot().open, false)
  } finally {
    globalThis.document.body = previousBody
    globalThis.document.activeElement = previousActive
    env.unmount()
  }
})

test('Ctrl+Shift+M switches to reply files, shares the keyword, and restores parked workspace state', async () => {
  const host = createHost()
  host.replies = replyPayload([`${ROOT}\\A\\a-file.txt`, 'D:\\outside\\b.txt'])
  const env = createEnvironment(host)
  try {
    await openPicker(env)
    env.controller.cycleMode()
    await settle()
    env.controller.cycleMode()
    await settle()
    assert.equal(env.controller.getSnapshot().mode, 'files')
    windowEvents.dispatch('keydown', env.key({ key: 'ArrowDown' }))
    assert.equal(visible(env.controller)[env.controller.getSnapshot().highlight].name, '你好.txt')
    const listRequests = () => host.requests.filter(request => request.route === 'list').length
    const replyRequests = () => host.requests.filter(request => request.route === 'replies').length
    const listsBefore = listRequests()
    assert.equal(replyRequests(), 1, 'opening the picker prewarms reply files')

    const press = await switchSpace(env)
    assert.equal(press.defaultPrevented, true)
    let raw = env.controller.getSnapshot()
    assert.equal(raw.space, 'reply-files')
    assert.equal(raw.reply.status, 'ready')
    assert.equal(raw.mode, 'files', 'workspace mode stays parked')
    assert.equal(replyRequests(), 1)
    const warmRequest = host.requests.find(request => request.route === 'replies')
    assert.equal(typeof warmRequest.sessionId, 'string')
    assert.notEqual(warmRequest.sessionId, '')
    assert.equal(warmRequest.route, 'replies')
    assert.deepEqual(warmRequest.segments, undefined)
    let active = t.activeView(raw)
    assert.deepEqual(t.visibleFor(active).map(item => item.displayPath), ['A\\a-file.txt', 'D:\\outside\\b.txt'])
    assert.equal(raw.reply.highlight, 0)

    await typeQuery(env, 'lo')
    raw = env.controller.getSnapshot()
    assert.equal(raw.query, 'lo')
    assert.equal(raw.reply.highlight, 0)

    await switchSpace(env)
    raw = env.controller.getSnapshot()
    assert.equal(raw.space, 'workspace')
    assert.equal(raw.mode, 'files')
    assert.equal(raw.query, 'lo')
    assert.equal(raw.status, 'ready')
    assert.equal(listRequests(), listsBefore, 'returning uses the parked workspace snapshot')
    assert.equal(visible(env.controller)[raw.highlight].name, '你好.txt', 'highlight follows the old file under the shared query')
    assert.equal(raw.segments.length, 0)

    const repliesBefore = replyRequests()
    await switchSpace(env)
    raw = env.controller.getSnapshot()
    assert.equal(raw.space, 'reply-files')
    assert.equal(raw.query, 'lo')
    assert.equal(raw.reply.highlight, 0)
    assert.equal(replyRequests(), repliesBefore + 1, 'entering reply files revalidates every time')

    raw = env.controller.getSnapshot()
    env.controller.cycleMode()
    assert.equal(env.controller.getSnapshot().mode, raw.mode)
  } finally {
    env.unmount()
  }
})

test('reply files search display paths with separator equivalence and recency within matches', async () => {
  const host = createHost()
  host.replies = replyPayload([
    `${ROOT}\\src\\unpicker.ts`,
    'D:\\outside\\Docs\\Picker.md',
    `${ROOT}\\notes.txt`,
    `${ROOT}\\src\\picker.ts`,
  ])
  const env = createEnvironment(host)
  try {
    await openPicker(env)
    await switchSpace(env)
    const names = () => visible(env.controller).map(item => item.name)
    assert.deepEqual(names(), ['unpicker.ts', 'Picker.md', 'notes.txt', 'picker.ts'])

    await typeQuery(env, 'pick')
    assert.deepEqual(names(), ['unpicker.ts', 'Picker.md', 'picker.ts', 'notes.txt'])
    let active = t.activeView(env.controller.getSnapshot())
    assert.equal(t.listingStats(active).matchTotal, 3)

    await typeQuery(env, 'docs/')
    assert.equal(names()[0], 'Picker.md')
    assert.equal(t.listingStats(t.activeView(env.controller.getSnapshot())).matchTotal, 1)

    await typeQuery(env, 'src/')
    active = t.activeView(env.controller.getSnapshot())
    assert.equal(t.listingStats(active).matchTotal, 2)
    const rendered = t.itemView(active, active.reply.items[0], false)
    assert.equal(rendered.matched, true)
    assert.ok(rendered.parts.some(part => part.matched && part.text.toLowerCase() === 'src\\'))
    assert.equal(rendered.ranges[0].start, 0)

    await typeQuery(env, 'C:/ws')
    active = t.activeView(env.controller.getSnapshot())
    assert.equal(t.listingStats(active).matchTotal, 0, 'the hidden absolute workspace prefix does not match')
    assert.deepEqual(names(), ['unpicker.ts', 'Picker.md', 'notes.txt', 'picker.ts'])

    await typeQuery(env, 'zzz')
    assert.deepEqual(names(), ['unpicker.ts', 'Picker.md', 'notes.txt', 'picker.ts'])
    assert.equal(t.listingStats(t.activeView(env.controller.getSnapshot())).matchTotal, 0)
  } finally {
    env.unmount()
  }
})

test('reply files retain all candidates but show 500 and search the complete set locally', async () => {
  const host = createHost()
  const absolutes = Array.from({ length: 600 }, (_, index) => `${ROOT}\\f-${String(index).padStart(3, '0')}.txt`)
  absolutes[550] = `${ROOT}\\needle.txt`
  host.replies = replyPayload(absolutes)
  const env = createEnvironment(host)
  try {
    await openPicker(env)
    await switchSpace(env)
    let active = t.activeView(env.controller.getSnapshot())
    assert.equal(active.reply.items.length, 600)
    assert.equal(t.visibleFor(active).length, 500)
    assert.equal(t.visibleFor(active)[0].name, 'f-000.txt')
    assert.equal(t.footerNotice(active).key, 'footer.reply.total')
    assert.equal(t.footerNotice(active).params.total, '600')

    await typeQuery(env, 'needle')
    active = t.activeView(env.controller.getSnapshot())
    assert.equal(t.listingStats(active).matchTotal, 1)
    assert.equal(t.listingStats(active).total, 600)
    assert.equal(t.visibleFor(active)[0].name, 'needle.txt')
    assert.equal(t.footerNotice(active).key, 'footer.reply.matchCapped')
    assert.equal(t.footerNotice(active).params.match, '1')

    await typeQuery(env, 'zzz')
    active = t.activeView(env.controller.getSnapshot())
    assert.equal(t.listingStats(active).matchTotal, 0)
    assert.equal(t.listingStats(active).total, 600)
    assert.equal(t.visibleFor(active).length, 500)
    assert.equal(t.footerNotice(active).key, 'footer.reply.noMatchCapped')
    assert.equal(host.requests.filter(request => request.route === 'replies').length, 1, 'query edits never re-read the Host')
  } finally {
    env.unmount()
  }
})

test('a failed background validation keeps rows blocked and a later refresh recovers', async () => {
  const host = createHost()
  host.replies = replyPayload([`${ROOT}\\a.txt`])
  const env = createEnvironment(host)
  try {
    await openPicker(env)
    await switchSpace(env)
    assert.equal(env.controller.getSnapshot().reply.status, 'ready')
    assert.equal(visible(env.controller).length, 1)

    host.replyIntercept = () => ({
      ok: false,
      status: 500,
      json: async () => ({ ok: false, error: { code: 'READ_FAILED', message: 'boom' } }),
    })
    env.emitWindow({
      kind: 'append',
      entries: [{ type: 'event', event: { type: 'turn/end', data: { turn: 9, reason: { kind: 'completed' } } } }],
    })
    await settle()
    let raw = env.controller.getSnapshot()
    assert.equal(raw.reply.status, 'ready')
    assert.equal(raw.reply.error, 'READ_FAILED')
    assert.equal(raw.reply.selectable, false)
    assert.equal(raw.reply.items.length, 1)
    assert.deepEqual(visible(env.controller).map(item => item.name), ['a.txt'])
    let active = t.activeView(raw)
    assert.equal(active.selectable, false)

    host.replyIntercept = null
    host.replies = replyPayload([`${ROOT}\\b.txt`])
    env.emitWindow({
      kind: 'append',
      entries: [{ type: 'event', event: { type: 'turn/end', data: { turn: 10, reason: { kind: 'completed' } } } }],
    })
    await settle()
    raw = env.controller.getSnapshot()
    assert.equal(raw.reply.status, 'ready')
    assert.equal(raw.reply.selectable, true)
    assert.equal(raw.reply.error, null)
    assert.deepEqual(visible(env.controller).map(item => item.name), ['b.txt'])

    await switchSpace(env)
    assert.equal(env.controller.getSnapshot().space, 'workspace')
    host.replyIntercept = () => ({ ok: false, status: 500, json: async () => ({ ok: false }) })
    await switchSpace(env)
    assert.equal(env.controller.getSnapshot().reply.status, 'ready')
    assert.equal(env.controller.getSnapshot().reply.selectable, false)
    assert.deepEqual(visible(env.controller).map(item => item.name), ['b.txt'])
    host.replyIntercept = null
    host.replies = replyPayload([`${ROOT}\\c.txt`])
    await switchSpace(env)
    await switchSpace(env)
    assert.equal(env.controller.getSnapshot().reply.status, 'ready')
    assert.equal(env.controller.getSnapshot().reply.selectable, true)
    assert.deepEqual(visible(env.controller).map(item => item.name), ['c.txt'])
  } finally {
    env.unmount()
  }
})

test('a completed Turn refreshes reply files and keeps the highlighted file by identity', async () => {
  const host = createHost()
  host.replies = replyPayload([`${ROOT}\\A.txt`, `${ROOT}\\B.txt`])
  const env = createEnvironment(host)
  try {
    await openPicker(env)
    await switchSpace(env)
    windowEvents.dispatch('keydown', env.key({ key: 'ArrowDown' }))
    assert.equal(visible(env.controller)[env.controller.getSnapshot().reply.highlight].name, 'B.txt')
    const requests = () => host.requests.filter(request => request.route === 'replies').length
    assert.equal(requests(), 1)

    host.replies = replyPayload([`${ROOT}\\New.txt`, `${ROOT}\\A.txt`, `${ROOT}\\B.txt`])
    env.emitWindow({
      kind: 'append',
      entries: [{ type: 'event', event: { type: 'turn/end', data: { turn: 4, reason: { kind: 'completed' } } } }],
    })
    await settle()
    let raw = env.controller.getSnapshot()
    assert.equal(requests(), 2)
    assert.deepEqual(visible(env.controller).map(item => item.name), ['New.txt', 'A.txt', 'B.txt'])
    assert.equal(raw.reply.highlight, 2)
    assert.equal(visible(env.controller)[raw.reply.highlight].name, 'B.txt')
    assert.equal(raw.query, '')

    host.replies = replyPayload([`${ROOT}\\New.txt`, `${ROOT}\\A.txt`])
    env.emitWindow({
      kind: 'append',
      entries: [{ type: 'event', event: { type: 'turn/end', data: { turn: 5, reason: { kind: 'max-tokens' } } } }],
    })
    await settle()
    raw = env.controller.getSnapshot()
    assert.equal(requests(), 3)
    assert.equal(raw.reply.highlight, 0, 'a vanished highlighted file falls back to the first visible row')

    for (const change of [
      { kind: 'append', entries: [{ type: 'event', event: { type: 'turn/end', data: { turn: 6, reason: { kind: 'aborted' } } } }] },
      { kind: 'append', entries: [{ type: 'transient', event: { type: 'assistant/live-chunk', data: { chunk: 'text' } } }] },
      { kind: 'append', entries: [{ type: 'event', event: { type: 'assistant/message', data: { turn: 7, step: 1 } } }] },
      { kind: 'prepend', entries: [{ type: 'event', event: { type: 'turn/end', data: { turn: 8, reason: { kind: 'completed' } } } }] },
    ]) {
      env.emitWindow(change)
      await settle()
    }
    assert.equal(requests(), 3, 'streaming, failures, replacements, and history prepends do not trigger reads')
  } finally {
    env.unmount()
  }
})

test('opening prewarms reply files and a completed warm serves the first switch without a new request', async () => {
  const host = createHost()
  host.replies = replyPayload([`${ROOT}\\a.txt`])
  const env = createEnvironment(host)
  try {
    await openPicker(env)
    const replyRequests = () => host.requests.filter(request => request.route === 'replies').length
    assert.equal(replyRequests(), 1)
    windowEvents.dispatch('keydown', env.key({ key: 'M', ctrlKey: true, shiftKey: true }))
    const raw = env.controller.getSnapshot()
    assert.equal(raw.space, 'reply-files')
    assert.equal(raw.reply.status, 'ready')
    assert.equal(raw.reply.selectable, true)
    assert.deepEqual(visible(env.controller).map(item => item.name), ['a.txt'])
    assert.equal(replyRequests(), 1, 'the first entry consumes the completed warm')
    await settle()
    assert.equal(replyRequests(), 1)
  } finally {
    env.unmount()
  }
})

test('a pending warm shows loading, while a reopened picker paints cached rows during a failed-to-arrive refresh', async () => {
  const host = createHost()
  const first = deferredReply()
  host.replyIntercept = () => first.promise
  const env = createEnvironment(host)
  try {
    await openPicker(env)
    windowEvents.dispatch('keydown', env.key({ key: 'M', ctrlKey: true, shiftKey: true }))
    await settle()
    let raw = env.controller.getSnapshot()
    assert.equal(raw.space, 'reply-files')
    assert.equal(raw.reply.status, 'loading')
    assert.equal(visible(env.controller).length, 0)
    first.resolve(replyPayload([`${ROOT}\\a.txt`]))
    await settle()
    raw = env.controller.getSnapshot()
    assert.equal(raw.reply.status, 'ready')
    assert.deepEqual(visible(env.controller).map(item => item.name), ['a.txt'])

    windowEvents.dispatch('keydown', env.key({ key: 'M', ctrlKey: true, shiftKey: true }))
    await settle()
    windowEvents.dispatch('keydown', env.key({ key: 'Escape' }))
    assert.equal(env.controller.getSnapshot().open, false)

    const second = deferredReply()
    host.replyIntercept = () => second.promise
    host.replies = replyPayload([`${ROOT}\\new.txt`, `${ROOT}\\a.txt`])
    await reopenPicker(env)
    windowEvents.dispatch('keydown', env.key({ key: 'M', ctrlKey: true, shiftKey: true }))
    raw = env.controller.getSnapshot()
    assert.equal(raw.reply.status, 'ready')
    assert.equal(raw.reply.refreshing, true)
    assert.equal(raw.reply.selectable, true)
    assert.deepEqual(visible(env.controller).map(item => item.name), ['a.txt'], 'cached rows paint before the refresh settles')
    second.resolve(host.replies)
    await settle()
    raw = env.controller.getSnapshot()
    assert.equal(raw.reply.refreshing, false)
    assert.deepEqual(visible(env.controller).map(item => item.name), ['new.txt', 'a.txt'])
  } finally {
    env.unmount()
  }
})

test('a failed validation blocks selection and Enter retries instead of inserting', async () => {
  const host = createHost()
  host.replies = replyPayload([`${ROOT}\\a.txt`])
  const env = createEnvironment(host)
  try {
    await openPicker(env)
    await switchSpace(env)
    assert.equal(env.controller.getSnapshot().reply.selectable, true)

    host.replyIntercept = () => ({
      ok: false,
      status: 500,
      json: async () => ({ ok: false, error: { code: 'READ_FAILED' } }),
    })
    env.emitWindow({
      kind: 'append',
      entries: [{ type: 'event', event: { type: 'turn/end', data: { turn: 12, reason: { kind: 'completed' } } } }],
    })
    await settle()
    let raw = env.controller.getSnapshot()
    assert.equal(raw.reply.status, 'ready')
    assert.equal(raw.reply.selectable, false)
    assert.equal(raw.reply.error, 'READ_FAILED')
    assert.deepEqual(visible(env.controller).map(item => item.name), ['a.txt'])
    env.controller.pickAt(0)
    assert.equal(env.facade.references.length, 0, 'mouse picking is blocked while stale')
    assert.equal(env.controller.getSnapshot().open, true)

    const gate = deferredReply()
    host.replyIntercept = () => gate.promise
    const retrying = env.key({ key: 'Enter' })
    windowEvents.dispatch('keydown', retrying)
    assert.equal(retrying.defaultPrevented, true)
    await settle()
    raw = env.controller.getSnapshot()
    assert.equal(raw.reply.refreshing, true)
    assert.equal(raw.reply.selectable, false)
    assert.equal(env.facade.references.length, 0)
    gate.resolve(replyPayload([`${ROOT}\\a.txt`, `${ROOT}\\b.txt`]))
    await settle()
    raw = env.controller.getSnapshot()
    assert.equal(raw.reply.refreshing, false)
    assert.equal(raw.reply.selectable, true)
    assert.equal(raw.reply.error, null)
    assert.deepEqual(visible(env.controller).map(item => item.name), ['a.txt', 'b.txt'])

    const picking = env.key({ key: 'Enter' })
    windowEvents.dispatch('keydown', picking)
    await settle()
    assert.equal(env.facade.references.length, 1)
    assert.equal(env.controller.getSnapshot().open, false)
  } finally {
    env.unmount()
  }
})

test('a failed warm without cache shows a retryable error on entry', async () => {
  const host = createHost()
  host.replyIntercept = () => ({
    ok: false,
    status: 500,
    json: async () => ({ ok: false, error: { code: 'READ_FAILED' } }),
  })
  const env = createEnvironment(host)
  try {
    await openPicker(env)
    await switchSpace(env)
    let raw = env.controller.getSnapshot()
    assert.equal(raw.reply.status, 'error')
    assert.equal(raw.reply.selectable, false)
    assert.deepEqual(visible(env.controller), [])
    assert.equal(host.requests.filter(request => request.route === 'replies').length, 2,
      'the entry retries after a failed warm')

    const gate = deferredReply()
    host.replyIntercept = () => gate.promise
    windowEvents.dispatch('keydown', env.key({ key: 'Enter' }))
    await settle()
    raw = env.controller.getSnapshot()
    assert.equal(raw.reply.status, 'loading')
    assert.equal(raw.reply.selectable, false)
    assert.equal(host.requests.filter(request => request.route === 'replies').length, 3)
    gate.resolve(replyPayload([`${ROOT}\\a.txt`]))
    await settle()
    raw = env.controller.getSnapshot()
    assert.equal(raw.reply.status, 'ready')
    assert.equal(raw.reply.selectable, true)
    assert.deepEqual(visible(env.controller).map(item => item.name), ['a.txt'])
  } finally {
    env.unmount()
  }
})

test('a refresh keeps the highlighted file even when the query changed and rows were inserted', async () => {
  const host = createHost()
  host.replies = replyPayload([`${ROOT}\\a.txt`, `${ROOT}\\b.txt`, `${ROOT}\\c.txt`])
  const env = createEnvironment(host)
  try {
    await openPicker(env)
    await switchSpace(env)
    windowEvents.dispatch('keydown', env.key({ key: 'ArrowDown' }))
    assert.equal(visible(env.controller)[env.controller.getSnapshot().reply.highlight].name, 'b.txt')
    await typeQuery(env, 'b')
    assert.equal(visible(env.controller)[env.controller.getSnapshot().reply.highlight].name, 'b.txt')

    host.replies = replyPayload([`${ROOT}\\B-new.txt`, `${ROOT}\\b.txt`])
    env.emitWindow({
      kind: 'append',
      entries: [{ type: 'event', event: { type: 'turn/end', data: { turn: 13, reason: { kind: 'completed' } } } }],
    })
    await settle()
    let raw = env.controller.getSnapshot()
    assert.equal(raw.query, 'b')
    assert.equal(visible(env.controller)[raw.reply.highlight].name, 'b.txt')
    assert.equal(raw.reply.highlight, 1)

    host.replies = replyPayload([`${ROOT}\\B-new.txt`])
    env.emitWindow({
      kind: 'append',
      entries: [{ type: 'event', event: { type: 'turn/end', data: { turn: 14, reason: { kind: 'completed' } } } }],
    })
    await settle()
    raw = env.controller.getSnapshot()
    assert.equal(raw.reply.highlight, 0, 'a vanished file falls back to the first visible row')
  } finally {
    env.unmount()
  }
})

test('switching back to workspace lets an in-flight reply validation finish into the page cache', async () => {
  const host = createHost()
  host.replies = replyPayload([`${ROOT}\\a.txt`])
  const env = createEnvironment(host)
  try {
    await openPicker(env)
    await switchSpace(env)
    windowEvents.dispatch('keydown', env.key({ key: 'M', ctrlKey: true, shiftKey: true }))
    await settle()
    assert.equal(env.controller.getSnapshot().space, 'workspace')

    const gate = deferredReply()
    host.replyIntercept = () => gate.promise
    windowEvents.dispatch('keydown', env.key({ key: 'M', ctrlKey: true, shiftKey: true }))
    const secondRequest = host.requests.filter(request => request.route === 'replies').at(-1)
    windowEvents.dispatch('keydown', env.key({ key: 'M', ctrlKey: true, shiftKey: true }))
    await settle()
    assert.equal(secondRequest.signal.aborted, false, 'leaving reply files does not cancel its validation')
    gate.resolve(replyPayload([`${ROOT}\\new.txt`, `${ROOT}\\a.txt`]))
    await settle()

    const third = deferredReply()
    host.replyIntercept = () => third.promise
    host.replies = replyPayload([`${ROOT}\\new.txt`, `${ROOT}\\a.txt`])
    windowEvents.dispatch('keydown', env.key({ key: 'M', ctrlKey: true, shiftKey: true }))
    const raw = env.controller.getSnapshot()
    assert.equal(raw.reply.refreshing, true)
    assert.deepEqual(visible(env.controller).map(item => item.name), ['new.txt', 'a.txt'])
    third.resolve(host.replies)
    await settle()
  } finally {
    env.unmount()
  }
})

test('a new reply while parked invalidates the warm so the next entry validates again', async () => {
  const host = createHost()
  host.replies = replyPayload([`${ROOT}\\a.txt`])
  const env = createEnvironment(host)
  try {
    await openPicker(env)
    host.replies = replyPayload([`${ROOT}\\new.txt`, `${ROOT}\\a.txt`])
    env.emitWindow({
      kind: 'append',
      entries: [{ type: 'event', event: { type: 'turn/end', data: { turn: 15, reason: { kind: 'completed' } } } }],
    })
    await settle()
    const before = host.requests.filter(request => request.route === 'replies').length
    await switchSpace(env)
    assert.equal(host.requests.filter(request => request.route === 'replies').length, before + 1)
    assert.deepEqual(visible(env.controller).map(item => item.name), ['new.txt', 'a.txt'])
  } finally {
    env.unmount()
  }
})

test('a workspace change clears the reply cache and aborts a pending validation', async () => {
  const host = createHost()
  host.replies = replyPayload([`${ROOT}\\a.txt`])
  const env = createEnvironment(host)
  try {
    await openPicker(env)
    await switchSpace(env)
    windowEvents.dispatch('keydown', env.key({ key: 'M', ctrlKey: true, shiftKey: true }))
    await settle()
    const gate = deferredReply()
    host.replyIntercept = () => gate.promise
    windowEvents.dispatch('keydown', env.key({ key: 'M', ctrlKey: true, shiftKey: true }))
    const pending = host.requests.filter(request => request.route === 'replies').at(-1)

    host.root = 'D:\\next'
    host.replies = replyPayload(['D:\\next\\fresh.txt'], 'D:\\next')
    host.replyIntercept = null
    env.setRoot('D:\\next')
    await settle()
    assert.equal(pending.signal.aborted, true)
    assert.equal(env.controller.getSnapshot().open, false)
    await reopenPicker(env)
    await switchSpace(env)
    assert.deepEqual(visible(env.controller).map(item => item.name), ['fresh.txt'])
  } finally {
    env.unmount()
  }
})

test('reply-space navigation keys are inert except for close and in-place selection', async () => {
  const host = createHost()
  host.replies = replyPayload([`${ROOT}\\one.txt`, `${ROOT}\\two.txt`])
  const env = createEnvironment(host)
  try {
    await openPicker(env)
    await switchSpace(env)
    const raw = env.controller.getSnapshot()
    assert.equal(raw.mode, 'all')

    const modeKey = env.key({ key: 'm', ctrlKey: true })
    windowEvents.dispatch('keydown', modeKey)
    assert.equal(modeKey.defaultPrevented, true)
    assert.equal(env.controller.getSnapshot().mode, 'all')

    const tab = env.key({ key: 'Tab' })
    windowEvents.dispatch('keydown', tab)
    assert.equal(tab.defaultPrevented, true)
    assert.equal(env.controller.getSnapshot().open, true)

    const rootJump = env.key({ key: 'ArrowLeft', ctrlKey: true })
    windowEvents.dispatch('keydown', rootJump)
    assert.equal(rootJump.defaultPrevented, true)
    assert.equal(env.controller.getSnapshot().space, 'reply-files')
    assert.equal(env.controller.getSnapshot().open, true)

    const left = env.key({ key: 'ArrowLeft' })
    windowEvents.dispatch('keydown', left)
    assert.equal(left.defaultPrevented, true)
    assert.equal(env.controller.getSnapshot().open, false)
    assert.equal(env.facade.projection.detectText, '&', 'closing keeps the draft text')
  } finally {
    env.unmount()
  }
})

test('reply files work while compact is frozen and stage an outside-workspace native reference', async () => {
  const host = createHost()
  host.replies = replyPayload(['D:\\outside\\final.txt'])
  const env = createEnvironment(host)
  try {
    env.lockCompact()
    windowEvents.dispatch('keydown', env.key({ key: '&' }))
    await settle()
    assert.equal(env.controller.getSnapshot().detached, true)
    await switchSpace(env)
    let raw = env.controller.getSnapshot()
    assert.equal(raw.space, 'reply-files')
    assert.equal(raw.detached, true)
    assert.equal(raw.reply.status, 'ready')
    assert.equal(env.facade.projection.detectText, '', 'switching spaces writes nothing to the frozen draft')
    assert.equal(env.facade.references.length, 0)

    windowEvents.dispatch('keydown', env.key({ key: 'Enter' }))
    raw = env.controller.getSnapshot()
    assert.equal(raw.pendingPick, 'final.txt')
    assert.equal(env.facade.references.length, 0)
    const lockedSwitch = env.key({ key: 'M', ctrlKey: true, shiftKey: true })
    windowEvents.dispatch('keydown', lockedSwitch)
    assert.equal(lockedSwitch.defaultPrevented, true)
    assert.equal(env.controller.getSnapshot().space, 'reply-files')

    env.unlock()
    await settle()
    assert.equal(env.controller.getSnapshot().open, false)
    assert.equal(env.facade.references.length, 1)
    assert.deepEqual(env.facade.references[0].reference, {
      source: 'reference',
      ref: '@D:\\outside\\final.txt',
      label: 'final.txt',
      appearance: 'file',
      clipboardText: '@D:\\outside\\final.txt',
    })
    assert.equal(env.facade.projection.detectText, '@D:\\outside\\final.txt')
  } finally {
    env.unmount()
  }
})

test('Enter in reply files replaces the amp token with the highlighted native reference', async () => {
  const host = createHost()
  host.replies = replyPayload(['D:\\outside\\first file.txt', `${ROOT}\\second.txt`])
  const env = createEnvironment(host)
  try {
    await openPicker(env)
    await switchSpace(env)
    windowEvents.dispatch('keydown', env.key({ key: 'ArrowDown' }))
    assert.equal(env.controller.getSnapshot().reply.highlight, 1)
    const enter = env.key({ key: 'Enter' })
    windowEvents.dispatch('keydown', enter)
    await settle()
    assert.equal(enter.defaultPrevented, true)
    assert.equal(env.controller.getSnapshot().open, false)
    assert.equal(env.controller.getSnapshot().space, 'workspace')
    assert.equal(env.facade.references.length, 1)
    assert.deepEqual(env.facade.references[0].reference, {
      source: 'reference',
      ref: `@${ROOT}\\second.txt`,
      label: 'second.txt',
      appearance: 'file',
      clipboardText: `@${ROOT}\\second.txt`,
    })
    assert.equal(env.facade.projection.detectText, `@${ROOT}\\second.txt`)

    // Reopening resets to the workspace root/all-items space and mode.
    await openPicker(env)
    let raw = env.controller.getSnapshot()
    assert.equal(raw.space, 'workspace')
    assert.equal(raw.mode, 'all')
    assert.deepEqual(raw.segments, [])
    assert.equal(raw.query, '')

    env.controller.cycleMode()
    env.controller.cycleMode()
    await settle()
    assert.equal(env.controller.getSnapshot().mode, 'files')
    await switchSpace(env)
    const first = env.controller.getSnapshot().reply.items[0]
    assert.equal(first.name, 'first file.txt')
    windowEvents.dispatch('keydown', env.key({ key: 'Enter' }))
    await settle()
    assert.equal(env.facade.references.at(-1).reference.ref, '@"D:\\outside\\first file.txt"')
  } finally {
    env.unmount()
  }
})

test('reply files can be selected while the parked workspace listing is still loading', async () => {
  const host = createHost()
  host.replies = replyPayload([`${ROOT}\\ready.txt`])
  let releaseList
  host.intercept = request => new Promise(resolve => {
    releaseList = () => resolve({ ok: true, json: async () => host.listing(request) })
  })
  const env = createEnvironment(host)
  try {
    await openPicker(env)
    assert.equal(env.controller.getSnapshot().status, 'loading')
    await switchSpace(env)
    let raw = env.controller.getSnapshot()
    assert.equal(raw.space, 'reply-files')
    assert.equal(raw.status, 'loading', 'the parked workspace request is still unresolved')
    assert.equal(raw.reply.status, 'ready')
    windowEvents.dispatch('keydown', env.key({ key: 'Enter' }))
    await settle()
    raw = env.controller.getSnapshot()
    assert.equal(raw.open, false)
    assert.equal(env.facade.references.length, 1)
    assert.equal(env.facade.references[0].reference.ref, `@${ROOT}\\ready.txt`)
  } finally {
    releaseList?.()
    await settle()
    env.unmount()
  }
})

const MEMORY_PREFIX = 'dsh.amp-picker.last-directory.v1:'
const storedMemory = env => {
  const raw = memoryStorage.getItem(`${MEMORY_PREFIX}${env.sessionId}`)
  return raw === null ? null : JSON.parse(raw)
}

async function reopenPicker(env) {
  env.facade.setText('&', 1)
  await openPicker(env)
}

test('a successful workspace selection reopens its parent with fresh defaults for files and folders', async () => {
  const host = createHost()
  const env = createEnvironment(host)
  try {
    await openPicker(env)
    env.controller.drillAt(0)
    await settle()
    env.controller.drillAt(0)
    await settle()
    assert.deepEqual(env.controller.getSnapshot().segments, ['A', 'B'])
    env.controller.cycleMode()
    await settle()
    env.controller.cycleMode()
    await settle()
    assert.equal(env.controller.getSnapshot().mode, 'files')
    env.controller.pickAt(0)
    await settle()
    assert.equal(env.controller.getSnapshot().open, false)
    assert.equal(env.facade.references[0].reference.ref, `@${ROOT}\\A\\B\\b-file.txt`)
    let memory = storedMemory(env)
    assert.deepEqual(memory.segments, ['A', 'B'])
    assert.equal(memory.directoryAbs, `${ROOT}\\A\\B`)

    await reopenPicker(env)
    let raw = env.controller.getSnapshot()
    assert.deepEqual(raw.segments, ['A', 'B'])
    assert.equal(raw.mode, 'all')
    assert.equal(raw.query, '')
    assert.equal(raw.highlight, 0)
    assert.deepEqual(visible(env.controller).map(item => item.name), ['C', 'b-file.txt'])

    env.controller.pickAt(0)
    await settle()
    assert.equal(env.facade.references.at(-1).reference.appearance, 'folder')
    assert.equal(env.facade.references.at(-1).reference.ref, '@C:\\ws\\A\\B\\C/')
    memory = storedMemory(env)
    assert.deepEqual(memory.segments, ['A', 'B'], 'selecting a folder remembers where it lives, not its contents')
    assert.equal(memory.directoryAbs, `${ROOT}\\A\\B`)

    await reopenPicker(env)
    raw = env.controller.getSnapshot()
    assert.deepEqual(raw.segments, ['A', 'B'])
    assert.equal(raw.mode, 'all')
    assert.equal(raw.highlight, 0)
  } finally {
    env.unmount()
  }
})

test('navigation, dismissal, failed insertion, and later draft removal never invent a location', async () => {
  const host = createHost()
  const env = createEnvironment(host)
  try {
    await openPicker(env)
    env.controller.drillAt(0)
    await settle()
    env.controller.hoverAt(1)
    windowEvents.dispatch('keydown', env.key({ key: 'Escape' }))
    await settle()
    assert.equal(env.controller.getSnapshot().open, false)
    assert.equal(storedMemory(env), null)

    await reopenPicker(env)
    assert.deepEqual(env.controller.getSnapshot().segments, [])
    env.controller.drillAt(0)
    await settle()
    env.facade.failInsertReferences(true)
    env.controller.pickAt(1)
    await settle()
    assert.equal(env.facade.references.length, 0)
    assert.equal(storedMemory(env), null)
    env.facade.failInsertReferences(false)
    env.controller.pickAt(1)
    await settle()
    assert.equal(env.facade.references.length, 1)
    assert.deepEqual(storedMemory(env).segments, ['A'])

    env.facade.setText('')
    env.facade.setPhase('sending')
    env.facade.setPhase('plain')
    assert.deepEqual(storedMemory(env).segments, ['A'])
    await reopenPicker(env)
    assert.deepEqual(env.controller.getSnapshot().segments, ['A'])
  } finally {
    env.unmount()
  }
})

test('a reply file inside the workspace updates the parent, while an outside file leaves it alone', async () => {
  const host = createHost()
  host.replies = replyPayload([`${ROOT}\\A\\a-file.txt`, 'D:\\outside\\b.txt'])
  const env = createEnvironment(host)
  try {
    await openPicker(env)
    env.controller.pickAt(1)
    await settle()
    assert.equal(env.facade.references[0].reference.ref, `@${ROOT}\\loose.txt`)
    assert.deepEqual(storedMemory(env).segments, [])
    assert.equal(storedMemory(env).directoryAbs, ROOT)

    await reopenPicker(env)
    await switchSpace(env)
    let index = visible(env.controller).findIndex(item => item.absolute === 'D:\\outside\\b.txt')
    env.controller.pickAt(index)
    await settle()
    assert.equal(env.facade.references.at(-1).reference.ref, '@D:\\outside\\b.txt')
    assert.deepEqual(storedMemory(env).segments, [], 'an outside selection must not overwrite the workspace location')
    assert.equal(storedMemory(env).directoryAbs, ROOT)

    await reopenPicker(env)
    await switchSpace(env)
    index = visible(env.controller).findIndex(item => item.absolute === `${ROOT}\\A\\a-file.txt`)
    env.controller.pickAt(index)
    await settle()
    let memory = storedMemory(env)
    assert.deepEqual(memory.segments, ['A'])
    assert.equal(memory.directoryAbs, `${ROOT}\\A`)

    await reopenPicker(env)
    assert.deepEqual(env.controller.getSnapshot().segments, ['A'])
  } finally {
    env.unmount()
  }
})

test('compact freeze restores the remembered directory and commits its new location only after insertion', async () => {
  const host = createHost()
  const env = createEnvironment(host)
  try {
    await openPicker(env)
    env.controller.drillAt(0)
    await settle()
    env.controller.pickAt(1)
    await settle()
    assert.equal(env.facade.references[0].reference.ref, `@${ROOT}\\A\\a-file.txt`)
    assert.deepEqual(storedMemory(env).segments, ['A'])

    env.lockCompact()
    windowEvents.dispatch('keydown', env.key({ key: '&' }))
    await settle()
    let raw = env.controller.getSnapshot()
    assert.equal(raw.open, true)
    assert.equal(raw.detached, true)
    assert.deepEqual(raw.segments, ['A'], 'a frozen open also starts at the remembered directory')
    env.controller.drillAt(0)
    await settle()
    let target = visible(env.controller).findIndex(item => item.name === 'b-file.txt')
    env.controller.pickAt(target)
    assert.equal(env.controller.getSnapshot().pendingPick, 'b-file.txt')
    assert.deepEqual(storedMemory(env).segments, ['A'], 'staging is not a completed selection')
    windowEvents.dispatch('keydown', env.key({ key: 'Escape' }))
    assert.equal(env.controller.getSnapshot().open, false)
    env.unlock()
    await settle()
    assert.equal(env.facade.references.length, 1)
    assert.deepEqual(storedMemory(env).segments, ['A'], 'cancelling a staged pick leaves the old location')

    env.facade.setText('&', 1)
    env.lockCompact()
    windowEvents.dispatch('keydown', env.key({ key: '&' }))
    await settle()
    env.controller.drillAt(0)
    await settle()
    target = visible(env.controller).findIndex(item => item.name === 'b-file.txt')
    env.controller.pickAt(target)
    assert.equal(env.controller.getSnapshot().pendingPick, 'b-file.txt')
    env.facade.failInsertReferences(true)
    env.unlock()
    await settle()
    assert.equal(env.facade.references.length, 1)
    assert.equal(env.controller.getSnapshot().open, true)
    assert.deepEqual(storedMemory(env).segments, ['A'], 'a failed deferred insertion is not a selection')

    env.facade.failInsertReferences(false)
    target = visible(env.controller).findIndex(item => item.name === 'b-file.txt')
    env.controller.pickAt(target)
    await settle()
    assert.equal(env.facade.references.length, 2)
    assert.equal(env.controller.getSnapshot().open, false)
    assert.equal(env.facade.references.at(-1).reference.ref, `@${ROOT}\\A\\B\\b-file.txt`)
    assert.deepEqual(storedMemory(env).segments, ['A', 'B'])
  } finally {
    env.facade.failInsertReferences(false)
    env.unmount()
  }
})

test('location survives a controller rebuild, stays session-local, and other pages only affect later opens', async () => {
  const host = createHost()
  const first = createEnvironment(host)
  let second
  let writer
  let isolated
  try {
    await openPicker(first)
    first.controller.drillAt(0)
    await settle()
    first.controller.drillAt(0)
    await settle()
    first.controller.pickAt(1)
    await settle()
    assert.deepEqual(storedMemory(first).segments, ['A', 'B'])
    first.unmount()

    second = createEnvironment(host, { sessionId: first.sessionId })
    await openPicker(second)
    assert.deepEqual(second.controller.getSnapshot().segments, ['A', 'B'])

    writer = createEnvironment(host, { sessionId: first.sessionId })
    await openPicker(writer)
    assert.deepEqual(writer.controller.getSnapshot().segments, ['A', 'B'])
    windowEvents.dispatch('keydown', writer.key({ key: 'ArrowLeft' }))
    await settle()
    assert.deepEqual(writer.controller.getSnapshot().segments, ['A'])
    writer.controller.pickAt(1)
    await settle()
    assert.deepEqual(storedMemory(writer).segments, ['A'])
    assert.deepEqual(second.controller.getSnapshot().segments, ['A', 'B'],
      'an already-open menu is not relocated by another page')
    assert.equal(second.controller.getSnapshot().open, true)
    writer.unmount()
    writer = undefined

    windowEvents.dispatch('keydown', second.key({ key: 'Escape' }))
    assert.equal(second.controller.getSnapshot().open, false)
    await reopenPicker(second)
    assert.deepEqual(second.controller.getSnapshot().segments, ['A'])

    isolated = createEnvironment(host)
    await openPicker(isolated)
    assert.deepEqual(isolated.controller.getSnapshot().segments, [], 'a new session does not inherit the location')
    assert.equal(storedMemory(isolated), null)
  } finally {
    writer?.unmount()
    second?.unmount()
    isolated?.unmount()
  }
})

test('a runtime workspace change forgets the location and returning to the old root does not revive it', async () => {
  const host = createHost()
  const env = createEnvironment(host)
  try {
    await openPicker(env)
    env.controller.drillAt(0)
    await settle()
    env.controller.drillAt(0)
    await settle()
    env.controller.pickAt(1)
    await settle()
    assert.deepEqual(storedMemory(env).segments, ['A', 'B'])

    host.root = 'D:\\next'
    host.tree = new Map([['', [file('new.txt', 'D:\\next\\new.txt')]]])
    env.setRoot('D:\\next')
    assert.equal(storedMemory(env), null)
    await reopenPicker(env)
    assert.deepEqual(env.controller.getSnapshot().segments, [])
    assert.equal(env.controller.getSnapshot().directoryAbs, 'D:\\next')
    assert.deepEqual(visible(env.controller).map(item => item.name), ['new.txt'])
    windowEvents.dispatch('keydown', env.key({ key: 'Escape' }))

    host.root = ROOT
    host.tree = defaultTree()
    env.setRoot(ROOT)
    await reopenPicker(env)
    assert.deepEqual(env.controller.getSnapshot().segments, [], 'the cleared session location stays cleared')
  } finally {
    env.unmount()
  }
})

test('a persisted record from another workspace is discarded before opening', async () => {
  const host = createHost()
  const first = createEnvironment(host)
  try {
    await openPicker(first)
    first.controller.drillAt(0)
    await settle()
    first.controller.drillAt(0)
    await settle()
    first.controller.pickAt(1)
    await settle()
    assert.deepEqual(storedMemory(first).segments, ['A', 'B'])
    first.unmount()

    const nextRoot = 'D:\\other'
    const nextHost = createHost({
      root: nextRoot,
      tree: new Map([['', [file('fresh.txt', `${nextRoot}\\fresh.txt`)]]]),
    })
    const reloaded = createEnvironment(nextHost, { sessionId: first.sessionId, root: nextRoot })
    try {
      await openPicker(reloaded)
      assert.equal(storedMemory(reloaded), null)
      assert.deepEqual(reloaded.controller.getSnapshot().segments, [])
      assert.equal(reloaded.controller.getSnapshot().directoryAbs, nextRoot)
      assert.deepEqual(visible(reloaded.controller).map(item => item.name), ['fresh.txt'])
    } finally {
      reloaded.unmount()
    }
  } finally {
    first.unmount()
  }
})

test('a missing remembered directory falls back to root, keeps retrying, and an empty valid directory stays', async () => {
  const host = createHost()
  const env = createEnvironment(host)
  try {
    await openPicker(env)
    env.controller.drillAt(0)
    await settle()
    env.controller.drillAt(0)
    await settle()
    env.controller.pickAt(1)
    await settle()
    assert.deepEqual(storedMemory(env).segments, ['A', 'B'])

    const saved = host.tree.get('A/B')
    host.tree.delete('A/B')
    await reopenPicker(env)
    let raw = env.controller.getSnapshot()
    assert.equal(raw.status, 'ready')
    assert.deepEqual(raw.segments, [])
    assert.equal(raw.directoryAbs, ROOT)
    assert.deepEqual(visible(env.controller).map(item => item.name), ['A', 'loose.txt', '你好.txt'])
    assert.deepEqual(storedMemory(env).segments, ['A', 'B'], 'fallback must not erase what was last selected')

    windowEvents.dispatch('keydown', env.key({ key: 'Escape' }))
    const requestStart = host.requests.length
    await reopenPicker(env)
    assert.ok(host.requests.slice(requestStart).some(request => request.route === 'list'
      && request.segments.join('/') === 'A/B'), 'every fresh open still tries the remembered directory first')
    assert.deepEqual(env.controller.getSnapshot().segments, [])
    assert.deepEqual(storedMemory(env).segments, ['A', 'B'])

    windowEvents.dispatch('keydown', env.key({ key: 'Escape' }))
    host.tree.set('A/B', [])
    const beforeEmpty = host.requests.length
    await reopenPicker(env)
    raw = env.controller.getSnapshot()
    assert.equal(raw.status, 'ready')
    assert.deepEqual(raw.segments, ['A', 'B'])
    assert.deepEqual(visible(env.controller), [])
    assert.equal(raw.error, null)
    assert.ok(host.requests.slice(beforeEmpty).some(request => request.route === 'list'
      && request.segments.join('/') === 'A/B'))

    windowEvents.dispatch('keydown', env.key({ key: 'Escape' }))
    host.tree.set('A/B', saved)
    await reopenPicker(env)
    assert.deepEqual(env.controller.getSnapshot().segments, ['A', 'B'])
    assert.deepEqual(visible(env.controller).map(item => item.name), ['C', 'b-file.txt'])
  } finally {
    env.unmount()
  }
})

test('a pending restore preserves the latest query on success and on fallback', async () => {
  const host = createHost()
  const env = createEnvironment(host)
  try {
    await openPicker(env)
    env.controller.drillAt(0)
    await settle()
    env.controller.drillAt(0)
    await settle()
    env.controller.pickAt(1)
    await settle()
    assert.deepEqual(storedMemory(env).segments, ['A', 'B'])

    let releaseSuccess
    let held
    host.intercept = request => {
      if (request.segments.join('/') !== 'A/B') return undefined
      held = request
      return new Promise(resolve => {
        releaseSuccess = () => resolve({ ok: true, json: async () => host.listing(held) })
      })
    }
    await reopenPicker(env)
    assert.equal(env.controller.getSnapshot().status, 'loading')
    assert.deepEqual(env.controller.getSnapshot().segments, ['A', 'B'])
    await typeQuery(env, 'b')
    assert.equal(env.controller.getSnapshot().query, 'b')
    releaseSuccess()
    await settle()
    let raw = env.controller.getSnapshot()
    assert.equal(raw.status, 'ready')
    assert.deepEqual(raw.segments, ['A', 'B'])
    assert.equal(raw.query, 'b')
    assert.equal(visible(env.controller)[0].name, 'b-file.txt')

    windowEvents.dispatch('keydown', env.key({ key: 'Escape' }))
    let releaseFailure
    host.intercept = request => {
      if (request.segments.join('/') !== 'A/B') return undefined
      held = request
      return new Promise(resolve => {
        releaseFailure = () => resolve({
          ok: false,
          status: 404,
          json: async () => ({ ok: false, error: { code: 'NOT_FOUND', message: 'missing' } }),
        })
      })
    }
    await reopenPicker(env)
    await typeQuery(env, 'a')
    releaseFailure()
    await settle()
    raw = env.controller.getSnapshot()
    assert.equal(raw.status, 'ready')
    assert.deepEqual(raw.segments, [])
    assert.equal(raw.query, 'a')
    assert.equal(visible(env.controller)[0].name, 'A')
    assert.equal(visible(env.controller).length, 3, 'matches are ranked first without dropping other names')
    assert.deepEqual(storedMemory(env).segments, ['A', 'B'])
  } finally {
    env.unmount()
  }
})

test('a user who navigates away before the restore returns is not pulled back', async () => {
  const host = createHost()
  const env = createEnvironment(host)
  try {
    await openPicker(env)
    env.controller.drillAt(0)
    await settle()
    env.controller.drillAt(0)
    await settle()
    env.controller.pickAt(1)
    await settle()

    let release
    let held
    host.intercept = request => {
      if (request.segments.join('/') !== 'A/B') return undefined
      held = request
      return new Promise(resolve => {
        release = () => resolve({ ok: true, json: async () => host.listing(held) })
      })
    }
    await reopenPicker(env)
    assert.equal(env.controller.getSnapshot().status, 'loading')
    assert.deepEqual(env.controller.getSnapshot().segments, ['A', 'B'])
    windowEvents.dispatch('keydown', env.key({ key: 'ArrowLeft' }))
    await settle()
    assert.deepEqual(env.controller.getSnapshot().segments, ['A'])
    assert.equal(env.controller.getSnapshot().status, 'ready')
    release()
    await settle()
    assert.deepEqual(env.controller.getSnapshot().segments, ['A'])
    assert.equal(env.controller.getSnapshot().status, 'ready')
    assert.deepEqual(storedMemory(env).segments, ['A', 'B'], 'navigating is not selecting')
  } finally {
    env.unmount()
  }
})

test('retyping on a lone dismissed ampersand also restores the remembered directory', async () => {
  const host = createHost()
  const env = createEnvironment(host)
  try {
    await openPicker(env)
    env.controller.drillAt(0)
    await settle()
    env.controller.pickAt(1)
    await settle()
    await reopenPicker(env)
    assert.deepEqual(env.controller.getSnapshot().segments, ['A'])
    windowEvents.dispatch('keydown', env.key({ key: 'Escape' }))
    assert.equal(env.controller.getSnapshot().open, false)
    assert.equal(env.facade.projection.detectText, '&')
    const again = env.key({ key: '&' })
    windowEvents.dispatch('keydown', again)
    await settle()
    assert.equal(again.defaultPrevented, true)
    assert.equal(env.controller.getSnapshot().open, true)
    assert.deepEqual(env.controller.getSnapshot().segments, ['A'])
  } finally {
    env.unmount()
  }
})

test('closing while a restore is pending ignores its late response', async () => {
  const host = createHost()
  const env = createEnvironment(host)
  try {
    await openPicker(env)
    env.controller.drillAt(0)
    await settle()
    env.controller.drillAt(0)
    await settle()
    env.controller.pickAt(1)
    await settle()

    let release
    let held
    host.intercept = request => {
      if (request.segments.join('/') !== 'A/B') return undefined
      held = request
      return new Promise(resolve => {
        release = () => resolve({ ok: true, json: async () => host.listing(held) })
      })
    }
    await reopenPicker(env)
    assert.equal(env.controller.getSnapshot().status, 'loading')
    windowEvents.dispatch('keydown', env.key({ key: 'Escape' }))
    assert.equal(env.controller.getSnapshot().open, false)
    release()
    await settle()
    assert.equal(env.controller.getSnapshot().open, false)
    assert.equal(env.facade.references.length, 1)
  } finally {
    env.unmount()
  }
})

test('malformed records and unavailable storage never block picking, and a later write recovers', async () => {
  const host = createHost()
  const env = createEnvironment(host)
  try {
    const key = `${MEMORY_PREFIX}${env.sessionId}`
    memoryStorage.values.set(key, '{broken')
    await openPicker(env)
    assert.equal(env.controller.getSnapshot().status, 'ready')
    assert.deepEqual(env.controller.getSnapshot().segments, [])

    env.controller.drillAt(0)
    await settle()
    memoryStorage.failWrites = true
    env.controller.pickAt(1)
    await settle()
    assert.equal(env.controller.getSnapshot().open, false)
    assert.equal(env.facade.references.length, 1)
    assert.equal(memoryStorage.values.get(key), '{broken')
    memoryStorage.failWrites = false

    await reopenPicker(env)
    assert.deepEqual(env.controller.getSnapshot().segments, [], 'a corrupt value still behaves as no memory')
    env.controller.drillAt(0)
    await settle()
    env.controller.pickAt(1)
    await settle()
    assert.deepEqual(storedMemory(env).segments, ['A'], 'a successful choice replaces an unusable record')

    memoryStorage.failReads = true
    await reopenPicker(env)
    assert.equal(env.controller.getSnapshot().status, 'ready')
    assert.deepEqual(env.controller.getSnapshot().segments, [])
    memoryStorage.failReads = false
    windowEvents.dispatch('keydown', env.key({ key: 'Escape' }))
    await reopenPicker(env)
    assert.deepEqual(env.controller.getSnapshot().segments, ['A'])
  } finally {
    memoryStorage.failReads = false
    memoryStorage.failWrites = false
    env.unmount()
  }
})

test('directory memory helpers are lexical, path-aware, and reject inconsistent records', () => {
  assert.equal(t.normalizeLocalPath('C:/ws/A/'), 'C:\\ws\\A')
  assert.equal(t.normalizeLocalPath('C:\\'), 'C:')
  assert.equal(t.normalizeLocalPath('relative\\path'), null)
  assert.deepEqual(t.folderSegmentsInRoot('c:\\ws\\', 'c:/WS/a/B/'), ['a', 'B'])
  assert.deepEqual(t.folderSegmentsInRoot('C:\\ws', 'C:\\ws'), [])
  assert.equal(t.folderSegmentsInRoot('C:\\ws', 'C:\\ws2\\A'), null, 'a sibling prefix is outside')
  assert.equal(t.folderSegmentsInRoot('C:\\ws', 'C:\\ws\\A\\..\\B'), null)
  assert.equal(t.folderSegmentsInRoot('C:\\ws', 'D:\\ws\\A'), null)
  assert.equal(t.parentLocalDirectory('C:\\ws\\file.txt'), 'C:\\ws')
  assert.equal(t.parentLocalDirectory('C:\\file.txt'), 'C:\\')
  assert.equal(t.parentLocalDirectory('\\\\server\\share\\folder\\file.txt'), '\\\\server\\share\\folder')
  assert.equal(t.parentLocalDirectory('relative\\file.txt'), null)
  assert.equal(t.localPathAtDepth('C:\\ws', ['A', 'B'], 1), 'C:\\ws\\A')
  assert.equal(t.localPathAtDepth('C:\\ws', ['A', 'B'], 2), 'C:\\ws\\A\\B')
  assert.equal(t.localPathAtDepth('C:\\', ['A'], 1), 'C:\\A')
  assert.equal(t.localPathAtDepth('C:\\ws', ['A'], 3), null)

  const valid = {
    version: 1,
    sessionId: 's',
    workspaceRoot: 'C:\\ws',
    directoryAbs: 'C:\\ws\\A\\B',
    segments: ['A', 'B'],
  }
  assert.deepEqual(t.normalizeDirectoryMemory(valid, 's').segments, ['A', 'B'])
  assert.equal(t.normalizeDirectoryMemory(valid, 'other'), null)
  assert.equal(t.normalizeDirectoryMemory({ ...valid, segments: ['A', 'C'] }, 's'), null)
  assert.equal(t.normalizeDirectoryMemory({ ...valid, directoryAbs: 'D:\\ws\\A\\B' }, 's'), null)
  assert.equal(t.normalizeDirectoryMemory({ ...valid, segments: ['A', '..'] }, 's'), null)
  assert.equal(t.normalizeDirectoryMemory({ ...valid, version: 2 }, 's'), null)
})

test('Ctrl+Left from a restored deep directory still highlights the first entered folder', async () => {
  const zulu = `${ROOT}\\Zulu`
  const deep = `${zulu}\\Deep`
  const host = createHost({
    tree: new Map([
      ['', [directory('Alpha', `${ROOT}\\Alpha`), directory('Zulu', zulu)]],
      ['Zulu', [directory('Deep', deep)]],
      ['Zulu/Deep', [file('leaf.txt', `${deep}\\leaf.txt`)]],
    ]),
  })
  const env = createEnvironment(host)
  try {
    await openPicker(env)
    env.controller.drillAt(1)
    await settle()
    env.controller.drillAt(0)
    await settle()
    env.controller.pickAt(0)
    await settle()
    assert.deepEqual(storedMemory(env).segments, ['Zulu', 'Deep'])

    await reopenPicker(env)
    assert.deepEqual(env.controller.getSnapshot().segments, ['Zulu', 'Deep'])
    windowEvents.dispatch('keydown', env.key({ key: 'ArrowLeft', ctrlKey: true }))
    await settle()
    assert.deepEqual(env.controller.getSnapshot().segments, [])
    assert.equal(highlightedName(env.controller), 'Zulu',
      'the root highlights the first folder on the restored path, not merely the first root item')
  } finally {
    env.unmount()
  }
})

test('an unknown workspace root neither restores nor clears a valid record', async () => {
  const host = createHost()
  const env = createEnvironment(host)
  try {
    await openPicker(env)
    env.controller.drillAt(0)
    await settle()
    env.controller.pickAt(1)
    await settle()
    assert.deepEqual(storedMemory(env).segments, ['A'])

    env.setRoot(undefined)
    assert.deepEqual(storedMemory(env).segments, ['A'], 'losing the root projection is not a confirmed workspace change')
    await reopenPicker(env)
    assert.equal(env.controller.getSnapshot().status, 'ready')
    assert.deepEqual(env.controller.getSnapshot().segments, [], 'without a confirmed root the picker starts at root')
    assert.deepEqual(storedMemory(env).segments, ['A'])

    windowEvents.dispatch('keydown', env.key({ key: 'Escape' }))
    env.setRoot(ROOT)
    await reopenPicker(env)
    assert.deepEqual(env.controller.getSnapshot().segments, ['A'])
  } finally {
    env.unmount()
  }
})
