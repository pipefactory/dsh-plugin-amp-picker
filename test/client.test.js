import test from 'node:test'
import assert from 'node:assert/strict'

let definition
globalThis.window = {
  __ModuleLoader__: {
    load(input) {
      definition = input
    },
  },
}
await import('../client.js')
const plugin = definition.factory(name => {
  if (name === 'react') return { createElement() {} }
  throw new Error(`unexpected module ${name}`)
})
const t = plugin.__test

test('plugin registers as the amp-picker client module', () => {
  assert.equal(definition.id, 'dsh-plugin-amp-picker')
  assert.deepEqual(plugin.inject, ['slots', 'conversation', 'sessions', 'inputTriggers', 'locale'])
  assert.equal(typeof plugin.apply, 'function')
  assert.deepEqual(Object.keys(t.zh).sort(), Object.keys(t.en).sort())
})

test('parseAmpToken recognizes one active & token at a collapsed caret', () => {
  assert.deepEqual(t.parseAmpToken('&', 1), { start: 0, query: '', text: '&' })
  assert.deepEqual(t.parseAmpToken('hello &sr', 9), { start: 6, query: 'sr', text: '&sr' })
  assert.equal(t.parseAmpToken('hello &My Dir', 13), null, 'whitespace ends the active query')
  assert.deepEqual(t.parseAmpToken('@mention &', 10), { start: 9, query: '', text: '&' })
  assert.equal(t.parseAmpToken('&&', 2), null)
  assert.equal(t.parseAmpToken('hello&', 6), null)
  assert.equal(t.parseAmpToken('&foo', 2), null, 'caret is not at the end of the token')
  assert.equal(t.parseAmpToken('&foo', undefined), null)
  assert.equal(t.parseAmpToken('', 0), null)
})

test('isInsideCode suppresses fenced and inline code but not ordinary text', () => {
  assert.equal(t.isInsideCode(''), false)
  assert.equal(t.isInsideCode('please find '), false)
  assert.equal(t.isInsideCode('``'), true)
  assert.equal(t.isInsideCode('`code` '), false)
  assert.equal(t.isInsideCode('use `x` and `y'), true)
  assert.equal(t.isInsideCode('\\`'), false)
  assert.equal(t.isInsideCode('```\nconst x = 1\n'), true)
  assert.equal(t.isInsideCode('```\ncode\n```\n'), false)
  assert.equal(t.isInsideCode('~~~ts\nlet x\n'), true)
  assert.equal(t.isInsideCode('```\ncode\n~~~\n'), true)
  assert.equal(t.isInsideCode('```\ncode\n```\nplain '), false)
})

test('formatMention mirrors native @ paths for files, folders, and whitespace', () => {
  assert.equal(t.formatMention('C:\\repo\\a.txt', 'file'), '@C:\\repo\\a.txt')
  assert.equal(t.formatMention('C:\\repo\\src', 'directory'), '@C:\\repo\\src/')
  assert.equal(t.formatMention('C:\\repo\\my file.txt', 'file'), '@"C:\\repo\\my file.txt"')
  assert.equal(t.formatMention('C:\\repo\\my folder', 'directory'), '@"C:\\repo\\my folder/"')
  assert.equal(t.formatMention('C:\\repo\\bad"name', 'file'), null)
  assert.equal(t.formatMention('C:\\repo\\bad\nname', 'file'), null)
  assert.equal(t.formatMention('', 'file'), null)
})

test('client filtering has identical group and prefix ordering', () => {
  const entries = [
    { name: 'my-src', kind: 'directory' },
    { name: 'src', kind: 'directory' },
    { name: 'Src-lib', kind: 'directory' },
    { name: 'xsrc', kind: 'file' },
    { name: 'src-file.js', kind: 'file' },
    { name: 'unrelated.js', kind: 'file' },
  ].sort(t.compareEntries)
  const result = t.filterEntries(entries, 'src')
  assert.deepEqual(result.items.map(item => item.name), ['src', 'Src-lib', 'my-src', 'src-file.js', 'xsrc'])
  assert.equal(result.matchTotal, 5)
  assert.equal(result.total, 6)
})

test('visibleFor handles local snapshots, oversized pages, and empty states', () => {
  const base = t.closedState()
  const items = [
    { name: 'docs', kind: 'directory', absolute: 'C:\\w\\docs', drillable: true, symlink: false },
    { name: 'notes.md', kind: 'file', absolute: 'C:\\w\\notes.md', drillable: false, symlink: false },
  ]
  const complete = { ...base, open: true, status: 'ready', complete: true, items }
  assert.deepEqual(t.visibleFor({ ...complete, query: 'doc' }).map(item => item.name), ['docs'])
  assert.deepEqual(t.visibleFor({ ...complete, query: 'zzz' }), [])
  const large = { ...base, open: true, status: 'ready', complete: false, items: [items[1]], query: 'note' }
  assert.deepEqual(t.visibleFor(large).map(item => item.name), ['notes.md'])
  assert.deepEqual(t.visibleFor({ ...complete, status: 'error' }), [])
  assert.deepEqual(t.visibleFor({ ...complete, status: 'loading' }), [])
})

test('normalizeListing rejects malformed payloads and clamps rows', () => {
  assert.throws(() => t.normalizeListing(null), error => error.code === 'READ_FAILED')
  assert.throws(() => t.normalizeListing({ ok: true, items: 'no' }), error => error.code === 'READ_FAILED')
  const normalized = t.normalizeListing({
    ok: true,
    rootPath: 'C:\\w',
    directory: 'C:\\w',
    rootName: 'w',
    segments: [],
    complete: true,
    directoryTotal: 2,
    matchTotal: 2,
    items: [
      { name: 'a', kind: 'file', absolute: 'C:\\w\\a', symlink: false, drillable: false },
      { name: 'b', kind: 'directory', absolute: 'C:\\w\\b', symlink: false, drillable: true },
      { name: 'junk' },
    ],
  })
  assert.equal(normalized.items.length, 2)
  assert.equal(normalized.complete, true)
  assert.equal(normalized.rootName, 'w')
})
