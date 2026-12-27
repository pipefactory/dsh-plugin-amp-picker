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
globalThis.window = {
  ...windowEvents,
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

function createHost() {
  const tree = defaultTree()
  const requests = []
  const host = { tree, requests, intercept: null }

  function listing(request) {
    const key = request.segments.join('/')
    const node = tree.get(key)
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
      directory: key === '' ? ROOT : `${ROOT}\\${request.segments.join('\\')}`,
      rootPath: ROOT,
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

  globalThis.fetch = async (url, init) => {
    const request = JSON.parse(init.body)
    requests.push(request)
    const intercepted = host.intercept?.(request, requests.length - 1)
    if (intercepted !== undefined) return intercepted
    return { ok: true, json: async () => listing(request) }
  }
  return host
}

function createFacade() {
  let text = ''
  let caret = 0
  let draftRev = 0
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
      return { draft: text, draftRev }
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
  facade.insertText = (value, span) => {
    if (span.draftRev !== draftRev) return false
    text = `${text.slice(0, span.start)}${value}${text.slice(span.end)}`
    caret = span.start + value.length
    draftRev += 1
    notify()
    return true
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

function createEnvironment(host) {
  sessionCounter += 1
  const sessionId = `amp-controller-${sessionCounter}`
  const facade = createFacade()
  const target = {
    nodeType: 1,
    closest(selector) {
      return selector.includes('contenteditable') ? target : null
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
  const ctx = {
    get(name) {
      if (name === 'sessions') {
        return {
          binding() {
            return {
              ctx: {},
              session: {
                projections: {
                  faceOf() {
                    return { getSnapshot: () => ROOT, subscribe: off }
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
  return { controller, facade, target, key, unmount }
}

async function openPicker(env) {
  const press = env.key({ key: '&' })
  windowEvents.dispatch('keydown', press)
  env.facade.setText('&', 1)
  await settle()
  assert.equal(env.controller.getSnapshot().open, true)
  return press
}

function visible(controller) {
  return t.visibleFor(controller.getSnapshot())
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
