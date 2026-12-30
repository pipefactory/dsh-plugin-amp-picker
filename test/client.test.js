import test from 'node:test'
import assert from 'node:assert/strict'
import { rankEntries as hostRankEntries } from '../lib/directory-store.js'
import { matchRanges as hostMatchRanges } from '../lib/keyword.js'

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
  assert.equal(t.zh.legend, 'Tab / → 下钻 · ← 返回 · Enter 选择 · Esc 关闭')
  assert.equal(t.en.legend, 'Tab / → open · ← back · Enter select · Esc close')
  assert.doesNotMatch(t.zh.legend, /Ctrl\+M/)
  assert.doesNotMatch(t.en.legend, /Ctrl\+M/)
  assert.equal(t.zh['drill.hint'], '下钻')
  assert.equal(t.zh['mode.all'], '目录+文件')
  assert.equal(t.zh['mode.directories'], '仅目录')
  assert.equal(t.zh['mode.files'], '仅文件')
  assert.equal(t.zh['mode.compact'], '{mode} · {key}')
  assert.equal(t.en['mode.compact'], '{mode} · {key}')
  assert.equal(t.zh['mode.display'], '模式：{mode} · {key} 切换')
  assert.equal(t.zh['mode.aria'], '显示模式：{mode}；按 {key} 切换')
  assert.equal(t.en['drill.hint'], 'open')
  assert.equal(t.zh['empty.match'], undefined)
  assert.equal(t.en['empty.match'], undefined)
  assert.match(t.zh['footer.match'], /名称包含「\{query\}」/)
  assert.match(t.zh['footer.matchCapped'], /命中优先，仅显示前 \{limit\} 项/)
  assert.match(t.zh['footer.noMatch'], /保持普通顺序/)
  assert.match(t.zh['footer.noMatchCapped'], /保持普通顺序，仅显示前 \{limit\} 项/)
  assert.match(t.zh['footer.reordering'], /调整顺序/)
  assert.match(t.en['footer.match'], /name contains “\{query\}”/)
  assert.match(t.en['footer.noMatch'], /no name contains “\{query\}”/)
  assert.match(t.en['footer.matchCapped'], /matches first, showing the first \{limit\}/)
  assert.match(t.en['footer.noMatchCapped'], /original order, showing the first \{limit\}/)
  assert.match(t.zh['announce.itemMatched'], /名称包含关键词/)
  assert.match(t.en['announce.itemMatched'], /name contains the keyword/)
  assert.match(t.zh['announce.ranking'], /调整顺序/)
  assert.match(t.en['announce.ranking'], /Reordering/)
})

test('keyboard navigation maps plain Tab and ArrowRight to drill', () => {
  assert.equal(t.keyCommand({ key: 'Tab' }), 'drill')
  assert.equal(t.keyCommand({ key: 'Tab', shiftKey: true }), 'close-passive')
  assert.equal(t.keyCommand({ key: 'ArrowRight' }), 'drill')
  assert.equal(t.keyCommand({ key: 'ArrowRight', shiftKey: true }), 'sync')
  assert.equal(t.keyCommand({ key: 'ArrowUp' }), 'up')
  assert.equal(t.keyCommand({ key: 'ArrowDown' }), 'down')
  assert.equal(t.keyCommand({ key: 'ArrowLeft' }), 'back')
  assert.equal(t.keyCommand({ key: 'Enter' }), 'pick')
  assert.equal(t.keyCommand({ key: 'Escape' }), 'close')
  assert.equal(t.keyCommand({ key: 'Home' }), 'sync')
  assert.equal(t.keyCommand({ key: 'x' }), null)
  assert.equal(t.keyCommand(null), null)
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

test('host and client agree on folding, match ranges, and ranking', () => {
  const names = [
    'AMP-Picker.md', 'İstanbul.txt', '😀Pick😀.txt', 'a+b(1).txt',
    'ẞeta.ß.txt', 'pick-one-PICK-two', 'aaaa', '年度报告-报告.md', 'ΟΣ.txt', 'notes.md',
  ]
  const queries = ['pick', 'i', 'i\u0307s', '\u0307', 'b(1)', 'ß', 'aa', '报告', 'Σ', 'σ', 'ς', 'zzz', '']
  for (const name of names) {
    for (const query of queries) {
      assert.deepEqual(t.matchRanges(name, query), hostMatchRanges(name, query), `${name} ~ ${query}`)
    }
  }

  const entries = names.map((name, index) => ({
    name,
    kind: index % 2 === 0 ? 'directory' : 'file',
  })).sort(t.compareEntries)
  for (const query of queries) {
    const host = hostRankEntries(entries, query)
    const client = t.rankEntries(entries, query)
    assert.deepEqual(client, host, `ranking parity for ${JSON.stringify(query)}`)
  }
})

test('nameParts keeps source text and marks only literal occurrences', () => {
  const name = '年度报告-报告.md'
  const ranges = t.matchRanges(name, '报告')
  const parts = t.nameParts(name, ranges)
  assert.equal(parts.map(part => part.text).join(''), name)
  assert.deepEqual(parts.filter(part => part.matched).map(part => part.text), ['报告', '报告'])
  assert.equal(parts.filter(part => part.matched).every(part => part.ellipsis === false), true)
  assert.deepEqual(t.nameParts('plain.txt', []), [{ text: 'plain.txt', matched: false, ellipsis: false }])
})

test('previewNameParts centers on the first hit without splitting any occurrence', () => {
  const name = `prefix-${'x'.repeat(70)}-pick-middle-pick-tail-${'y'.repeat(30)}`
  const preview = t.previewNameParts(name, t.matchRanges(name, 'pick'))
  assert.equal(preview[0].ellipsis, true)
  assert.equal(preview[preview.length - 1].ellipsis, true)
  assert.deepEqual(preview.filter(part => part.matched).map(part => part.text), ['pick', 'pick'])
  const visible = preview.filter(part => !part.ellipsis).map(part => part.text).join('')
  assert.equal(name.includes(visible), true)
  assert.equal(visible.length <= t.NAME_PREVIEW_LIMIT, true)

  const boundaryName = `${'x'.repeat(75)}HIT${'y'.repeat(21)}HIT${'z'.repeat(30)}`
  const boundary = t.previewNameParts(boundaryName, t.matchRanges(boundaryName, 'hit'))
  assert.deepEqual(boundary.filter(part => part.matched).map(part => part.text), ['HIT'],
    'a second occurrence cut by the window is omitted rather than partially highlighted')
  assert.equal(boundary[boundary.length - 1].ellipsis, true)

  const longMatch = `before-${'A'.repeat(60)}-after`
  const longPreview = t.previewNameParts(longMatch, t.matchRanges(longMatch, 'a'.repeat(60)))
  assert.deepEqual(longPreview.filter(part => part.matched).map(part => part.text), ['A'.repeat(60)])
  assert.equal(longPreview.filter(part => part.ellipsis).length, 2)
})

test('itemView keeps hit state independent from focus and suppresses evidence while ranking', () => {
  const file = name => ({ name, kind: 'file', absolute: `C:\\w\\${name}`, symlink: false, drillable: false })
  const directory = name => ({ name, kind: 'directory', absolute: `C:\\w\\${name}`, symlink: false, drillable: true })
  const base = {
    ...t.closedState(), open: true, status: 'ready', complete: true, mode: 'all',
    items: [directory('pick-dir'), file('pick.md'), file('notes.md')], modeTotal: 3,
  }
  const state = { ...base, query: 'pick' }
  const stats = t.listingStats(state)

  const hit = t.itemView(state, file('pick.md'), false, stats)
  assert.equal(hit.matched, true)
  assert.equal(hit.dimmed, false)
  assert.match(hit.className, /amp-picker-item-matched/)
  assert.doesNotMatch(hit.className, /amp-picker-item-active/)
  assert.equal(hit.parts.filter(part => part.matched).map(part => part.text).join(''), 'pick')

  const activeHit = t.itemView(state, file('pick.md'), true, stats)
  assert.match(activeHit.className, /amp-picker-item-active/)
  assert.match(activeHit.className, /amp-picker-item-matched/)
  assert.equal(activeHit.matched, true)

  const miss = t.itemView(state, file('notes.md'), false, stats)
  assert.equal(miss.matched, false)
  assert.equal(miss.dimmed, true)
  assert.match(miss.className, /amp-picker-item-unmatched/)

  const activeMiss = t.itemView(state, file('notes.md'), true, stats)
  assert.equal(activeMiss.matched, false)
  assert.equal(activeMiss.dimmed, false)
  assert.match(activeMiss.className, /amp-picker-item-active/)
  assert.doesNotMatch(activeMiss.className, /amp-picker-item-matched|amp-picker-item-unmatched/)

  const dir = t.itemView(state, directory('pick-dir'), false, stats)
  assert.equal(dir.matched, true)
  assert.equal(dir.parts[dir.parts.length - 1].text, '/')
  assert.equal(dir.parts[dir.parts.length - 1].matched, false)

  const zero = t.itemView({ ...base, query: 'zzz' }, file('pick.md'), false, t.listingStats({ ...base, query: 'zzz' }))
  assert.equal(zero.matched, false)
  assert.equal(zero.dimmed, false)
  assert.doesNotMatch(zero.className, /amp-picker-item-matched|amp-picker-item-unmatched/)

  const empty = t.itemView({ ...base, query: '' }, file('pick.md'), false, t.listingStats({ ...base, query: '' }))
  assert.equal(empty.matched, false)
  assert.equal(empty.dimmed, false)
  assert.doesNotMatch(empty.className, /amp-picker-item-matched|amp-picker-item-unmatched/)

  const paged = {
    ...base, complete: false, capped: true, modeTotal: 600, matchTotal: 12,
    query: 'pick', ranking: true, items: [file('pick.md')],
  }
  const pending = t.itemView(paged, file('pick.md'), false, t.listingStats(paged))
  assert.equal(pending.matched, false)
  assert.equal(pending.dimmed, false)
  assert.match(pending.className, /amp-picker-item-pending/)
  assert.doesNotMatch(pending.className, /amp-picker-item-matched|amp-picker-item-unmatched/)
})

test('footerNotice covers hits, misses, truncation, pending, loading, and empty query', () => {
  const file = name => ({ name, kind: 'file', absolute: `C:\\w\\${name}`, symlink: false, drillable: false })
  const base = {
    ...t.closedState(), open: true, status: 'ready', complete: true, capped: false,
    mode: 'files', items: [file('pick.md'), file('notes.md')], modeTotal: 2,
  }
  assert.equal(t.footerNotice({ ...base, query: '', matchTotal: 2 }), null)

  const hit = t.footerNotice({ ...base, query: 'pick' })
  assert.equal(hit.key, 'footer.match')
  assert.deepEqual(hit.params, {
    query: 'pick', match: '1', total: '2', limit: 500,
  })
  const miss = t.footerNotice({ ...base, query: 'zzz' })
  assert.equal(miss.key, 'footer.noMatch')
  assert.equal(miss.params.match, '0')
  assert.equal(miss.params.query, 'zzz')

  const capped = {
    ...base, complete: false, capped: true, modeTotal: 600, matchTotal: 12,
    items: [file('pick-0000.md')], query: 'pick',
  }
  const cappedHit = t.footerNotice(capped)
  assert.equal(cappedHit.key, 'footer.matchCapped')
  assert.equal(cappedHit.params.match, (12).toLocaleString())
  assert.equal(cappedHit.params.total, (600).toLocaleString())
  assert.equal(cappedHit.params.limit, 500)

  assert.equal(t.footerNotice({ ...capped, matchTotal: 0 }).key, 'footer.noMatchCapped')
  assert.equal(t.footerNotice({ ...capped, ranking: true }).key, 'footer.reordering')
  assert.equal(t.footerNotice({ ...capped, query: '', matchTotal: 600 }).key, 'footer.total')
  assert.equal(t.footerNotice({ ...base, query: 'pick', status: 'loading' }), null)
  assert.equal(t.footerNotice({ ...base, query: 'pick', status: 'error' }), null)
})

test('reply-file locale and path helpers keep the space independent of display modes', () => {
  assert.equal(t.zh['space.workspace'], '工作区')
  assert.equal(t.zh['space.replyFiles'], '回复文件')
  assert.equal(t.en['space.replyFiles'], 'Reply files')
  assert.equal(t.zh['space.compact'], '{space} · {key}')
  assert.equal(t.zh['legend.replyFiles'], 'Enter 选择 · Esc 关闭')
  assert.doesNotMatch(t.zh['legend.replyFiles'], /Tab|←|→/)
  assert.equal(t.zh['legend.replyRetry'], 'Enter 重试 · Esc 关闭')
  assert.equal(t.en['legend.replyRetry'], 'Enter retry · Esc close')
  assert.match(t.zh['footer.reply.checking'], /正在后台校验/)
  assert.equal(t.zh['error.replyStale'], '校验失败，显示上次结果')
  assert.equal(t.en['action.retry'], 'Retry')
  assert.match(t.zh['footer.reply.noMatch'], /按最近回复排序/)
  assert.match(t.en['footer.reply.matchCapped'], /matches first, showing the first \{limit\}/)
  assert.equal(t.zh['error.replyReadFailed'], '无法读取本会话的回复文件，请重试')
  assert.equal(t.closedState().space, 'workspace')
  assert.equal(t.closedState().reply.status, 'idle')
  assert.equal(t.closedState().reply.selectable, false)

  assert.equal(t.replyDisplayPath('C:\\ws\\src\\a.ts', 'c:/ws/'), 'src\\a.ts')
  assert.equal(t.replyDisplayPath('C:\\workspace-other\\a.ts', 'C:\\ws'), 'C:\\workspace-other\\a.ts')
  assert.equal(t.replyDisplayPath('D:\\out\\a.ts', 'C:\\ws'), 'D:\\out\\a.ts')
  assert.equal(t.replyDisplayPath('D:\\out\\a.ts', ''), 'D:\\out\\a.ts')
})

test('path keyword matching folds case and separators without shifting source ranges', () => {
  const display = 'src\\Mixed\\Report.md'
  assert.equal(t.foldPathKeyword('A/B\\C'), 'a\\b\\c')
  for (const query of ['src/', 'SRC\\', 'mixed/', 'report', 'Mixed/Report']) {
    const ranges = t.matchPathRanges(display, query)
    assert.ok(ranges.length > 0, query)
    for (const range of ranges) {
      assert.ok(range.start >= 0 && range.end <= display.length)
      assert.equal(display.slice(range.start, range.end).toLowerCase().replace(/\//gu, '\\').includes(query.toLowerCase().replace(/\//gu, '\\')), true)
    }
  }
  assert.deepEqual(t.matchPathRanges(display, 'zzz'), [])
  assert.deepEqual(t.matchPathRanges(display, ''), [])
})

test('reply ranking only partitions hits and misses, preserving recency and not preferring prefixes', () => {
  const entries = [
    { name: 'unpicker.ts', displayPath: 'src\\unpicker.ts', absolute: 'C:\\ws\\src\\unpicker.ts' },
    { name: 'picker.ts', displayPath: 'src\\picker.ts', absolute: 'C:\\ws\\src\\picker.ts' },
    { name: 'notes.md', displayPath: 'notes.md', absolute: 'C:\\ws\\notes.md' },
  ]
  const result = t.rankReplyEntries(entries, 'pick')
  assert.deepEqual(result.items.map(item => item.name), ['unpicker.ts', 'picker.ts', 'notes.md'])
  assert.equal(result.matchTotal, 2)
  assert.equal(result.total, 3)
  const zero = t.rankReplyEntries(entries, 'zzz')
  assert.deepEqual(zero.items.map(item => item.name), ['unpicker.ts', 'picker.ts', 'notes.md'])
  assert.equal(zero.matchTotal, 0)
  const large = Array.from({ length: 510 }, (_, index) => ({
    name: `f-${index}.txt`, displayPath: `f-${index}.txt`, absolute: `C:\\ws\\f-${index}.txt`,
  }))
  large[509] = { name: 'needle.txt', displayPath: 'needle.txt', absolute: 'C:\\ws\\needle.txt' }
  const needle = t.rankReplyEntries(large, 'needle')
  assert.equal(needle.items.length, 500, 'unmatched recent rows fill the remaining display slots')
  assert.equal(needle.items[0].name, 'needle.txt')
  assert.equal(needle.matchTotal, 1)
  assert.equal(needle.total, 510)
})

test('normalizeReplyListing returns flat files with visible paths and no directory drill', () => {
  assert.throws(() => t.normalizeReplyListing(null), error => error.code === 'READ_FAILED')
  assert.throws(() => t.normalizeReplyListing({ ok: true, items: {} }), error => error.code === 'READ_FAILED')
  const normalized = t.normalizeReplyListing({
    ok: true,
    rootPath: 'C:\\ws',
    total: 4,
    items: [
      { name: 'b.ts', absolute: 'C:\\ws\\src\\b.ts', kind: 'file' },
      { name: 'alias.ts', absolute: 'D:\\outside\\alias.ts', kind: 'file' },
      { name: 'b.ts', absolute: 'c:/ws/src/b.ts', kind: 'file' },
      { name: 'junk' },
    ],
  })
  assert.equal(normalized.items.length, 2)
  assert.equal(normalized.rootPath, 'C:\\ws')
  assert.deepEqual(normalized.items.map(item => [item.displayPath, item.kind, item.drillable]), [
    ['src\\b.ts', 'file', false],
    ['D:\\outside\\alias.ts', 'file', false],
  ])
})

test('reply item views highlight directory hits, dim misses only when evidence exists, and center path previews', () => {
  const raw = {
    ...t.closedState(),
    open: true,
    space: 'reply-files',
    query: 'src/',
    reply: {
      ...t.closedReplyState(),
      status: 'ready',
      rootPath: 'C:\\ws',
      items: [
        {
          name: 'unpicker.ts', kind: 'file', absolute: 'C:\\ws\\src\\unpicker.ts',
          displayPath: 'src\\unpicker.ts', drillable: false, symlink: false,
        },
        {
          name: 'notes.md', kind: 'file', absolute: 'C:\\ws\\notes.md',
          displayPath: 'notes.md', drillable: false, symlink: false,
        },
      ],
    },
    mode: 'files',
    segments: [],
    status: 'ready',
    items: [],
  }
  const active = t.activeView(raw)
  const stats = t.listingStats(raw)
  const hit = t.itemView(raw, raw.reply.items[0], false, stats)
  assert.equal(hit.matched, true)
  assert.deepEqual(hit.parts.filter(part => part.matched).map(part => part.text), ['src\\'])
  const miss = t.itemView(raw, raw.reply.items[1], false, stats)
  assert.equal(miss.matched, false)
  assert.equal(miss.dimmed, true)
  assert.equal(t.visibleFor(raw).length, 2)
  assert.equal(t.emptyKeyFor({ ...active, status: 'ready', items: [] }), 'empty.replyFiles')
  assert.equal(t.itemView({ ...active, query: 'zzz' }, raw.reply.items[1], false, t.listingStats({ ...raw, query: 'zzz' })).dimmed, false)

  const long = `prefix-${'x'.repeat(70)}\\needle-file.txt`
  const noHit = t.previewReplyPathParts(long)
  assert.equal(noHit[0].ellipsis, true)
  assert.equal(noHit.map(part => part.text).join('').endsWith('needle-file.txt'), true)
})

test('reply footer notices report matches, misses, recency, and truncation separately from workspace wording', () => {
  const raw = {
    ...t.closedState(),
    open: true,
    space: 'reply-files',
    query: '',
    reply: {
      ...t.closedReplyState(),
      status: 'ready',
      rootPath: 'C:\\ws',
      items: Array.from({ length: 501 }, (_, index) => ({
        name: `f-${index}.txt`, displayPath: `f-${index}.txt`, absolute: `C:\\ws\\f-${index}.txt`,
        kind: 'file', drillable: false, symlink: false,
      })),
    },
  }
  const capped = t.footerNotice(raw)
  assert.equal(capped.key, 'footer.reply.total')
  assert.equal(capped.params.total, '501')
  assert.equal(capped.params.limit, 500)
  const hit = t.footerNotice({ ...raw, query: 'f-1' })
  assert.equal(hit.key, 'footer.reply.matchCapped')
  assert.equal(t.footerNotice({ ...raw, query: 'zzz' }).key, 'footer.reply.noMatchCapped')
  const small = {
    ...raw,
    reply: { ...raw.reply, items: raw.reply.items.slice(0, 2) },
  }
  assert.equal(t.footerNotice(small), null)
  assert.equal(t.footerNotice({ ...small, query: 'f' }).key, 'footer.reply.match')
  assert.equal(t.footerNotice({ ...small, query: 'zzz' }).key, 'footer.reply.noMatch')
})

test('only a durable normally closed Turn end is an eligible reply refresh signal', () => {
  const turnEnd = kind => ({
    kind: 'append',
    entries: [{ type: 'event', event: { type: 'turn/end', data: { reason: { kind } } } }],
  })
  assert.equal(t.hasEligibleTurnEnd({ change: turnEnd('completed') }), true)
  assert.equal(t.hasEligibleTurnEnd({ change: turnEnd('max-tokens') }), true)
  assert.equal(t.hasEligibleTurnEnd({ change: turnEnd('aborted') }), false)
  assert.equal(t.hasEligibleTurnEnd({ change: turnEnd('error') }), false)
  assert.equal(t.hasEligibleTurnEnd({ change: { kind: 'prepend', entries: turnEnd('completed').entries } }), false)
  assert.equal(t.hasEligibleTurnEnd({
    change: {
      kind: 'append',
      entries: [{ type: 'transient', event: { type: 'assistant/live-chunk' } }],
    },
  }), false)
  assert.equal(t.hasEligibleTurnEnd(null), false)
})
