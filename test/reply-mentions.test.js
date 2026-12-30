import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, mkdir, writeFile, rm, symlink } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import {
  advanceReplyFold,
  collectFinalReplies,
  createReplyFold,
  extractMentionCandidates,
  normalizeLocalCwd,
  normalizeLexicalPath,
  fileKey,
} from '../lib/reply-mentions.js'
import { ReplyFileStore } from '../lib/reply-file-store.js'

const ROOT = 'D:\\repo'

function step(seq, turn, stepNumber, content, extra = {}) {
  return {
    seq,
    type: 'assistant/message',
    surfaceOp: 'append',
    data: {
      turn,
      step: stepNumber,
      message: { role: 'assistant', content },
      ...extra,
    },
  }
}

function start(seq, turn, stepNumber) {
  return { seq, type: 'step/start', data: { turn, step: stepNumber } }
}

function end(seq, turn, kind = 'completed') {
  return { seq, type: 'turn/end', data: { turn, reason: { kind } } }
}

test('collectFinalReplies takes only the latest settled text-only step', () => {
  const events = [
    { seq: 1, type: 'turn/start', data: { turn: 1 } },
    start(2, 1, 1),
    step(3, 1, 1, [{ type: 'text', text: '进度说明 [old](D:/repo/old.txt)' }, { type: 'tool-call', name: 'read' }]),
    start(4, 1, 2),
    step(5, 1, 2, [{ type: 'reasoning', text: 'thinking [secret](D:/repo/thinking.txt)' }, { type: 'text', text: '先看这个' }]),
    start(6, 1, 3),
    step(7, 1, 3, [{ type: 'reasoning', text: 'reason' }, { type: 'text', text: '最终见 [a](D:/repo/a.txt)' }]),
    end(8, 1),
  ]
  const replies = collectFinalReplies({ cwd: ROOT }, events)
  assert.equal(replies.length, 1)
  assert.equal(replies[0].seq, 7)
  assert.equal(replies[0].text, '最终见 [a](D:/repo/a.txt)')
  assert.equal(replies[0].localCwd, ROOT)
})

test('non-text final steps and intermediate text do not contribute', () => {
  const base = [
    { seq: 1, type: 'turn/start', data: { turn: 1 } },
    start(2, 1, 1),
    step(3, 1, 1, [{ type: 'text', text: '较早的纯文本 D:/repo/early.txt' }]),
  ]
  for (const content of [
    [{ type: 'reasoning', text: 'D:/repo/reasoning.txt' }],
    [{ type: 'text', text: '   ' }],
    [{ type: 'text', text: '边做边说 D:/repo/with-tool.txt' }, { type: 'tool-call', name: 'read' }],
  ]) {
    const events = [...base, start(4, 1, 2), step(5, 1, 2, content), end(6, 1)]
    assert.deepEqual(collectFinalReplies({ cwd: ROOT }, events), [])
  }
  const events = [...base, start(4, 1, 2), { seq: 5, type: 'assistant/attempt', data: { turn: 1, step: 2, stream: [] } }, end(6, 1)]
  assert.deepEqual(collectFinalReplies({ cwd: ROOT }, events), [])
})

test('turn completion policy counts completed and max-tokens but not failed or interrupted turns', () => {
  for (const kind of ['completed', 'max-tokens']) {
    const replies = collectFinalReplies({ cwd: ROOT }, [
      { seq: 1, type: 'turn/start', data: { turn: 1 } },
      start(2, 1, 1),
      step(3, 1, 1, [{ type: 'text', text: 'answer D:/repo/a.txt' }]),
      end(4, 1, kind),
    ])
    assert.equal(replies.length, 1)
    assert.equal(replies[0].endKind, kind)
  }
  for (const kind of ['aborted', 'error', 'blocked', 'interrupted', 'forked', 'custom']) {
    assert.deepEqual(collectFinalReplies({ cwd: ROOT }, [
      { seq: 1, type: 'turn/start', data: { turn: 1 } },
      step(2, 1, 1, [{ type: 'text', text: 'partial D:/repo/a.txt' }]),
      end(3, 1, kind),
    ]), [])
  }
  assert.deepEqual(collectFinalReplies({ cwd: ROOT }, [
    { seq: 1, type: 'turn/start', data: { turn: 1 } },
    step(2, 1, 1, [{ type: 'text', text: 'partial D:/repo/a.txt' }]),
  ]), [], 'an open running turn is not final yet')
})

test('a committed interrupted message is excluded even when its turn later closes normally', () => {
  const events = [
    { seq: 1, type: 'turn/start', data: { turn: 1 } },
    start(2, 1, 1),
    step(3, 1, 1, [{ type: 'text', text: 'half answer D:/repo/a.txt' }], { interrupted: true }),
    end(4, 1),
  ]
  assert.deepEqual(collectFinalReplies({ cwd: ROOT }, events), [])
})

test('only append-origin assistant messages count and compaction does not erase them', () => {
  const reply = step(3, 1, 1, [{ type: 'text', text: 'answer [a](D:/repo/a.txt)' }])
  const events = [
    { seq: 1, type: 'turn/start', data: { turn: 1 } },
    start(2, 1, 1),
    reply,
    end(4, 1),
    { seq: 5, type: 'user/message', surfaceOp: { op: 'replace', startSeq: 2, endSeq: 4 }, data: { content: [] } },
  ]
  assert.deepEqual(collectFinalReplies({ cwd: ROOT }, events).map(item => item.seq), [3])
  const replaced = { ...reply, seq: 6, surfaceOp: { op: 'replace', startSeq: 2, endSeq: 4 } }
  assert.deepEqual(collectFinalReplies({ cwd: ROOT }, [events[0], events[1], replaced, events[3]]), [])
})

test('replaying workspace changes resolves each reply against its own local cwd', () => {
  const events = [
    { seq: 1, type: 'workspace-root/change', data: { cwd: 'C:\\one' } },
    { seq: 2, type: 'turn/start', data: { turn: 1 } },
    step(3, 1, 1, [{ type: 'text', text: '[a](docs/a.md)' }]),
    end(4, 1),
    { seq: 5, type: 'workspace-root/change', data: { cwd: 'C:\\two' } },
    { seq: 6, type: 'turn/start', data: { turn: 2 } },
    step(7, 2, 1, [{ type: 'text', text: '[a](docs/a.md) C:\\absolute\\a.md' }]),
    { seq: 8, type: 'workspace-root/change', data: { cwd: 'C:\\one' } },
    end(9, 2),
  ]
  const replies = collectFinalReplies({ cwd: ROOT }, events)
  assert.equal(replies[0].localCwd, 'C:\\one')
  assert.equal(replies[1].localCwd, 'C:\\two', 'a later cwd must not rewrite the reply-time directory')
  assert.deepEqual(
    extractMentionCandidates(replies[0].text, replies[0].localCwd).map(item => item.absolute),
    ['C:\\one\\docs\\a.md'],
  )
  assert.deepEqual(
    extractMentionCandidates(replies[1].text, replies[1].localCwd).map(item => item.absolute),
    ['C:\\two\\docs\\a.md', 'C:\\absolute\\a.md'],
  )
})

test('a remote execution host skips relative resolution but keeps explicit local absolute paths', () => {
  const replies = collectFinalReplies({ cwd: ROOT }, [
    { seq: 1, type: 'workspace-root/change', data: { cwd: ROOT, host: { id: 'ssh', cwd: '/remote' } } },
    { seq: 2, type: 'turn/start', data: { turn: 1 } },
    step(3, 1, 1, [{ type: 'text', text: '[rel](docs/a.md) C:\\local\\still.md file:///C:/via-url.md' }]),
    end(4, 1),
  ])
  assert.equal(replies[0].localCwd, null)
  assert.deepEqual(
    extractMentionCandidates(replies[0].text, replies[0].localCwd).map(item => item.absolute),
    ['C:\\local\\still.md', 'C:\\via-url.md'],
  )
  const missing = collectFinalReplies({}, [
    { seq: 1, type: 'turn/start', data: { turn: 1 } },
    step(2, 1, 1, [{ type: 'text', text: '[rel](docs/a.md)' }]),
    end(3, 1),
  ])
  assert.deepEqual(extractMentionCandidates(missing[0].text, missing[0].localCwd), [])
})

test('Markdown links, images, inline code paths, and visible relative paths are extracted', () => {
  const text = [
    '修改了 [a](D:/repo/src/a.ts#L1-L2) 与 `src/b.js`。',
    '链接 [readme](README.md)；命令 `Get-Content README.md` 不算。',
    '普通 src/c.ts 和 https://example.com/x/y 以及 C:\\other\\d.txt。',
    '![pic](assets/pic%20one.png) 和 `<D:/other/space file.txt>`。',
    '还可以看 ./docs/guide.md:12:4 和 ..\\shared\\note.txt。',
  ].join('\n')
  assert.deepEqual(extractMentionCandidates(text, ROOT).map(item => item.absolute), [
    'D:\\repo\\src\\a.ts',
    'D:\\repo\\src\\b.js',
    'D:\\repo\\README.md',
    'D:\\repo\\src\\c.ts',
    'C:\\other\\d.txt',
    'D:\\repo\\assets\\pic one.png',
    'D:\\other\\space file.txt',
    'D:\\repo\\docs\\guide.md',
    'D:\\shared\\note.txt',
  ])
})

test('fenced, indented, inline commands, bare filenames, URLs, and directories are not guessed', () => {
  const text = [
    '只是 README.md，不是显式路径。',
    '`node src/run.js` 和 `Get-Content src\\run.js` 是命令。',
    '```js',
    'const path = "D:/repo/in-fence.txt"; // src/fenced.ts',
    '```',
    '    D:/repo/indented.txt',
    '[web](https://example.com/a/b) [mail](mailto:a@example.com)',
    '"D:\\repo\\quoted.txt"',
  ].join('\n')
  assert.deepEqual(extractMentionCandidates(text, ROOT).map(item => item.absolute), [
    'D:\\repo\\quoted.txt',
  ])
})

test('file URLs are decoded, while UNC and remote file URLs are rejected', () => {
  const text = [
    '[one](file:///C:/Program%20Files/a.txt)',
    'file://localhost/D:/repo/two.txt',
    '[unc](file://server/share/a.txt)',
    '``\\\\server\\share\\raw.txt``',
  ].join('\n')
  assert.deepEqual(extractMentionCandidates(text, ROOT).map(item => item.absolute), [
    'C:\\Program Files\\a.txt',
    'D:\\repo\\two.txt',
  ])
})

test('reference-style links count only through a real use of a definition', () => {
  const text = [
    '已见 [说明][guide] 与 [shortcut]，另有一段未使用的定义。',
    '[guide]: docs/guide.md "Guide"',
    '[shortcut]: docs/shortcut.md',
    '[unused]: docs/unused.md',
  ].join('\n')
  assert.deepEqual(extractMentionCandidates(text, ROOT).map(item => item.absolute), [
    'D:\\repo\\docs\\guide.md', 'D:\\repo\\docs\\shortcut.md',
  ])
})

test('path normalization is lexical, case-insensitive for identity, and preserves aliases', () => {
  assert.equal(normalizeLocalCwd('relative\\dir'), null)
  assert.equal(normalizeLocalCwd('\\\\server\\share'), null)
  assert.equal(normalizeLexicalPath('D:/a/b/../c.txt'), 'D:\\a\\c.txt')
  assert.equal(fileKey('D:\\Repo\\A.txt'), fileKey('d:/repo/a.txt'))
  const alias = 'D:\\repo\\link.txt'
  assert.notEqual(fileKey(alias), fileKey('D:\\repo\\real.txt'))
})

test('ReplyFileStore verifies real files, keeps aliases, and orders by latest reply then first mention', async () => {
  const temp = await mkdtemp(path.join(os.tmpdir(), 'amp-picker-replies-'))
  try {
    const one = path.join(temp, 'one.txt')
    const two = path.join(temp, 'two.txt')
    const three = path.join(temp, 'three.txt')
    const dir = path.join(temp, 'dir')
    await writeFile(one, 'one')
    await writeFile(two, 'two')
    await writeFile(three, 'three')
    await mkdir(dir)
    const link = path.join(temp, 'alias.txt')
    let canSymlink = true
    try {
      await symlink(one, link, 'file')
    } catch {
      canSymlink = false
    }
    const root = temp.replace(/\\/gu, '/')
    let events = [
      { seq: 1, type: 'turn/start', data: { turn: 1 } },
      step(2, 1, 1, [{ type: 'text', text: `[one](${root}/one.txt) [missing](${root}/missing.txt) [dir](${root}/dir)` }]),
      end(3, 1),
      { seq: 4, type: 'turn/start', data: { turn: 2 } },
      step(5, 2, 1, [{ type: 'text', text: `[two](${root}/two.txt) [three](${root}/three.txt) [one](${root}/one.txt)` }]),
      end(6, 2),
    ]
    if (canSymlink) {
      events = events.concat([
        { seq: 7, type: 'turn/start', data: { turn: 3 } },
        step(8, 3, 1, [{ type: 'text', text: `[alias](${root}/alias.txt) [one](${root}/one.txt)` }]),
        end(9, 3),
      ])
    }
    const store = new ReplyFileStore({
      readSession: async () => ({ session: { cwd: temp }, events }),
    })
    const listed = await store.list('s')
    const names = listed.items.map(item => item.name)
    assert.equal(listed.total, listed.items.length)
    assert.ok(!names.includes('missing.txt'))
    assert.ok(!names.includes('dir'))
    // Without symlink support: latest reply puts two, three, one first.
    if (!canSymlink) assert.deepEqual(names, ['two.txt', 'three.txt', 'one.txt'])
    else assert.deepEqual(names, ['alias.txt', 'one.txt', 'two.txt', 'three.txt'])
  } finally {
    await rm(temp, { recursive: true, force: true })
  }
})

test('ReplyFileStore rechecks existence every time and supports an injected stat', async () => {
  let exists = true
  let reads = 0
  const events = [
    { seq: 1, type: 'turn/start', data: { turn: 1 } },
    step(2, 1, 1, [{ type: 'text', text: '[a](C:/outside/a.txt) [b](C:/outside/b.txt)' }]),
    end(3, 1),
  ]
  const store = new ReplyFileStore({
    readSession: async () => { reads += 1; return { session: { cwd: 'C:\\ws' }, events } },
    stat: async (value) => {
      if (!exists && value.endsWith('a.txt')) throw Object.assign(new Error('missing'), { code: 'ENOENT' })
      return { isFile: () => value.endsWith('.txt') }
    },
  })
  assert.deepEqual((await store.list('s')).items.map(item => item.absolute), ['C:\\outside\\a.txt', 'C:\\outside\\b.txt'])
  exists = false
  assert.deepEqual((await store.list('s')).items.map(item => item.absolute), ['C:\\outside\\b.txt'])
  assert.equal(reads, 2)
})

test('the incremental reply fold matches the complete collector across batches', () => {
  const events = [
    { seq: 1, type: 'turn/start', data: { turn: 1 } },
    start(2, 1, 1),
    step(3, 1, 1, [{ type: 'text', text: '[old](D:/repo/old.txt)' }, { type: 'tool-call', name: 'read' }]),
    start(4, 1, 2),
    step(5, 1, 2, [{ type: 'text', text: 'done [a](D:/repo/a.txt) [again](D:/repo/a.txt)' }]),
    end(6, 1),
    { seq: 7, type: 'workspace-root/change', data: { cwd: 'C:\\two' } },
    { seq: 8, type: 'turn/start', data: { turn: 2 } },
    start(9, 2, 1),
    step(10, 2, 1, [{ type: 'text', text: '[rel](docs/b.md)' }]),
    end(11, 2, 'max-tokens'),
    { seq: 12, type: 'turn/start', data: { turn: 3 } },
    start(13, 3, 1),
    step(14, 3, 1, [{ type: 'text', text: '[failed](D:/repo/no.txt)' }]),
    end(15, 3, 'aborted'),
    { seq: 16, type: 'turn/start', data: { turn: 4 } },
    start(17, 4, 1),
    step(18, 4, 1, [{ type: 'text', text: 'D:/repo/last.txt' }]),
    end(19, 4),
  ]
  const fold = createReplyFold({ cwd: ROOT })
  const got = []
  for (const [from, to] of [[0, 3], [3, 7], [7, 10], [10, 16], [16, 19]]) {
    const result = advanceReplyFold(fold, events.slice(from, to))
    assert.equal(result.invalid, false)
    for (const update of result.updates) {
      if (update.mentions !== null) got.push(update)
    }
  }
  const expected = collectFinalReplies({ cwd: ROOT }, events).map(reply => ({
    turn: reply.turn,
    endSeq: reply.endSeq,
    absolute: [...new Set(extractMentionCandidates(reply.text, reply.localCwd).map(item => item.absolute))],
  }))
  assert.deepEqual(got.map(item => ({
    turn: item.turn,
    endSeq: item.endSeq,
    absolute: item.mentions.map(mention => mention.absolute),
  })), expected)
})

test('touching a closed turn makes the incremental fold request a rebuild', () => {
  const fold = createReplyFold({ cwd: ROOT })
  const closed = [
    { seq: 1, type: 'turn/start', data: { turn: 1 } },
    step(2, 1, 1, [{ type: 'text', text: 'D:/repo/a.txt' }]),
    end(3, 1),
  ]
  assert.equal(advanceReplyFold(fold, closed).invalid, false)
  const changed = advanceReplyFold(fold, [{ seq: 4, type: 'turn/start', data: { turn: 1 } }])
  assert.equal(changed.invalid, true)
})

function liveSession(events, header = { cwd: ROOT }) {
  return {
    header,
    events,
    get seq() { return this.events.length },
    reads: [],
    async readEvents(from, to) {
      this.reads.push([from, to])
      return this.events.slice(from, to)
    },
  }
}

test('ReplyFileStore indexes live history incrementally and still stats every candidate', async () => {
  const events = [
    { seq: 1, type: 'turn/start', data: { turn: 1 } },
    step(2, 1, 1, [{ type: 'text', text: '[a](D:/repo/a.txt) [b](D:/repo/b.txt)' }]),
    end(3, 1),
  ]
  const session = liveSession(events)
  const files = new Set(['D:\\repo\\a.txt', 'D:\\repo\\b.txt'])
  let fullReads = 0
  let stats = 0
  const store = new ReplyFileStore({
    getLiveSession: id => id === 's1' ? session : undefined,
    readSession: async () => { fullReads += 1; return { session: session.header, events: session.events } },
    stat: async (value) => {
      stats += 1
      if (!files.has(value)) throw new Error('missing')
      return { isFile: () => true }
    },
  })
  assert.deepEqual((await store.list('s1')).items.map(item => item.name), ['a.txt', 'b.txt'])
  assert.equal(fullReads, 0)
  assert.deepEqual(session.reads, [[0, 3]])
  assert.equal(stats, 2)

  assert.deepEqual((await store.list('s1')).items.map(item => item.name), ['a.txt', 'b.txt'])
  assert.deepEqual(session.reads, [[0, 3]], 'an unchanged live Session is not read or parsed again')
  assert.equal(stats, 4, 'existence is still checked on every request')

  files.delete('D:\\repo\\a.txt')
  session.events = session.events.concat([
    { seq: 4, type: 'turn/start', data: { turn: 2 } },
    step(5, 2, 1, [{ type: 'text', text: '[c](D:/repo/c.txt) [b](D:/repo/b.txt)' }]),
    end(6, 2),
  ])
  files.add('D:\\repo\\c.txt')
  assert.deepEqual((await store.list('s1')).items.map(item => item.name), ['c.txt', 'b.txt'])
  assert.deepEqual(session.reads, [[0, 3], [3, 6]], 'only appended events are folded')
  assert.equal(fullReads, 0)
  assert.equal(stats, 7)

  files.add('D:\\repo\\a.txt')
  assert.deepEqual((await store.list('s1')).items.map(item => item.name), ['c.txt', 'b.txt', 'a.txt'])
  assert.deepEqual(session.reads, [[0, 3], [3, 6]])
})

test('an aborted live request does not corrupt the shared index update', async () => {
  const events = [
    { seq: 1, type: 'turn/start', data: { turn: 1 } },
    step(2, 1, 1, [{ type: 'text', text: 'D:/repo/a.txt' }]),
    end(3, 1),
  ]
  let release
  const gate = new Promise(resolve => { release = resolve })
  let calls = 0
  const session = liveSession(events)
  session.readEvents = async function (from, to) {
    this.reads.push([from, to])
    calls += 1
    await gate
    return this.events.slice(from, to)
  }
  const store = new ReplyFileStore({
    getLiveSession: () => session,
    readSession: async () => { throw new Error('live path should not fall back') },
    stat: async () => ({ isFile: () => true }),
  })
  const controller = new AbortController()
  const aborted = store.list('s1', { signal: controller.signal })
  const waiting = store.list('s1')
  const alsoWaiting = store.list('s1')
  controller.abort()
  await assert.rejects(aborted, error => error.name === 'AbortError')
  assert.equal(calls, 1)
  release()
  const [second, third] = await Promise.all([waiting, alsoWaiting])
  assert.deepEqual(second.items.map(item => item.name), ['a.txt'])
  assert.deepEqual(third.items.map(item => item.name), ['a.txt'])
  assert.equal(calls, 1, 'all concurrent requests share one index advance')
  assert.deepEqual(session.reads, [[0, 3]])
})

test('a replaced or rewound live Session rebuilds its candidate index', async () => {
  const first = liveSession([
    { seq: 1, type: 'turn/start', data: { turn: 1 } },
    step(2, 1, 1, [{ type: 'text', text: 'D:/repo/a.txt' }]),
    end(3, 1),
  ])
  let live = first
  const store = new ReplyFileStore({
    getLiveSession: () => live,
    readSession: async () => { throw new Error('live path should not fall back') },
    stat: async () => ({ isFile: () => true }),
  })
  await store.list('s1')
  assert.deepEqual(first.reads, [[0, 3]])

  const second = liveSession([
    { seq: 1, type: 'turn/start', data: { turn: 1 } },
    step(2, 1, 1, [{ type: 'text', text: 'D:/repo/b.txt' }]),
    end(3, 1),
  ])
  live = second
  assert.deepEqual((await store.list('s1')).items.map(item => item.name), ['b.txt'])
  assert.deepEqual(second.reads, [[0, 3]], 'a new Session object starts from zero')

  second.events = [
    { seq: 1, type: 'turn/start', data: { turn: 1 } },
    step(2, 1, 1, [{ type: 'text', text: 'D:/repo/c.txt' }]),
  ]
  assert.deepEqual((await store.list('s1')).items, [], 'the unfinished rewound turn is not final yet')
  assert.deepEqual(second.reads, [[0, 3], [0, 2]], 'a rewound sequence rebuilds the index')
  second.events = second.events.concat([end(3, 1)])
  assert.deepEqual((await store.list('s1')).items.map(item => item.name), ['c.txt'])
  assert.deepEqual(second.reads, [[0, 3], [0, 2], [2, 3]])
})
