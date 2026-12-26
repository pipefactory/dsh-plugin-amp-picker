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
  assert.equal(definition.id, '@pipefactory/dsh-plugin-amp-picker')
  assert.deepEqual(plugin.inject, ['slots', 'conversation', 'sessions', 'inputTriggers', 'locale'])
  assert.equal(typeof plugin.apply, 'function')
  assert.deepEqual(Object.keys(t.zh).sort(), Object.keys(t.en).sort())
})

test('mode cycle is complete, ordered, and starts a fresh picker at all items', () => {
  assert.deepEqual(t.MODES, ['all', 'directories', 'files'])
  assert.equal(t.nextMode('all'), 'directories')
  assert.equal(t.nextMode('directories'), 'files')
  assert.equal(t.nextMode('files'), 'all')
  assert.equal(t.nextMode('unknown'), 'all')
  assert.equal(t.closedState().mode, 'all')
  assert.equal(t.nextMode(t.closedState().mode), 'directories')
  assert.match(t.zh.legend, /→ 进入/)
  assert.doesNotMatch(t.zh.legend, /Tab/)
  assert.match(t.zh.legend, /Ctrl\+M 切换模式/)
  assert.match(t.zh.legend, /输入关键词 · 命中优先/)
  assert.equal(t.zh['mode.all'], '目录+文件')
  assert.equal(t.zh['mode.directories'], '仅目录')
  assert.equal(t.zh['mode.files'], '仅文件')
  assert.equal(t.en['legend'], 'Type a keyword · matches first · → open · ← back · Ctrl+M switch mode · Enter select · Esc close')
  assert.equal(t.zh['empty.match'], undefined)
  assert.equal(t.en['empty.match'], undefined)
  assert.match(t.zh['footer.ranked'], /命中优先/)
  assert.match(t.zh['footer.noMatch'], /保持原顺序/)
  assert.match(t.en['footer.ranked'], /matches first/)
  assert.match(t.en['footer.noMatch'], /original order/)
  assert.match(t.zh['announce.ranking'], /调整顺序/)
  assert.match(t.en['announce.ranking'], /Reordering/)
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

test('client ranking keeps every candidate with the same group and prefix ordering', () => {
  const entries = [
    { name: 'my-src', kind: 'directory' },
    { name: 'src', kind: 'directory' },
    { name: 'Src-lib', kind: 'directory' },
    { name: 'xsrc', kind: 'file' },
    { name: 'src-file.js', kind: 'file' },
    { name: 'unrelated.js', kind: 'file' },
  ].sort(t.compareEntries)
  const result = t.rankEntries(entries, 'src')
  assert.deepEqual(result.items.map(item => item.name), [
    'src', 'Src-lib', 'my-src', 'src-file.js', 'xsrc', 'unrelated.js',
  ])
  assert.equal(result.matchTotal, 5)
  assert.equal(result.total, 6)
  const none = t.rankEntries(entries, 'zzz')
  assert.deepEqual(none.items.map(item => item.name), [
    'my-src', 'src', 'Src-lib', 'src-file.js', 'unrelated.js', 'xsrc',
  ])
  assert.equal(none.matchTotal, 0)
  assert.equal(none.total, 6)
})

test('client ranking puts a matching file before unmatched directories', () => {
  const entries = [
    { name: 'assets', kind: 'directory' },
    { name: 'report', kind: 'directory' },
    { name: 'annual-report.pdf', kind: 'file' },
    { name: 'notes.md', kind: 'file' },
    { name: 'report.md', kind: 'file' },
  ].sort(t.compareEntries)
  const result = t.rankEntries(entries, 'REPORT')
  assert.deepEqual(result.items.map(item => item.name), [
    'report', 'report.md', 'annual-report.pdf', 'assets', 'notes.md',
  ])
  assert.equal(result.matchTotal, 3)
  assert.equal(result.total, 5)
})

test('visibleFor handles ranked local snapshots, oversized pages, and empty states', () => {
  const base = t.closedState()
  const items = [
    { name: 'docs', kind: 'directory', absolute: 'C:\\w\\docs', drillable: true, symlink: false },
    { name: 'notes.md', kind: 'file', absolute: 'C:\\w\\notes.md', drillable: false, symlink: false },
  ]
  const complete = { ...base, open: true, status: 'ready', complete: true, items }
  assert.deepEqual(t.visibleFor({ ...complete, query: 'doc' }).map(item => item.name), ['docs', 'notes.md'])
  assert.deepEqual(t.visibleFor({ ...complete, query: 'zzz' }).map(item => item.name), ['docs', 'notes.md'])
  const large = { ...base, open: true, status: 'ready', complete: false, items: [items[1], items[0]], query: 'note' }
  assert.deepEqual(t.visibleFor(large).map(item => item.name), ['notes.md', 'docs'],
    'a Host-ranked page keeps its order and is not re-ranked locally')
  assert.deepEqual(t.visibleFor({ ...complete, status: 'error' }), [])
  assert.deepEqual(t.visibleFor({ ...complete, status: 'loading' }), [])
})

test('listingStats keeps complete local ranking and Host-paged totals separate', () => {
  const base = t.closedState()
  const files = [
    { name: 'alpha.txt', kind: 'file', absolute: 'C:\\w\\alpha.txt', drillable: false, symlink: false },
    { name: 'beta.txt', kind: 'file', absolute: 'C:\\w\\beta.txt', drillable: false, symlink: false },
  ]
  const complete = {
    ...base, open: true, status: 'ready', mode: 'files', complete: true,
    items: files, directoryTotal: 9, modeTotal: 2, matchTotal: 2,
  }
  assert.deepEqual(t.listingStats({ ...complete, query: 'a' }),
    { items: files.slice(0, 1).concat(files.slice(1)), total: 2, matchTotal: 2 })
  assert.deepEqual(t.listingStats({ ...complete, query: 'bet' }),
    { items: [files[1], files[0]], total: 2, matchTotal: 1 })
  assert.deepEqual(t.listingStats({ ...complete, query: 'zzz' }),
    { items: files, total: 2, matchTotal: 0 })

  const paged = {
    ...base, open: true, status: 'ready', mode: 'directories', complete: false, capped: true,
    items: files.slice(0, 1), query: 'al', directoryTotal: 1000, modeTotal: 600, matchTotal: 12,
  }
  assert.deepEqual(t.listingStats(paged),
    { items: [files[0]], total: 600, matchTotal: 12 }, 'a Host-ranked page is not reordered or recounted locally')
  assert.deepEqual(t.visibleFor(paged), [files[0]])
  assert.deepEqual(t.listingStats({ ...paged, status: 'loading' }), { items: [], total: 0, matchTotal: 0 })
})

test('empty states describe only structural emptiness and keyword misses keep every item', () => {
  const base = { ...t.closedState(), open: true, status: 'ready', complete: true }
  const file = { name: 'a.txt', kind: 'file', absolute: 'C:\\w\\a.txt', drillable: false, symlink: false }
  assert.equal(t.emptyKeyFor({ ...base, mode: 'all', items: [], directoryTotal: 0, modeTotal: 0 }), 'empty.dir')
  assert.equal(t.emptyKeyFor({ ...base, mode: 'directories', items: [], directoryTotal: 4, modeTotal: 0 }), 'empty.noDirs')
  assert.equal(t.emptyKeyFor({ ...base, mode: 'files', items: [], directoryTotal: 4, modeTotal: 0 }), 'empty.noFiles')
  assert.equal(t.emptyKeyFor({ ...base, mode: 'files', items: [], directoryTotal: 0, modeTotal: 0 }), 'empty.dir')
  assert.equal(t.emptyKeyFor({
    ...base, mode: 'files', items: [], directoryTotal: 1000, modeTotal: 0, complete: false,
  }), 'empty.noFiles', 'an oversized folder with no files uses the mode wording')
  const missing = { ...base, mode: 'files', items: [file], directoryTotal: 4, modeTotal: 1, query: 'zzz' }
  assert.deepEqual(t.visibleFor(missing), [file])
  assert.deepEqual(t.listingStats(missing), { items: [file], total: 1, matchTotal: 0 })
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
  assert.equal(normalized.mode, 'all', 'a response from the previous API defaults to all items')
  assert.equal(normalized.modeTotal, 2)

  const files = t.normalizeListing({
    ok: true, mode: 'files', directoryTotal: 900, modeTotal: 600, matchTotal: 12,
    complete: false, capped: true,
    items: [{ name: 'a.txt', kind: 'file', absolute: 'C:\\w\\a.txt' }],
  })
  assert.equal(files.mode, 'files')
  assert.equal(files.directoryTotal, 900)
  assert.equal(files.modeTotal, 600)
  assert.equal(files.matchTotal, 12)
  assert.equal(files.capped, true)
  assert.throws(() => t.normalizeListing({ ok: true, mode: 'everything', items: [] }),
    error => error.code === 'READ_FAILED')
})
