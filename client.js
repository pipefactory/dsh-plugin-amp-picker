// The module factory id MUST equal package.json's name. DSH matches this id
// against the package name it mounts; a mismatch silently drops the client half.
window.__ModuleLoader__.load({
  id: '@pipefactory/dsh-plugin-amp-picker',
  factory(require) {
    const React = require('react')
    const h = React.createElement

    const NS = 'amp-picker'
    const ROUTE = '/api/amp-picker.list'
    const REPLY_ROUTE = '/api/amp-picker.replies'
    const DISPLAY_LIMIT = 500
    const DIRECTORY_MEMORY_PREFIX = 'dsh.amp-picker.last-directory.v1:'
    const DIRECTORY_MEMORY_VERSION = 1
    const LOAD_DELAY_MS = 80
    const MAX_HEIGHT = 400
    const TOP_MARGIN = 84
    const MAX_LOCAL_CACHE = 64
    const MAX_REPLY_CACHE = 8
    const NAME_PREVIEW_LIMIT = 48
    const MODES = Object.freeze(['all', 'directories', 'files'])

    const zh = {
      'aria.listbox': '文件和文件夹',
      'aria.listbox.directories': '文件夹',
      'aria.listbox.files': '文件',
      'aria.listbox.replyFiles': '最终回复中提及的文件',
      'aria.crumbs': '当前文件夹路径',
      'aria.drill': '进入文件夹',
      'aria.loading': '正在读取文件夹',
      'aria.loadingReplies': '正在读取回复文件',
      'aria.matched': '名称包含关键词',
      'aria.matchedPath': '路径包含关键词',
      'aria.waitingInsert': '等待压缩结束后插入 {name}',
      'announce.item': '{name}，第 {index} 项，共 {total} 项',
      'announce.itemMatched': '{name}，名称包含关键词，第 {index} 项，共 {total} 项',
      'announce.ranking': '正在调整顺序…',
      'announce.mode': '显示模式：{mode}',
      'announce.space': '空间：{space}',
      'crumb.workspace': '工作区',
      'drill.hint': '下钻',
      'legend': 'Tab / → 下钻 · ← 返回 · Enter 选择 · Esc 关闭',
      'legend.replyFiles': 'Enter 选择 · Esc 关闭',
      'legend.replyRetry': 'Enter 重试 · Esc 关闭',
      'legend.waiting': '压缩结束后插入 · Esc 取消',
      'space.workspace': '工作区',
      'space.replyFiles': '回复文件',
      'space.compact': '{space} · {key}',
      'space.display': '空间：{space} · {key} 切换',
      'space.aria': '当前空间：{space}；按 {key} 切换空间',
      'mode.all': '目录+文件',
      'mode.directories': '仅目录',
      'mode.files': '仅文件',
      'mode.compact': '{mode} · {key}',
      'mode.display': '模式：{mode} · {key} 切换',
      'mode.aria': '显示模式：{mode}；按 {key} 切换',
      'loading': '正在读取文件夹…',
      'loading.replies': '正在读取回复文件…',
      'empty.replyFiles': '最终回复里还没有可引用的本地文件',
      'empty.dir': '此文件夹为空',
      'empty.noDirs': '此文件夹中没有子文件夹',
      'empty.noFiles': '此文件夹中没有文件',
      'symlink': '符号链接',
      'footer.total': '共 {total} 项 · 仅显示前 {limit} 项 · 输入关键词时命中项优先',
      'footer.reordering': '正在调整顺序…',
      'footer.match': '命中 {match} 项 · 共 {total} 项 · 名称包含「{query}」',
      'footer.matchCapped': '命中 {match} 项 · 共 {total} 项 · 命中优先，仅显示前 {limit} 项 · 名称包含「{query}」',
      'footer.noMatch': '命中 0 项 · 共 {total} 项 · 保持普通顺序 · 名称都不包含「{query}」',
      'footer.noMatchCapped': '命中 0 项 · 共 {total} 项 · 保持普通顺序，仅显示前 {limit} 项 · 名称都不包含「{query}」',
      'footer.waitingPick': '压缩结束后插入「{name}」',
      'footer.reply.total': '共 {total} 个文件 · 仅显示最近 {limit} 个 · 输入关键词时命中优先',
      'footer.reply.match': '命中 {match} 个 · 共 {total} 个 · 路径包含「{query}」',
      'footer.reply.matchCapped': '命中 {match} 个 · 共 {total} 个 · 命中优先，仅显示前 {limit} 个 · 路径包含「{query}」',
      'footer.reply.noMatch': '命中 0 个 · 共 {total} 个 · 按最近回复排序 · 路径都不包含「{query}」',
      'footer.reply.noMatchCapped': '命中 0 个 · 共 {total} 个 · 按最近回复排序，仅显示最近 {limit} 个 · 路径都不包含「{query}」',
      'footer.reply.checking': '正在后台校验…',
      'action.retry': '重试',
      'notice.insertFailed': '未能插入引用，请重新选择',
      'error.NOT_FOUND': '此文件夹已不存在',
      'error.NOT_DIRECTORY': '此路径不是文件夹',
      'error.ACCESS_DENIED': '无法读取此文件夹（没有访问权限）',
      'error.WORKSPACE_UNAVAILABLE': '当前工作区不可用',
      'error.REMOTE_WORKSPACE_UNSUPPORTED': '当前会话使用非本机工作区，暂不支持',
      'error.SYMLINK_NOT_ALLOWED': '不进入符号链接或 junction',
      'error.READ_FAILED': '无法读取此文件夹',
      'error.replyReadFailed': '无法读取本会话的回复文件，请重试',
      'error.replyStale': '校验失败，显示上次结果',
    }

    const en = {
      'aria.listbox': 'Files and folders',
      'aria.listbox.directories': 'Folders',
      'aria.listbox.files': 'Files',
      'aria.listbox.replyFiles': 'Files mentioned in final replies',
      'aria.crumbs': 'Current folder path',
      'aria.drill': 'Open folder',
      'aria.loading': 'Reading folder',
      'aria.loadingReplies': 'Reading reply files',
      'aria.matched': 'name contains the keyword',
      'aria.matchedPath': 'path contains the keyword',
      'aria.waitingInsert': 'Waiting to insert {name} after compaction',
      'announce.item': '{name}, item {index} of {total}',
      'announce.itemMatched': '{name}, name contains the keyword, item {index} of {total}',
      'announce.ranking': 'Reordering…',
      'announce.mode': 'Display mode: {mode}',
      'announce.space': 'Space: {space}',
      'crumb.workspace': 'Workspace',
      'drill.hint': 'open',
      'legend': 'Tab / → open · ← back · Enter select · Esc close',
      'legend.replyFiles': 'Enter select · Esc close',
      'legend.replyRetry': 'Enter retry · Esc close',
      'legend.waiting': 'Insert after compaction · Esc cancel',
      'space.workspace': 'Workspace',
      'space.replyFiles': 'Reply files',
      'space.compact': '{space} · {key}',
      'space.display': 'Space: {space} · {key} to switch',
      'space.aria': 'Current space: {space}; press {key} to switch space',
      'mode.all': 'Folders + files',
      'mode.directories': 'Folders only',
      'mode.files': 'Files only',
      'mode.compact': '{mode} · {key}',
      'mode.display': 'Mode: {mode} · {key} to switch',
      'mode.aria': 'Display mode: {mode}; press {key} to switch',
      'loading': 'Reading folder…',
      'loading.replies': 'Reading reply files…',
      'empty.replyFiles': 'No local files have been mentioned in final replies yet',
      'empty.dir': 'This folder is empty',
      'empty.noDirs': 'This folder has no subfolders',
      'empty.noFiles': 'This folder has no files',
      'symlink': 'Symbolic link',
      'footer.total': '{total} items · showing the first {limit}; matching items are prioritized when you type a keyword',
      'footer.reordering': 'Reordering…',
      'footer.match': '{match} matches · {total} items · name contains “{query}”',
      'footer.matchCapped': '{match} matches · {total} items · matches first, showing the first {limit} · name contains “{query}”',
      'footer.noMatch': '0 matches · {total} items · original order · no name contains “{query}”',
      'footer.noMatchCapped': '0 matches · {total} items · original order, showing the first {limit} · no name contains “{query}”',
      'footer.waitingPick': 'Will insert “{name}” after compaction',
      'footer.reply.total': '{total} files · showing the {limit} most recent; matching files are prioritized when you type a keyword',
      'footer.reply.match': '{match} matches · {total} files · path contains “{query}”',
      'footer.reply.matchCapped': '{match} matches · {total} files · matches first, showing the first {limit} · path contains “{query}”',
      'footer.reply.noMatch': '0 matches · {total} files · ordered by recent replies · no path contains “{query}”',
      'footer.reply.noMatchCapped': '0 matches · {total} files · ordered by recent replies, showing the {limit} most recent · no path contains “{query}”',
      'footer.reply.checking': 'Checking in the background…',
      'action.retry': 'Retry',
      'notice.insertFailed': 'Could not insert the reference. Choose it again.',
      'error.NOT_FOUND': 'This folder no longer exists',
      'error.NOT_DIRECTORY': 'This path is not a folder',
      'error.ACCESS_DENIED': 'This folder cannot be read (permission denied)',
      'error.WORKSPACE_UNAVAILABLE': 'The current workspace is unavailable',
      'error.REMOTE_WORKSPACE_UNSUPPORTED': 'This session uses a non-local workspace, which is not supported yet',
      'error.SYMLINK_NOT_ALLOWED': 'Symbolic links and junctions are not entered',
      'error.READ_FAILED': 'This folder could not be read',
      'error.replyReadFailed': 'Reply files for this session could not be read. Try again.',
      'error.replyStale': 'Could not verify the files; showing the last result',
    }

    /* ------------------------------------------------------------------ */
    /* Pure helpers (also exercised by the Node tests through __test)      */
    /* ------------------------------------------------------------------ */

    function foldKeyword(value) {
      if (typeof value !== 'string') return ''
      let folded = ''
      for (const character of value) folded += character.toLowerCase()
      return folded
    }

    function matchRanges(name, query) {
      if (typeof name !== 'string' || typeof query !== 'string' || query === '') return []
      const needle = foldKeyword(query)
      if (needle === '') return []

      const boundaries = []
      let folded = ''
      let offset = 0
      for (const character of name) {
        const lower = character.toLowerCase()
        for (let index = 0; index < lower.length; index += 1) {
          boundaries.push({ start: offset, end: offset + character.length })
        }
        folded += lower
        offset += character.length
      }

      const ranges = []
      let cursor = 0
      while (cursor + needle.length <= folded.length) {
        const found = folded.indexOf(needle, cursor)
        if (found === -1) break
        const start = boundaries[found].start
        const end = boundaries[found + needle.length - 1].end
        const previous = ranges[ranges.length - 1]
        if (previous !== undefined && start <= previous.end) previous.end = Math.max(previous.end, end)
        else ranges.push({ start, end })
        cursor = found + needle.length
      }
      return ranges
    }

    function foldPathKeyword(value) {
      if (typeof value !== 'string') return ''
      let folded = ''
      for (const character of value) {
        folded += character.toLowerCase().replace(/\//gu, '\\')
      }
      return folded
    }

    /**
     * Path matching keeps the same literal semantics as name matching, while
     * treating both Windows separators as equivalent. Ranges still index the
     * original display text so directory hits can be marked in place.
     */
    function matchPathRanges(displayPath, query) {
      if (typeof displayPath !== 'string' || typeof query !== 'string' || query === '') return []
      const needle = foldPathKeyword(query)
      if (needle === '') return []
      const boundaries = []
      let folded = ''
      let offset = 0
      for (const character of displayPath) {
        const normalized = character.toLowerCase().replace(/\//gu, '\\')
        for (let index = 0; index < normalized.length; index += 1) {
          boundaries.push({ start: offset, end: offset + character.length })
        }
        folded += normalized
        offset += character.length
      }
      const ranges = []
      let cursor = 0
      while (cursor + needle.length <= folded.length) {
        const found = folded.indexOf(needle, cursor)
        if (found === -1) break
        const start = boundaries[found].start
        const end = boundaries[found + needle.length - 1].end
        const previous = ranges[ranges.length - 1]
        if (previous !== undefined && start <= previous.end) previous.end = Math.max(previous.end, end)
        else ranges.push({ start, end })
        cursor = found + needle.length
      }
      return ranges
    }

    function replyDisplayPath(absolute, rootPath) {
      if (typeof absolute !== 'string') return ''
      if (typeof rootPath !== 'string' || rootPath === '') return absolute
      const root = rootPath.replace(/\//gu, '\\').replace(/\\+$/gu, '')
      if (root === '') return absolute
      if (absolute.length > root.length && absolute.slice(0, root.length).toLowerCase() === root.toLowerCase()
        && (absolute[root.length] === '\\' || absolute[root.length] === '/')) {
        return absolute.slice(root.length + 1)
      }
      return absolute
    }

    /**
     * Reply files are already ordered by recency. Search only partitions hits
     * from misses; each partition keeps that order (no prefix-hit preference).
     */
    function rankReplyEntries(entries, query = '', limit = DISPLAY_LIMIT) {
      const list = Array.isArray(entries) ? entries : []
      if (typeof query !== 'string' || query === '') {
        return { items: list.slice(0, limit), total: list.length, matchTotal: list.length }
      }
      const matched = []
      const unmatched = []
      for (const entry of list) {
        if (matchPathRanges(entry.displayPath, query).length > 0) matched.push(entry)
        else unmatched.push(entry)
      }
      return {
        items: matched.concat(unmatched).slice(0, limit),
        total: list.length,
        matchTotal: matched.length,
      }
    }

    function nameParts(name, ranges) {
      if (!Array.isArray(ranges) || ranges.length === 0) {
        return [{ text: name, matched: false, ellipsis: false }]
      }
      const parts = []
      let cursor = 0
      for (const range of ranges) {
        if (range.start > cursor) {
          parts.push({ text: name.slice(cursor, range.start), matched: false, ellipsis: false })
        }
        if (range.end > range.start) {
          parts.push({ text: name.slice(range.start, range.end), matched: true, ellipsis: false })
        }
        cursor = Math.max(cursor, range.end)
      }
      if (cursor < name.length) {
        parts.push({ text: name.slice(cursor), matched: false, ellipsis: false })
      }
      return parts
    }

    /**
     * Keep matched names compact while guaranteeing that the first hit stays
     * visible. Other complete hits inside the window remain highlighted;
     * partial occurrences at a cut are excluded rather than split.
     */
    function previewNameParts(name, ranges, limit = NAME_PREVIEW_LIMIT) {
      if (!Array.isArray(ranges) || ranges.length === 0) return nameParts(name, [])
      const characters = Array.from(name)
      if (characters.length <= limit) return nameParts(name, ranges)

      const starts = []
      let offset = 0
      for (const character of name) {
        starts.push(offset)
        offset += character.length
      }
      starts.push(offset)
      const boundaries = new Map(starts.map((value, index) => [value, index]))
      const first = ranges[0]
      const firstStart = boundaries.get(first.start)
      const firstEnd = boundaries.get(first.end)
      if (firstStart === undefined || firstEnd === undefined) return nameParts(name, ranges)

      let startIndex
      let endIndex
      const matchLength = firstEnd - firstStart
      if (matchLength >= limit) {
        startIndex = firstStart
        endIndex = firstEnd
      } else {
        const budget = limit - matchLength
        const before = Math.floor(budget / 2)
        startIndex = Math.max(0, firstStart - before)
        endIndex = Math.min(characters.length, firstEnd + budget - (firstStart - startIndex))
        const used = endIndex - startIndex
        if (used < limit) {
          if (startIndex === 0) endIndex = Math.min(characters.length, endIndex + limit - used)
          else if (endIndex === characters.length) startIndex = Math.max(0, startIndex - (limit - used))
        }
      }

      let startOffset = starts[startIndex]
      let endOffset = starts[endIndex]
      for (const range of ranges) {
        if (range.start < startOffset && range.end > startOffset) startOffset = range.end
        if (range.start < endOffset && range.end > endOffset) endOffset = range.start
      }
      if (endOffset <= startOffset) {
        startOffset = first.start
        endOffset = first.end
      }

      const visibleRanges = ranges
        .filter(range => range.start >= startOffset && range.end <= endOffset)
        .map(range => ({ start: range.start - startOffset, end: range.end - startOffset }))
      const parts = []
      if (startOffset > 0) parts.push({ text: '…', matched: false, ellipsis: true })
      parts.push(...nameParts(name.slice(startOffset, endOffset), visibleRanges))
      if (endOffset < name.length) parts.push({ text: '…', matched: false, ellipsis: true })
      return parts
    }

    function itemView(state, item, active, stats = listingStats(state)) {
      state = activeView(state)
      const evidenceReady = state.status === 'ready' && state.ranking !== true
        && typeof state.query === 'string' && state.query !== ''
      const hasMatches = evidenceReady && stats.matchTotal > 0
      const replyFiles = state.space === 'reply-files'
      const displayText = replyFiles ? item.displayPath : item.name
      const ranges = evidenceReady
        ? (replyFiles ? matchPathRanges(displayText, state.query) : matchRanges(displayText, state.query))
        : []
      const matched = ranges.length > 0
      const parts = matched
        ? previewNameParts(displayText, ranges)
        : (replyFiles ? previewReplyPathParts(displayText) : nameParts(displayText, []))
      if (!replyFiles && item.kind === 'directory') parts.push({ text: '/', matched: false, ellipsis: false })
      const classes = ['amp-picker-item']
      if (active) classes.push('amp-picker-item-active')
      if (state.ranking) classes.push('amp-picker-item-pending')
      if (matched) classes.push('amp-picker-item-matched')
      else if (hasMatches && !active) classes.push('amp-picker-item-unmatched')
      return { ranges, matched, dimmed: hasMatches && !matched && !active, parts, className: classes.join(' ') }
    }

    /** Without a hit, reply rows keep the filename tail readable. */
    function previewReplyPathParts(displayPath, limit = NAME_PREVIEW_LIMIT) {
      const characters = Array.from(displayPath)
      if (characters.length <= limit) return nameParts(displayPath, [])
      const tail = characters.slice(-limit).join('')
      return [{ text: '…', matched: false, ellipsis: true }, ...nameParts(tail, [])]
    }

    function compareNames(a, b) {
      const folded = a.toLocaleLowerCase().localeCompare(b.toLocaleLowerCase(), undefined, {
        numeric: true,
        sensitivity: 'base',
      })
      return folded !== 0 ? folded : a < b ? -1 : a > b ? 1 : 0
    }

    function compareEntries(a, b) {
      if (a.kind !== b.kind) return a.kind === 'directory' ? -1 : 1
      return compareNames(a.name, b.name)
    }

    function nextMode(mode) {
      const index = MODES.indexOf(mode)
      return MODES[(index === -1 ? 0 : index + 1) % MODES.length]
    }

    function rankEntries(entries, query = '', limit = DISPLAY_LIMIT) {
      const raw = typeof query === 'string' ? query : ''
      const needle = foldKeyword(raw)
      if (needle === '') {
        return { items: entries.slice(0, limit), total: entries.length, matchTotal: entries.length }
      }
      const ranked = entries.map(entry => {
        const lower = foldKeyword(entry.name)
        const matched = lower.includes(needle)
        return { entry, matched, prefix: matched && lower.startsWith(needle) ? 0 : 1 }
      })
      ranked.sort((a, b) => {
        if (a.matched !== b.matched) return a.matched ? -1 : 1
        if (a.entry.kind !== b.entry.kind) return a.entry.kind === 'directory' ? -1 : 1
        if (a.matched && a.prefix !== b.prefix) return a.prefix - b.prefix
        return compareNames(a.entry.name, b.entry.name)
      })
      return {
        items: ranked.slice(0, limit).map(match => match.entry),
        total: entries.length,
        matchTotal: ranked.reduce((count, item) => count + (item.matched ? 1 : 0), 0),
      }
    }

    /**
     * Extract the single & token ending at a collapsed caret. `&&` is never an
     * active token. A caret before trailing non-whitespace text is not at the
     * end of its token and therefore does not qualify.
     */
    function parseAmpToken(detectText, caret) {
      if (typeof detectText !== 'string' || typeof caret !== 'number' || caret < 1 || caret > detectText.length) return null
      if (caret < detectText.length && !/\s/u.test(detectText[caret])) return null
      let start = caret - 1
      while (start > 0 && !/\s/u.test(detectText[start - 1])) start -= 1
      const text = detectText.slice(start, caret)
      if (!text.startsWith('&') || text.startsWith('&&') || /\s/u.test(text)) return null
      return { start, query: text.slice(1), text }
    }

    /** Conservative Markdown context check for inline code spans and fences. */
    function isInsideCode(text) {
      if (typeof text !== 'string' || text === '') return false
      let fence = null
      let inlineDelim = null
      for (const line of text.split('\n')) {
        const marker = /^ {0,3}(`{3,}|~{3,})/.exec(line)
        if (marker !== null) {
          const run = marker[1]
          if (fence === null) {
            fence = { char: run[0], length: run.length }
            continue
          }
          if (run[0] === fence.char && run.length >= fence.length) {
            fence = null
            continue
          }
        }
        if (fence !== null) continue
        if (line.trim() === '') {
          inlineDelim = null
          continue
        }
        for (let index = 0; index < line.length;) {
          if (line[index] === '\\') {
            index += 2
            continue
          }
          if (line[index] !== '`') {
            index += 1
            continue
          }
          let end = index
          while (end < line.length && line[end] === '`') end += 1
          const length = end - index
          if (inlineDelim === null) inlineDelim = length
          else if (inlineDelim === length) inlineDelim = null
          index = end
        }
      }
      return fence !== null || inlineDelim !== null
    }

    /** The same @path / @"path with spaces" spelling used by native references. */
    function formatMention(absolute, kind) {
      if (typeof absolute !== 'string' || absolute === '') return null
      const pathText = kind === 'directory' ? `${absolute.replace(/[\\/]+$/u, '')}/` : absolute
      if (/[\u0000-\u001f\u007f-\u009f"]/u.test(pathText)) return null
      return /\s/u.test(pathText) ? `@"${pathText}"` : `@${pathText}`
    }

    function referenceFor(item) {
      if (item === null || typeof item !== 'object') return null
      const mention = formatMention(item.absolute, item.kind)
      if (mention === null) return null
      return {
        source: 'reference',
        ref: mention,
        label: item.kind === 'directory' ? `${item.name}/` : item.name,
        appearance: item.kind === 'directory' ? 'folder' : 'file',
        clipboardText: mention,
      }
    }

    function samePath(a, b) {
      if (typeof a !== 'string' || typeof b !== 'string') return false
      const normalize = value => value.replace(/\//g, '\\').replace(/\\+$/u, '').toLocaleLowerCase()
      return normalize(a) === normalize(b)
    }

    /** A lexical, trailing-slash-free spelling of an absolute Windows path. */
    function normalizeLocalPath(value) {
      if (typeof value !== 'string' || value === '' || value.includes('\0')) return null
      const normalized = value.replace(/\//g, '\\').replace(/\\+$/u, '')
      const absolute = /^[A-Za-z]:(?:\\|$)/u.test(normalized)
        || /^\\\\[^\\]+\\[^\\]+/u.test(normalized)
      return absolute ? normalized : null
    }

    function folderSegmentsInRoot(root, directory) {
      const rootPath = normalizeLocalPath(root)
      const directoryPath = normalizeLocalPath(directory)
      if (rootPath === null || directoryPath === null) return null
      if (samePath(rootPath, directoryPath)) return []
      const prefix = rootPath.endsWith('\\') ? rootPath : `${rootPath}\\`
      if (!directoryPath.toLocaleLowerCase().startsWith(prefix.toLocaleLowerCase())) return null
      const rest = directoryPath.slice(prefix.length)
      if (rest === '') return []
      const segments = rest.split('\\')
      if (segments.some(segment => segment === '' || segment === '.' || segment === '..')) return null
      return segments
    }

    function parentLocalDirectory(value) {
      const normalized = normalizeLocalPath(value)
      if (normalized === null) return null
      if (/^[A-Za-z]:\\/u.test(normalized)) {
        const index = normalized.lastIndexOf('\\')
        if (index < 2) return null
        return index === 2 ? `${normalized.slice(0, 2)}\\` : normalized.slice(0, index)
      }
      if (!normalized.startsWith('\\\\')) return null
      const parts = normalized.slice(2).split('\\')
      if (parts.length < 3) return null
      return normalized.slice(0, normalized.lastIndexOf('\\'))
    }

    function localPathAtDepth(root, segments, depth) {
      const base = normalizeLocalPath(root)
      if (base === null || !Array.isArray(segments) || !Number.isInteger(depth)
        || depth < 0 || depth > segments.length) return null
      if (depth === 0) return base
      return `${base}\\${segments.slice(0, depth).join('\\')}`
    }

    function normalizeDirectoryMemory(value, sessionId) {
      if (value === null || typeof value !== 'object' || Array.isArray(value)
        || value.version !== DIRECTORY_MEMORY_VERSION || value.sessionId !== sessionId
        || typeof value.workspaceRoot !== 'string' || typeof value.directoryAbs !== 'string'
        || !Array.isArray(value.segments) || value.segments.length > 256) return null
      if (value.segments.some(segment => typeof segment !== 'string' || segment === ''
        || segment === '.' || segment === '..' || /[\\/]/u.test(segment))) return null
      const relative = folderSegmentsInRoot(value.workspaceRoot, value.directoryAbs)
      if (relative === null || relative.length !== value.segments.length) return null
      if (!relative.every((segment, index) => segment.toLocaleLowerCase() === value.segments[index].toLocaleLowerCase())) {
        return null
      }
      return {
        version: DIRECTORY_MEMORY_VERSION,
        sessionId,
        workspaceRoot: value.workspaceRoot,
        directoryAbs: value.directoryAbs,
        segments: [...value.segments],
      }
    }

    /** Index of an entry by path; -1 means the restore target is not visible. */
    function indexOfPath(items, absolute) {
      if (!Array.isArray(items) || typeof absolute !== 'string' || absolute === '') return -1
      return items.findIndex(item => item !== null && typeof item === 'object' && samePath(item.absolute, absolute))
    }

    /**
     * Returning to a destination level highlights the child on the path that
     * was just left. Depth zero is the workspace directory itself, so its
     * child is the first directory below the workspace.
     */
    function upwardFocus(directories, destinationDepth) {
      if (!Array.isArray(directories) || !Number.isInteger(destinationDepth) || destinationDepth < 0) return null
      const target = directories[destinationDepth + 1]
      return typeof target === 'string' && target !== '' ? target : null
    }

    function listingStats(state) {
      state = activeView(state)
      if (state.status !== 'ready') return { items: [], total: 0, matchTotal: 0 }
      if (state.space === 'reply-files') {
        const ranked = rankReplyEntries(state.items, state.query, DISPLAY_LIMIT)
        return { items: ranked.items, total: ranked.total, matchTotal: ranked.matchTotal }
      }
      if (!state.complete) {
        return {
          items: state.items,
          total: Number.isFinite(state.modeTotal) ? state.modeTotal : state.items.length,
          matchTotal: Number.isFinite(state.matchTotal) ? state.matchTotal : state.items.length,
        }
      }
      const ranked = rankEntries(state.items, state.query, DISPLAY_LIMIT)
      return { items: ranked.items, total: state.items.length, matchTotal: ranked.matchTotal }
    }

    function footerNotice(state) {
      state = activeView(state)
      if (state.status !== 'ready') return null
      if (typeof state.pendingPick === 'string' && state.pendingPick !== '') {
        return { key: 'footer.waitingPick', params: { name: state.pendingPick } }
      }
      if (typeof state.notice === 'string' && state.notice !== '') {
        return { key: state.notice, params: {} }
      }
      const query = typeof state.query === 'string' ? state.query : ''
      if (state.ranking) return query === '' ? null : { key: 'footer.reordering', params: {} }

      const stats = listingStats(state)
      const total = Number.isFinite(state.modeTotal) ? state.modeTotal : stats.total
      const capped = state.capped === true
      if (state.space === 'reply-files') {
        if (query === '') {
          return capped
            ? { key: 'footer.reply.total', params: { total: total.toLocaleString(), limit: DISPLAY_LIMIT } }
            : null
        }
        const params = {
          query,
          match: stats.matchTotal.toLocaleString(),
          total: total.toLocaleString(),
          limit: DISPLAY_LIMIT,
        }
        if (stats.matchTotal === 0) {
          return { key: capped ? 'footer.reply.noMatchCapped' : 'footer.reply.noMatch', params }
        }
        return { key: capped ? 'footer.reply.matchCapped' : 'footer.reply.match', params }
      }
      if (query === '') {
        return capped
          ? { key: 'footer.total', params: { total: total.toLocaleString(), limit: DISPLAY_LIMIT } }
          : null
      }

      const params = {
        query,
        match: stats.matchTotal.toLocaleString(),
        total: total.toLocaleString(),
        limit: DISPLAY_LIMIT,
      }
      if (stats.matchTotal === 0) {
        return { key: capped ? 'footer.noMatchCapped' : 'footer.noMatch', params }
      }
      return { key: capped ? 'footer.matchCapped' : 'footer.match', params }
    }

    function visibleFor(state) {
      return listingStats(state).items
    }

    /** A keyword never empties the list; only the folder or mode can have no candidates. */
    function emptyKeyFor(state) {
      state = activeView(state)
      if (state.space === 'reply-files') return 'empty.replyFiles'
      const stats = listingStats(state)
      const eligibleTotal = stats.total
      if (eligibleTotal === 0) {
        if (state.directoryTotal === 0) return 'empty.dir'
        if (state.mode === 'directories') return 'empty.noDirs'
        if (state.mode === 'files') return 'empty.noFiles'
      }
      return 'empty.dir'
    }

    function errorKey(code, replyFiles = false) {
      if (replyFiles) return 'error.replyReadFailed'
      const known = code === 'NOT_FOUND' || code === 'NOT_DIRECTORY' || code === 'ACCESS_DENIED'
        || code === 'WORKSPACE_UNAVAILABLE' || code === 'REMOTE_WORKSPACE_UNSUPPORTED'
        || code === 'SYMLINK_NOT_ALLOWED'
      return known ? `error.${code}` : 'error.READ_FAILED'
    }

    /**
     * Plain navigation keys after the controller has excluded Ctrl/Alt/Meta.
     * Plain Tab and ArrowRight drill and are swallowed even when they cannot
     * drill; Shift+Tab keeps the previous close behavior and Shift+ArrowRight
     * synchronizes the selection.
     */
    function keyCommand(event) {
      if (event === null || typeof event !== 'object') return null
      switch (event.key) {
        case 'ArrowUp':
          return event.shiftKey === true ? 'sync' : 'up'
        case 'ArrowDown':
          return event.shiftKey === true ? 'sync' : 'down'
        case 'ArrowRight':
          return event.shiftKey === true ? 'sync' : 'drill'
        case 'ArrowLeft':
          return event.shiftKey === true ? 'sync' : 'back'
        case 'Enter':
          return event.shiftKey === true ? 'sync' : 'pick'
        case 'Escape':
          return 'close'
        case 'Tab':
          return event.shiftKey === true ? 'close-passive' : 'drill'
        case 'Home':
        case 'End':
        case 'PageUp':
        case 'PageDown':
        case 'Delete':
        case 'Backspace':
          return 'sync'
        default:
          return null
      }
    }

    /**
     * The reply-files list refreshes on a newly committed, normally closed
     * Turn. Streaming text/thinking chunks and failed or cancelled turns never
     * trigger a Host read.
     */
    function hasEligibleTurnEnd(windowSnapshot) {
      const change = windowSnapshot?.change
      if (change?.kind !== 'append' || !Array.isArray(change.entries)) return false
      return change.entries.some(entry => entry?.type === 'event'
        && entry.event?.type === 'turn/end'
        && (entry.event.data?.reason?.kind === 'completed' || entry.event.data?.reason?.kind === 'max-tokens'))
    }

    function normalizeListing(payload) {
      if (payload === null || typeof payload !== 'object' || payload.ok !== true || !Array.isArray(payload.items)) {
        throw Object.assign(new Error('invalid listing response'), { code: 'READ_FAILED' })
      }
      if (payload.mode !== undefined && !MODES.includes(payload.mode)) {
        throw Object.assign(new Error('invalid listing mode'), { code: 'READ_FAILED' })
      }
      const items = payload.items
        .filter(item => item && typeof item.absolute === 'string' && typeof item.name === 'string'
          && (item.kind === 'file' || item.kind === 'directory'))
        .slice(0, DISPLAY_LIMIT)
        .map(item => ({
          name: item.name,
          kind: item.kind,
          symlink: item.symlink === true,
          drillable: item.drillable === true,
          absolute: item.absolute,
        }))
      const directoryTotal = Number.isFinite(payload.directoryTotal) ? payload.directoryTotal : items.length
      const mode = payload.mode === undefined ? 'all' : payload.mode
      const modeTotal = Number.isFinite(payload.modeTotal)
        ? payload.modeTotal
        : (mode === 'all' ? directoryTotal : items.length)
      const complete = payload.complete === true
      return {
        mode,
        directory: typeof payload.directory === 'string' ? payload.directory : '',
        rootPath: typeof payload.rootPath === 'string' ? payload.rootPath : '',
        rootName: typeof payload.rootName === 'string' ? payload.rootName : '',
        segments: Array.isArray(payload.segments) ? payload.segments.filter(value => typeof value === 'string') : [],
        items,
        complete,
        capped: !complete,
        directoryTotal,
        modeTotal,
        matchTotal: Number.isFinite(payload.matchTotal) ? payload.matchTotal : items.length,
        fetchedAt: Number.isFinite(payload.fetchedAt) ? payload.fetchedAt : Date.now(),
      }
    }

    function normalizeReplyListing(payload) {
      if (payload === null || typeof payload !== 'object' || payload.ok !== true || !Array.isArray(payload.items)) {
        throw Object.assign(new Error('invalid reply listing response'), { code: 'READ_FAILED' })
      }
      const rootPath = typeof payload.rootPath === 'string' ? payload.rootPath : ''
      const seen = new Set()
      const items = []
      for (const raw of payload.items) {
        if (raw === null || typeof raw !== 'object'
          || typeof raw.absolute !== 'string' || raw.absolute === ''
          || typeof raw.name !== 'string' || raw.name === '') continue
        const key = raw.absolute.replace(/\//gu, '\\').toLowerCase()
        if (seen.has(key)) continue
        seen.add(key)
        items.push({
          name: raw.name,
          kind: 'file',
          absolute: raw.absolute,
          displayPath: replyDisplayPath(raw.absolute, rootPath),
          drillable: false,
          symlink: false,
        })
      }
      return {
        rootPath,
        items,
        total: Number.isFinite(payload.total) ? payload.total : items.length,
      }
    }

    /**
     * SWR cache lives beside the controller so reopening & or returning to a
     * visited directory paints before the fresh disk read finishes.
     */
    const localCache = new Map()
    function cacheKey(sessionId, segments, mode = 'all') {
      return `${sessionId}\0${mode}\0${segments.join('\0')}`
    }
    function cacheGet(key) {
      const item = localCache.get(key)
      if (item === undefined) return undefined
      localCache.delete(key)
      localCache.set(key, item)
      return item
    }
    function cacheSet(key, value) {
      if (localCache.has(key)) localCache.delete(key)
      localCache.set(key, value)
      while (localCache.size > MAX_LOCAL_CACHE) {
        const oldest = localCache.keys().next().value
        if (oldest === undefined) break
        localCache.delete(oldest)
      }
    }
    function clearSessionCache(sessionId) {
      for (const key of [...localCache.keys()]) {
        if (key.startsWith(`${sessionId}\0`)) localCache.delete(key)
      }
    }

    /**
     * Reply listings stay in this page's memory only. They survive closing the
     * picker and parking the reply space, but never cross a workspace change.
     */
    const replyCache = new Map()
    function replyCacheGet(sessionId, workspaceRoot) {
      const entry = replyCache.get(sessionId)
      if (entry === undefined) return undefined
      if (entry.rootPath !== '' && typeof workspaceRoot === 'string' && workspaceRoot !== ''
        && !samePath(entry.rootPath, workspaceRoot)) {
        replyCache.delete(sessionId)
        return undefined
      }
      replyCache.delete(sessionId)
      replyCache.set(sessionId, entry)
      return entry
    }
    function replyCacheSetSuccess(sessionId, listing) {
      replyCache.delete(sessionId)
      replyCache.set(sessionId, {
        rootPath: listing.rootPath,
        entries: listing.items.map(item => ({ name: item.name, absolute: item.absolute })),
        total: listing.total,
        validationFailed: false,
        error: null,
      })
      while (replyCache.size > MAX_REPLY_CACHE) {
        const oldest = replyCache.keys().next().value
        if (oldest === undefined) break
        replyCache.delete(oldest)
      }
    }
    function replyCacheMarkFailed(sessionId, code) {
      const entry = replyCache.get(sessionId)
      if (entry === undefined) return
      entry.validationFailed = true
      entry.error = code
      replyCache.delete(sessionId)
      replyCache.set(sessionId, entry)
    }
    function clearReplyCache(sessionId) {
      replyCache.delete(sessionId)
    }
    function replyItemsFor(entries, rootPath) {
      return entries.map(entry => ({
        name: entry.name,
        kind: 'file',
        absolute: entry.absolute,
        displayPath: replyDisplayPath(entry.absolute, rootPath),
        drillable: false,
        symlink: false,
      }))
    }
    function replyCacheState(entry, workspaceRoot) {
      const rootPath = typeof workspaceRoot === 'string' && workspaceRoot !== ''
        ? workspaceRoot
        : entry.rootPath
      return {
        ...closedReplyState(),
        status: 'ready',
        items: replyItemsFor(entry.entries, rootPath),
        rootPath,
        total: entry.total,
        selectable: entry.validationFailed !== true,
        error: entry.validationFailed === true ? (entry.error ?? 'READ_FAILED') : null,
      }
    }

    /* ------------------------------------------------------------------ */
    /* Picker controller                                                   */
    /* ------------------------------------------------------------------ */

    function closedReplyState() {
      return {
        status: 'idle',
        items: [],
        rootPath: '',
        total: 0,
        error: null,
        showLoading: false,
        showRefreshing: false,
        refreshing: false,
        selectable: false,
        highlight: 0,
      }
    }

    function closedState() {
      return {
        open: false,
        space: 'workspace',
        reply: closedReplyState(),
        mode: 'all',
        segments: [],
        query: '',
        status: 'idle',
        items: [],
        baseItems: [],
        complete: true,
        capped: false,
        directoryTotal: 0,
        modeTotal: 0,
        matchTotal: 0,
        directoryAbs: '',
        rootName: '',
        pending: false,
        ranking: false,
        showLoading: false,
        error: null,
        highlight: 0,
        tokenStart: 0,
        detached: false,
        pendingPick: null,
        notice: null,
      }
    }

    /**
     * Workspace fields stay parked at the top level while reply updates live
     * under `reply`. Rendering and navigation consume this unified view; no
     * reply refresh can overwrite the remembered folder or display mode.
     */
    function activeView(snapshot) {
      if (snapshot === null || typeof snapshot !== 'object' || snapshot.space !== 'reply-files') return snapshot
      if (snapshot._activeReplyView === true) return snapshot
      const reply = snapshot.reply ?? closedReplyState()
      const items = reply.status === 'ready' ? reply.items : []
      return {
        ...snapshot,
        status: reply.status,
        items,
        baseItems: items,
        complete: true,
        capped: items.length > DISPLAY_LIMIT,
        directoryTotal: items.length,
        modeTotal: items.length,
        matchTotal: items.length,
        directoryAbs: '',
        rootName: '',
        mode: 'files',
        segments: [],
        pending: false,
        ranking: false,
        refreshing: reply.refreshing === true,
        showLoading: reply.showLoading === true,
        showRefreshing: reply.showRefreshing === true,
        selectable: reply.status === 'ready' && reply.selectable !== false,
        error: reply.error,
        highlight: reply.highlight,
        _activeReplyView: true,
      }
    }

    function createPickerController(ctx, props) {
      const sessionId = props.sessionId
      const inputActions = props.inputActions
      let state = closedState()
      const listeners = new Set()
      let mounted = false
      let disposed = false
      let seq = 0
      let abort = null
      let loadTimer = null
      let replySeq = 0
      let replyAbort = null
      let replyTimer = null
      let replyRefresh = null
      let replyWarmPending = false
      let pendingAmp = false
      let pendingAmpTimer = null
      let internalEdit = false
      let syncTimer = null
      let lastCwd
      let cwdSeen = false
      let anchor = null
      let menu = null
      const unsubs = []
      let visitedDirs = []
      let restoreFocus = null
      let compositionActive = false
      let compositionBaseline = null
      let compositionLastProjection = null
      let pendingComposition = null
      let compositionGuardUntil = 0
      let pendingPick = null
      let pendingMemory = null
      let detachedTransition = false
      let lastWorkspaceHighlight
      let restoringOpen = false

      function emit() {
        for (const listener of listeners) listener()
      }
      function set(patch) {
        state = { ...state, ...patch }
        emit()
      }
      function setReply(patch) {
        state = { ...state, reply: { ...state.reply, ...patch } }
        emit()
      }
      function subscribe(listener) {
        listeners.add(listener)
        return () => { listeners.delete(listener) }
      }
      function getSnapshot() {
        return state
      }
      function viewState() {
        return activeView(state)
      }
      function setAnchor(element) {
        anchor = element
      }
      function setMenu(element) {
        menu = element
      }

      function service(name) {
        try {
          return ctx.get(name)
        } catch {
          return undefined
        }
      }

      function facade() {
        try {
          const binding = service('sessions')?.binding?.(sessionId)
          if (binding === undefined) return undefined
          return service('conversation')?.input?.for?.(binding.ctx)
        } catch {
          return undefined
        }
      }

      function readProjection(facadeObject) {
        if (facadeObject === undefined || facadeObject === null) return null
        try {
          const projection = facadeObject.projection ?? facadeObject.draftEditor?.projection
          if (projection !== undefined && typeof projection.detectText === 'string') return projection
        } catch {
          // Fall through to the public projection below.
        }
        try {
          const draft = facadeObject.state.getSnapshot().draft
          const span = facadeObject.caretSpan()
          return { detectText: draft, caret: span.start === span.end ? span.start : null }
        } catch {
          return null
        }
      }

      function readInputState(facadeObject) {
        if (facadeObject === null || facadeObject === undefined) return null
        try {
          const snapshot = facadeObject.state?.getSnapshot?.()
          return snapshot !== null && typeof snapshot === 'object' ? snapshot : null
        } catch {
          return null
        }
      }

      function isFrozenPhase(phase) {
        return phase === 'adjudicating' || phase === 'submitting' || phase === 'sending'
      }

      function isCompactSubmission(facadeObject) {
        const snapshot = readInputState(facadeObject)
        if (snapshot === null || snapshot.phase !== 'submitting' || snapshot.claim === null
          || typeof snapshot.claim !== 'object') return false
        if (snapshot.claim.name === 'compact') return true
        return typeof snapshot.claim.token === 'string'
          && snapshot.claim.token.trimStart().replace(/^\//u, '').trim() === 'compact'
      }

      function canEditDraft(facadeObject) {
        const snapshot = readInputState(facadeObject)
        if (snapshot === null || typeof snapshot.phase !== 'string' || isFrozenPhase(snapshot.phase)) return false
        try {
          if (typeof facadeObject.canInsertReferences === 'function'
            && facadeObject.canInsertReferences() !== true) return false
        } catch {
          return false
        }
        return true
      }

      function insertionCaret(facadeObject, projection) {
        if (projection !== null && typeof projection.caret === 'number') return projection.caret
        try {
          const span = facadeObject.caretSpan?.()
          if (span !== null && span !== undefined && typeof span.end === 'number') return span.end
        } catch {}
        if (projection !== null && typeof projection.detectText === 'string') return projection.detectText.length
        return null
      }

      function clientCwd() {
        try {
          const sessions = service('sessions')
          const binding = sessions?.binding?.(sessionId)
          const live = binding?.session?.projections?.faceOf?.('workingDirectory')?.getSnapshot?.()
          if (typeof live === 'string' && live !== '') return live
          const list = sessions?.list?.getSnapshot?.()
          const projected = list?.projectionsBySession?.[sessionId]?.values?.workingDirectory
          if (typeof projected === 'string' && projected !== '') return projected
          const fallback = list?.byId?.[sessionId]?.projectionValues?.workingDirectory ?? list?.byId?.[sessionId]?.cwd
          return typeof fallback === 'string' && fallback !== '' ? fallback : undefined
        } catch {
          return undefined
        }
      }

      function nativeController() {
        try {
          const binding = service('sessions')?.binding?.(sessionId)
          if (binding === undefined) return undefined
          return service('inputTriggers')?.sessionOf?.(binding.ctx)
        } catch {
          return undefined
        }
      }

      function dismissNative() {
        try {
          const native = nativeController()
          if (native?.menu?.getSnapshot?.().open === true) native.dismiss?.()
        } catch {
          // Native dismissal is cooperative; the & menu still works without it.
        }
      }

      function composerCard() {
        try {
          return anchor?.closest?.('[data-composer-card]') ?? null
        } catch {
          return null
        }
      }

      function editableInCard(target) {
        const card = composerCard()
        if (card === null || target === null || target === undefined) return false
        const element = target.nodeType === 1 ? target : target.parentElement
        if (element === null || element === undefined || !card.contains(element)) return false
        return element.closest?.('[contenteditable="true"], textarea') !== null
      }

      /**
       * `/compact` freezes the real editor while the command runs. DSH may
       * leave keydown on the now-read-only input or let focus fall to body;
       * accept those two paths, but never another form control in the card.
       */
      function passiveComposerTarget(target) {
        const card = composerCard()
        if (card === null) return false
        let element = target ?? null
        if (element !== null && element.nodeType !== 1) element = element.parentElement ?? null
        let active = null
        try { active = document.activeElement ?? null } catch {}
        if (element !== null && typeof card.contains === 'function' && card.contains(element)) {
          if (typeof element.closest === 'function') {
            const input = element.closest('[data-composer-input]')
            if (input !== null && input !== undefined && card.contains(input)) return true
            if (element.closest('button, a, input, textarea, select, [role="button"]') !== null) return false
          }
          return false
        }
        const doc = document
        const body = doc.body ?? null
        const root = doc.documentElement ?? null
        if (active !== null) {
          if (active === element) return element === body || element === root
          if (typeof card.contains === 'function' && card.contains(active)) {
            const input = typeof active.closest === 'function' ? active.closest('[data-composer-input]') : null
            return input !== null && input !== undefined && card.contains(input)
          }
          if (active !== body && active !== root) return false
          return element === null || element === active
        }
        return element === null || element === body || element === root
          || element.nodeName === 'BODY' || element.nodeName === 'HTML'
      }

      function eventBelongsToPicker(target) {
        if (menu !== null && target !== null && target !== undefined && menu.contains(target)) return true
        if (editableInCard(target)) return true
        return state.detached && passiveComposerTarget(target)
      }

      function cancelNetwork() {
        seq += 1
        try { abort?.abort() } catch {}
        abort = null
        if (loadTimer !== null) {
          clearTimeout(loadTimer)
          loadTimer = null
        }
      }

      function cancelReplyNetwork() {
        replySeq += 1
        try { replyAbort?.abort() } catch {}
        replyAbort = null
        replyRefresh = null
        replyWarmPending = false
        if (replyTimer !== null) {
          clearTimeout(replyTimer)
          replyTimer = null
        }
      }

      function highlightedAbsolute(snapshot) {
        if (snapshot === null || snapshot === undefined || snapshot.status !== 'ready' || snapshot.ranking === true) return undefined
        return visibleFor(snapshot)[snapshot.highlight]?.absolute
      }

      function sameView(a, b) {
        return a.segments.length === b.segments.length
          && a.segments.every((segment, index) => segment === b.segments[index])
          && a.mode === b.mode
          && a.query === b.query
      }

      function rememberVisited(segments, directoryAbs) {
        if (typeof directoryAbs === 'string' && directoryAbs !== '') visitedDirs[segments.length] = directoryAbs
      }

      function directoryMemoryKey() {
        return `${DIRECTORY_MEMORY_PREFIX}${sessionId}`
      }

      function currentWorkspaceRoot() {
        const cwd = clientCwd()
        return typeof cwd === 'string' && cwd !== '' ? cwd : undefined
      }

      /** Browser persistence is best effort; selection never depends on it. */
      function readStoredDirectoryMemory() {
        let raw
        try {
          raw = window.localStorage?.getItem(directoryMemoryKey())
        } catch {
          return null
        }
        if (typeof raw !== 'string' || raw === '') return null
        try {
          return normalizeDirectoryMemory(JSON.parse(raw), sessionId)
        } catch {
          return null
        }
      }

      function writeStoredDirectoryMemory(candidate) {
        if (candidate === null) return
        const root = currentWorkspaceRoot()
        if (typeof root !== 'string' || root === '' || !samePath(root, candidate.workspaceRoot)) return
        const record = normalizeDirectoryMemory({
          version: DIRECTORY_MEMORY_VERSION,
          sessionId,
          workspaceRoot: candidate.workspaceRoot,
          directoryAbs: candidate.directoryAbs,
          segments: candidate.segments,
        }, sessionId)
        if (record === null) return
        try {
          window.localStorage?.setItem(directoryMemoryKey(), JSON.stringify(record))
        } catch {
          // Quota, privacy mode, and disabled storage must not affect picking.
        }
      }

      function forgetStoredDirectoryMemory() {
        try {
          window.localStorage?.removeItem(directoryMemoryKey())
        } catch {
          // A failed removal is harmless: the next open still validates the root.
        }
      }

      function directoryMemoryCandidate(item) {
        const root = currentWorkspaceRoot()
        if (typeof root !== 'string' || root === '') return null
        if (state.space === 'workspace') {
          if (state.status !== 'ready' || typeof state.directoryAbs !== 'string' || state.directoryAbs === ''
            || !Array.isArray(state.segments)) return null
          return {
            workspaceRoot: root,
            directoryAbs: state.directoryAbs,
            segments: [...state.segments],
          }
        }
        if (state.space !== 'reply-files' || item?.kind !== 'file') return null
        const parent = parentLocalDirectory(item.absolute)
        if (parent === null) return null
        const segments = folderSegmentsInRoot(root, parent)
        if (segments === null) return null
        return { workspaceRoot: root, directoryAbs: parent, segments }
      }

      /**
       * Every fresh open comes through here. The remembered directory is read
       * on each open, never cached, and only restored when the workspace root
       * can be confirmed to match the stored record.
       */
      function beginWorkspaceOpen(query) {
        beginReplyWarm()
        restoringOpen = false
        let record = readStoredDirectoryMemory()
        const root = currentWorkspaceRoot()
        if (record !== null) {
          if (typeof root !== 'string' || root === '') {
            record = null
          } else if (!samePath(record.workspaceRoot, root)) {
            forgetStoredDirectoryMemory()
            record = null
          }
        }
        if (record === null || record.segments.length === 0) {
          void loadFresh([], query, {})
          return
        }
        restoringOpen = true
        visitedDirs = []
        for (let depth = 1; depth <= record.segments.length; depth += 1) {
          const directory = localPathAtDepth(root, record.segments, depth)
          if (directory !== null) visitedDirs[depth] = directory
        }
        visitedDirs[record.segments.length] = record.directoryAbs
        void loadFresh(record.segments, query, { skipCache: true, memoryRestore: true })
      }

      function projectionSnapshot(projection) {
        if (projection === null || typeof projection.detectText !== 'string') return null
        const token = parseAmpToken(projection.detectText, projection.caret)
        return {
          detectText: projection.detectText,
          caret: projection.caret,
          tokenStart: token === null ? null : token.start,
        }
      }

      function sameSnapshot(a, b) {
        return a !== null && b !== null && a.detectText === b.detectText && a.caret === b.caret
      }

      function resetComposition() {
        compositionActive = false
        compositionBaseline = null
        compositionLastProjection = null
        pendingComposition = null
        compositionGuardUntil = 0
      }

      function openCommittedToken(projection, token) {
        if (token === null || projection === null) return false
        if (isInsideCode(projection.detectText.slice(0, token.start))) return false
        dismissNative()
        visitedDirs = []
        restoreFocus = null
        pendingComposition = null
        lastWorkspaceHighlight = undefined
        state = {
          ...closedState(),
          open: true,
          query: token.query,
          tokenStart: token.start,
          status: 'loading',
        }
        emit()
        beginWorkspaceOpen(token.query)
        return true
      }

      function close() {
        pendingAmp = false
        pendingPick = null
        pendingMemory = null
        restoringOpen = false
        if (pendingAmpTimer !== null) {
          clearTimeout(pendingAmpTimer)
          pendingAmpTimer = null
        }
        cancelNetwork()
        cancelReplyNetwork()
        visitedDirs = []
        restoreFocus = null
        lastWorkspaceHighlight = undefined
        pendingComposition = null
        if (state.open) {
          state = closedState()
          emit()
        }
      }

      function stopConsume(event) {
        event.preventDefault()
        event.stopPropagation()
        if (typeof event.stopImmediatePropagation === 'function') event.stopImmediatePropagation()
      }

      async function requestListing({ segments, query, refresh, signal, mode }) {
        const response = await fetch(new URL(ROUTE, document.baseURI), {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ sessionId, segments, query, refresh, mode }),
          signal,
        })
        let payload
        try {
          payload = await response.json()
        } catch {
          throw Object.assign(new Error('invalid server response'), { code: 'READ_FAILED' })
        }
        if (!response.ok || payload?.ok !== true) {
          throw Object.assign(new Error(payload?.error?.message ?? 'listing failed'), { code: payload?.error?.code ?? 'READ_FAILED' })
        }
        return normalizeListing(payload)
      }

      async function requestReplyListing(signal) {
        const response = await fetch(new URL(REPLY_ROUTE, document.baseURI), {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ sessionId }),
          signal,
        })
        let payload
        try {
          payload = await response.json()
        } catch {
          throw Object.assign(new Error('invalid server response'), { code: 'READ_FAILED' })
        }
        if (!response.ok || payload?.ok !== true) {
          throw Object.assign(new Error(payload?.error?.message ?? 'reply listing failed'), {
            code: payload?.error?.code ?? 'READ_FAILED',
          })
        }
        return normalizeReplyListing(payload)
      }

      function replyVisible() {
        return !disposed && state.open && state.space === 'reply-files'
      }

      function scheduleReplyNotice(my) {
        if (replyTimer !== null) clearTimeout(replyTimer)
        replyTimer = null
        if (!replyVisible()) return
        replyTimer = setTimeout(() => {
          replyTimer = null
          if (my !== replySeq || !replyVisible()) return
          if (state.reply.status === 'loading' && state.reply.showLoading !== true) {
            state = { ...state, reply: { ...state.reply, showLoading: true } }
            emit()
          } else if (state.reply.status === 'ready' && state.reply.refreshing === true
            && state.reply.showRefreshing !== true) {
            state = { ...state, reply: { ...state.reply, showRefreshing: true } }
            emit()
          }
        }, LOAD_DELAY_MS)
      }

      function applyReplySuccess(listing, reason) {
        const cwd = clientCwd()
        if (typeof cwd === 'string' && cwd !== '' && listing.rootPath !== ''
          && !samePath(listing.rootPath, cwd)) {
          clearReplyCache(sessionId)
          if (reason === 'warm') replyWarmPending = false
          if (replyVisible() && state.reply.status === 'ready') {
            state = {
              ...state,
              reply: {
                ...state.reply,
                refreshing: false,
                showRefreshing: false,
                selectable: false,
                error: 'READ_FAILED',
              },
            }
            emit()
          }
          return
        }
        replyCacheSetSuccess(sessionId, listing)
        if (!replyVisible()) return
        const previous = state.reply.status === 'ready'
          ? visibleFor(activeView(state))[state.reply.highlight]?.absolute
          : undefined
        const items = replyItemsFor(listing.items, listing.rootPath)
        const visible = rankReplyEntries(items, state.query, DISPLAY_LIMIT).items
        let highlight = 0
        if (previous !== undefined) {
          const index = indexOfPath(visible, previous)
          if (index >= 0) highlight = index
        }
        state = {
          ...state,
          notice: null,
          reply: {
            ...closedReplyState(),
            status: 'ready',
            items,
            rootPath: listing.rootPath,
            total: listing.total,
            highlight,
            selectable: true,
          },
        }
        emit()
      }

      function applyReplyFailure(code, reason) {
        replyCacheMarkFailed(sessionId, code)
        if (reason === 'warm') replyWarmPending = false
        if (!replyVisible()) return
        if (state.pendingPick !== null) return
        if (state.reply.status === 'ready') {
          state = {
            ...state,
            reply: {
              ...state.reply,
              refreshing: false,
              showRefreshing: false,
              showLoading: false,
              selectable: false,
              error: code,
            },
          }
        } else {
          state = {
            ...state,
            reply: {
              ...closedReplyState(),
              status: 'error',
              error: code,
            },
          }
        }
        emit()
      }

      function refreshReplies(reason) {
        if (disposed || !state.open) return Promise.resolve()
        if (replyRefresh !== null) {
          if (replyVisible() && state.reply.status === 'ready' && state.reply.refreshing !== true) {
            state = {
              ...state,
              reply: { ...state.reply, refreshing: true, showRefreshing: false },
            }
            emit()
            scheduleReplyNotice(replySeq)
          }
          return replyRefresh
        }
        const my = ++replySeq
        const controller = new AbortController()
        replyAbort = controller
        if (replyVisible()) {
          if (state.reply.status === 'ready') {
            state = {
              ...state,
              notice: null,
              reply: {
                ...state.reply,
                refreshing: true,
                showRefreshing: false,
                error: state.reply.selectable === false ? state.reply.error : null,
              },
            }
          } else {
            state = {
              ...state,
              notice: null,
              reply: { ...closedReplyState(), status: 'loading' },
            }
          }
          emit()
          scheduleReplyNotice(my)
        }
        let job
        job = (async () => {
          try {
            const listing = await requestReplyListing(controller.signal)
            if (my !== replySeq || disposed) return
            applyReplySuccess(listing, reason)
          } catch (error) {
            if (my !== replySeq || disposed || error?.name === 'AbortError') return
            applyReplyFailure(error?.code ?? 'READ_FAILED', reason)
          } finally {
            if (my === replySeq) {
              if (replyTimer !== null) {
                clearTimeout(replyTimer)
                replyTimer = null
              }
              if (replyAbort === controller) replyAbort = null
            }
            if (replyRefresh === job) replyRefresh = null
          }
        })()
        replyRefresh = job
        return job
      }

      function beginReplyWarm() {
        if (disposed) return
        replyWarmPending = true
        void refreshReplies('warm')
      }

      function restartReplyRefresh(reason) {
        cancelReplyNetwork()
        void refreshReplies(reason)
      }

      function retryReplies() {
        if (!state.open || state.space !== 'reply-files' || state.pendingPick !== null) return
        replyWarmPending = false
        void refreshReplies('retry')
      }

      function enterReplySpace() {
        const cached = replyCacheGet(sessionId, currentWorkspaceRoot())
        const claimWarm = replyWarmPending
        replyWarmPending = false
        let reply
        if (cached !== undefined) {
          reply = replyCacheState(cached, currentWorkspaceRoot())
          if (claimWarm && replyRefresh !== null) {
            reply.refreshing = true
            reply.showRefreshing = false
          }
        } else {
          reply = { ...closedReplyState(), status: 'loading' }
        }
        state = {
          ...state,
          space: 'reply-files',
          notice: null,
          reply,
        }
        emit()
        if (claimWarm) {
          if (replyRefresh !== null) scheduleReplyNotice(replySeq)
          return
        }
        void refreshReplies('enter')
      }

      function toggleSpace() {
        if (!state.open || state.pendingPick !== null) return
        if (state.space === 'workspace') {
          lastWorkspaceHighlight = state.status === 'ready' ? highlightedAbsolute(state) : undefined
          cancelNetwork()
          enterReplySpace()
          return
        }
        cancelNetwork()
        const target = lastWorkspaceHighlight
        const restore = target === undefined ? null : { absolute: target, depth: state.segments.length }
        state = { ...state, space: 'workspace', notice: null, reply: closedReplyState() }
        restoreFocus = restore
        if (state.status === 'ready') {
          state = { ...state, highlight: Math.max(0, indexOfPath(visibleFor(state), target)) }
          if (state.complete !== false) restoreFocus = null
          emit()
          // A truncated Host-ranked page cannot be re-ranked locally after a
          // shared keyword changed while the workspace was parked.
          if (state.complete === false) {
            void loadFresh(state.segments, state.query, restore === null ? { memoryRestore: restoringOpen } : { restore })
          }
        } else {
          emit()
          void loadFresh(state.segments, state.query, restore === null
            ? { memoryRestore: restoringOpen }
            : { restore, memoryRestore: restoringOpen })
        }
      }

      function cacheValue(listing) {
        return {
          mode: listing.mode,
          items: listing.items,
          complete: listing.complete,
          capped: listing.capped,
          directoryTotal: listing.directoryTotal,
          modeTotal: listing.modeTotal,
          directory: listing.directory,
          rootName: listing.rootName,
          matchTotal: listing.matchTotal,
        }
      }

      /**
       * Open or change directory: paint a cached snapshot first if one exists,
       * then always refresh from disk. Only the newest request may publish.
       */
      async function loadFresh(segments, query, options = {}) {
        if (!state.open || state.space !== 'workspace') return
        cancelNetwork()
        const my = seq
        const controller = new AbortController()
        abort = controller
        const mode = state.mode
        const key = cacheKey(sessionId, segments, mode)
        const cached = cacheGet(key)
        const memoryRestore = options.memoryRestore === true
        const skipCache = options.skipCache === true || (memoryRestore && restoringOpen === true)
        const restore = options.restore ?? null
        const keepCurrent = options.keepCurrent !== false
        const previous = options.preservePath === true && state.status === 'ready' && state.mode === mode
          ? visibleFor(state)[state.highlight]?.absolute
          : undefined
        const focusIndex = (next) => {
          const visible = visibleFor(next)
          let absolute
          if (restore !== null && restoreFocus === restore) absolute = restore.absolute
          else {
            const current = keepCurrent && sameView(state, next) ? highlightedAbsolute(state) : undefined
            absolute = current ?? previous
          }
          return Math.max(0, indexOfPath(visible, absolute))
        }
        // A truncated page is only reusable as the unranked base of its own
        // mode; it is never evidence about a keyword or a different mode.
        if (!skipCache && cached !== undefined && cached.mode === mode && (cached.complete || query === '')) {
          const cachedItems = cached.items
          let next = {
            ...state,
            mode,
            segments,
            query,
            status: 'ready',
            items: cachedItems,
            baseItems: cachedItems,
            complete: cached.complete,
            capped: cached.capped,
            directoryTotal: cached.directoryTotal,
            modeTotal: cached.modeTotal,
            matchTotal: cached.matchTotal,
            directoryAbs: cached.directory,
            rootName: cached.rootName,
            pending: true,
            ranking: false,
            showLoading: false,
            error: null,
          }
          rememberVisited(next.segments, next.directoryAbs)
          next.highlight = focusIndex(next)
          state = next
          emit()
        } else {
          state = {
            ...state,
            mode,
            segments,
            query,
            status: 'loading',
            items: [],
            baseItems: [],
            complete: false,
            capped: false,
            directoryTotal: 0,
            modeTotal: 0,
            matchTotal: 0,
            directoryAbs: '',
            pending: false,
            ranking: false,
            showLoading: false,
            error: null,
            highlight: 0,
          }
          emit()
          loadTimer = setTimeout(() => {
            if (my === seq && state.open && state.status === 'loading') set({ showLoading: true })
          }, LOAD_DELAY_MS)
        }
        try {
          const listing = await requestListing({ segments, query, refresh: true, signal: controller.signal, mode })
          if (my !== seq || !state.open || state.space !== 'workspace' || disposed || state.mode !== mode) return
          const cwd = clientCwd()
          if (cwd !== undefined && listing.rootPath !== '' && !samePath(listing.rootPath, cwd)) {
            syncCwd()
            close()
            return
          }
          if (lastCwd === undefined && listing.rootPath !== '') {
            lastCwd = listing.rootPath
            cwdSeen = true
          }
          const currentQuery = state.query
          // Typing while a truncated page is loading needs another Host-side
          // ranking; an old page must never become selectable under a new query.
          if (!listing.complete && currentQuery !== query) {
            void loadFresh(segments, currentQuery, { memoryRestore })
            return
          }
          if (listing.complete || query === '') cacheSet(key, cacheValue(listing))
          let next = {
            ...state,
            mode,
            segments: listing.segments,
            query: currentQuery,
            status: 'ready',
            items: listing.items,
            baseItems: listing.complete || query === '' ? listing.items : state.baseItems,
            complete: listing.complete,
            capped: listing.capped,
            directoryTotal: listing.directoryTotal,
            modeTotal: listing.modeTotal,
            matchTotal: listing.matchTotal,
            directoryAbs: listing.directory,
            rootName: listing.rootName,
            pending: false,
            ranking: false,
            showLoading: false,
            error: null,
          }
          rememberVisited(listing.segments, listing.directory)
          next.highlight = focusIndex(next)
          state = next
          if (restore !== null && restoreFocus === restore) restoreFocus = null
          if (memoryRestore) restoringOpen = false
          emit()
        } catch (error) {
          if (my !== seq || !state.open || state.space !== 'workspace' || disposed || error?.name === 'AbortError') return
          if (memoryRestore) {
            restoringOpen = false
            visitedDirs = []
            void loadFresh([], state.query, { skipCache: true })
            return
          }
          if (restore !== null && restoreFocus === restore) restoreFocus = null
          set({
            status: 'error',
            error: error?.code ?? 'READ_FAILED',
            items: [],
            baseItems: [],
            complete: false,
            capped: false,
            directoryTotal: 0,
            modeTotal: 0,
            matchTotal: 0,
            pending: false,
            ranking: false,
            showLoading: false,
            highlight: 0,
          })
        } finally {
          if (my === seq && loadTimer !== null) {
            clearTimeout(loadTimer)
            loadTimer = null
          }
        }
      }

      /**
       * Oversized directories only send their first 500 rows to the browser.
       * Query changes therefore ask the Host to rank the full snapshot.
       */
      async function loadRanking(query) {
        if (!state.open || state.space !== 'workspace' || state.complete) return
        const mode = state.mode
        if (query === '') {
          cancelNetwork()
          state = {
            ...state,
            query: '',
            items: state.baseItems,
            matchTotal: state.modeTotal,
            pending: false,
            ranking: false,
            showLoading: false,
            highlight: 0,
          }
          emit()
          return
        }
        cancelNetwork()
        const my = seq
        const controller = new AbortController()
        abort = controller
        const refresh = state.pending === true
        state = { ...state, query, ranking: true, showLoading: false, highlight: 0 }
        emit()
        try {
          const listing = await requestListing({ segments: state.segments, query, refresh, signal: controller.signal, mode })
          if (my !== seq || !state.open || state.space !== 'workspace' || disposed || state.mode !== mode) return
          const cwd = clientCwd()
          if (cwd !== undefined && listing.rootPath !== '' && !samePath(listing.rootPath, cwd)) {
            syncCwd()
            close()
            return
          }
          const currentQuery = state.query
          if (currentQuery !== query) return
          if (listing.complete) cacheSet(cacheKey(sessionId, state.segments, mode), cacheValue(listing))
          rememberVisited(listing.segments, listing.directory)
          state = {
            ...state,
            status: 'ready',
            items: listing.items,
            baseItems: listing.complete ? listing.items : state.baseItems,
            complete: listing.complete,
            capped: listing.capped,
            directoryTotal: listing.directoryTotal,
            modeTotal: listing.modeTotal,
            matchTotal: listing.matchTotal,
            pending: false,
            ranking: false,
            showLoading: false,
            error: null,
            highlight: 0,
            directoryAbs: listing.directory,
            rootName: listing.rootName,
          }
          emit()
        } catch (error) {
          if (my !== seq || !state.open || state.space !== 'workspace' || disposed || error?.name === 'AbortError') return
          set({
            status: 'error',
            error: error?.code ?? 'READ_FAILED',
            items: [],
            complete: false,
            capped: false,
            directoryTotal: 0,
            modeTotal: 0,
            matchTotal: 0,
            pending: false,
            ranking: false,
            showLoading: false,
            highlight: 0,
          })
        }
      }

      function updateQuery(query) {
        if (query === state.query) return
        restoreFocus = null
        if (state.space === 'reply-files') {
          state = {
            ...state,
            query,
            notice: null,
            reply: { ...state.reply, highlight: 0 },
          }
          emit()
          return
        }
        if (state.status === 'loading') {
          set({ query, highlight: 0, notice: null })
          return
        }
        if (state.status !== 'ready') {
          set({ query, highlight: 0, notice: null })
          return
        }
        if (state.complete) {
          set({ query, highlight: 0, notice: null })
          return
        }
        if (query === '') {
          cancelNetwork()
          state = {
            ...state,
            query: '',
            items: state.baseItems,
            matchTotal: state.modeTotal,
            highlight: 0,
            ranking: false,
            notice: null,
          }
          emit()
          void loadFresh(state.segments, '', { preservePath: true })
          return
        }
        void loadRanking(query)
      }

      function cycleMode() {
        if (!state.open || state.pendingPick !== null || state.space !== 'workspace') return
        restoreFocus = null
        state = { ...state, mode: nextMode(state.mode), highlight: 0 }
        void loadFresh(state.segments, state.query, { keepCurrent: false, memoryRestore: restoringOpen })
      }

      function syncTokenNow() {
        if (!state.open || state.detached || internalEdit || disposed || compositionActive) return
        const facadeObject = facade()
        const projection = readProjection(facadeObject)
        if (projection === null) {
          close()
          return
        }
        const token = parseAmpToken(projection.detectText, projection.caret)
        if (token === null || token.start !== state.tokenStart) {
          close()
          return
        }
        updateQuery(token.query)
      }

      function reconcileComposition(projection) {
        if (compositionActive || pendingComposition === null) return false
        const pending = pendingComposition
        const current = projectionSnapshot(projection)
        if (current === null) return true
        // The editor facade may still expose the underlined pre-commit text
        // when compositionend fires. Wait for it to publish the committed
        // draft instead of filtering with the raw pinyin. Some browsers also
        // publish the final draft before compositionend, in which case it
        // already contains the committed data.
        const matchesBaseline = pending.baseline !== null && sameSnapshot(current, pending.baseline)
        if (pending.data !== '') {
          if (matchesBaseline) return true
          const caret = current.caret
          if (typeof caret !== 'number' || caret < pending.data.length) return true
          if (current.detectText.slice(caret - pending.data.length, caret) !== pending.data) return true
        } else if (pending.lastComposing !== null && sameSnapshot(current, pending.lastComposing) && !matchesBaseline) {
          return true
        }
        pendingComposition = null
        if (state.open) {
          syncTokenNow()
          return true
        }
        if (matchesBaseline) return true
        const token = parseAmpToken(projection.detectText, projection.caret)
        if (token === null) return true
        if (pending.baseline !== null && pending.baseline.tokenStart === token.start) return true
        openCommittedToken(projection, token)
        return true
      }

      function scheduleSync() {
        if (state.open && state.detached) return
        if (syncTimer !== null) clearTimeout(syncTimer)
        syncTimer = setTimeout(() => {
          syncTimer = null
          if (compositionActive) return
          if (pendingComposition !== null) {
            reconcileComposition(readProjection(facade()))
            return
          }
          syncTokenNow()
        }, 0)
      }

      function commitDetachedTrigger(facadeObject) {
        if (!state.open || !state.detached || pendingPick !== null) return false
        if (!canEditDraft(facadeObject)) return false
        const projection = readProjection(facadeObject)
        const snapshot = readInputState(facadeObject)
        const caret = insertionCaret(facadeObject, projection)
        if (projection === null || snapshot === null || caret === null) return false
        // A trigger only belongs at the start of the draft or after whitespace.
        if (caret > 0 && !/\s/u.test(projection.detectText[caret - 1])) return false
        const text = `&${state.query}`
        const span = { start: caret, end: caret, draftRev: snapshot.draftRev }
        detachedTransition = true
        internalEdit = true
        let inserted = false
        try {
          inserted = typeof inputActions?.insertText === 'function'
            ? inputActions.insertText(text, span) === true
            : facadeObject.insertText?.(text, span) === true
          if (inserted) {
            state = { ...state, detached: false, tokenStart: caret, notice: null }
            emit()
          }
          return inserted
        } catch {
          return false
        } finally {
          internalEdit = false
          detachedTransition = false
        }
      }

      function failDetachedInsert(message = 'notice.insertFailed') {
        pendingPick = null
        pendingMemory = null
        state = { ...state, pendingPick: null, notice: message }
        emit()
      }

      function flushDetachedPick(facadeObject) {
        if (pendingPick === null || !canEditDraft(facadeObject)) return false
        const projection = readProjection(facadeObject)
        const snapshot = readInputState(facadeObject)
        const caret = insertionCaret(facadeObject, projection)
        if (projection === null || snapshot === null || caret === null
          || typeof facadeObject.insertReference !== 'function') {
          failDetachedInsert()
          return false
        }
        const reference = pendingPick
        const memory = pendingMemory
        const span = { start: caret, end: caret, draftRev: snapshot.draftRev }
        detachedTransition = true
        internalEdit = true
        let inserted = false
        try {
          inserted = facadeObject.insertReference(reference, span) === true
        } catch {
          inserted = false
        } finally {
          internalEdit = false
          detachedTransition = false
        }
        if (!inserted) {
          failDetachedInsert()
          return false
        }
        pendingPick = null
        pendingMemory = null
        writeStoredDirectoryMemory(memory)
        close()
        return true
      }

      function handleFacadeUpdate() {
        if (!mounted || disposed) return
        const facadeObject = facade()
        if (facadeObject === undefined) return
        if (detachedTransition) return
        if (state.open && state.detached) {
          if (!canEditDraft(facadeObject)) return
          if (pendingPick !== null) {
            flushDetachedPick(facadeObject)
            return
          }
          commitDetachedTrigger(facadeObject)
          return
        }
        const projection = readProjection(facadeObject)
        if (projection === null) return
        if (compositionActive) {
          const snapshot = projectionSnapshot(projection)
          if (snapshot !== null) compositionLastProjection = snapshot
          return
        }
        if (pendingComposition !== null) {
          reconcileComposition(projection)
          return
        }
        if (pendingAmp) {
          pendingAmp = false
          if (pendingAmpTimer !== null) {
            clearTimeout(pendingAmpTimer)
            pendingAmpTimer = null
          }
          if (state.open) return
          const token = parseAmpToken(projection.detectText, projection.caret)
          openCommittedToken(projection, token)
          return
        }
        if (!state.open || internalEdit) return
        const token = parseAmpToken(projection.detectText, projection.caret)
        if (token === null || token.start !== state.tokenStart) {
          close()
          return
        }
        updateQuery(token.query)
      }

      function currentVisible() {
        return visibleFor(viewState())
      }

      function moveHighlight(delta) {
        const items = currentVisible()
        if (items.length === 0) return
        restoreFocus = null
        const active = viewState()
        const current = Math.min(Math.max(active.highlight, 0), items.length - 1)
        const next = (current + delta + items.length) % items.length
        if (state.space === 'reply-files') {
          state = { ...state, reply: { ...state.reply, highlight: next } }
          emit()
        } else {
          set({ highlight: next })
        }
      }

      function replaceActiveToken(text) {
        const facadeObject = facade()
        if (facadeObject === undefined) return false
        const projection = readProjection(facadeObject)
        const inputState = facadeObject.state.getSnapshot()
        if (projection === null) return false
        const token = parseAmpToken(projection.detectText, projection.caret)
        if (token === null) return false
        if (token.text === text) return true
        const span = { start: token.start, end: projection.caret, draftRev: inputState.draftRev }
        try {
          if (typeof inputActions?.insertText === 'function') return inputActions.insertText(text, span) === true
          return facadeObject.insertText(text, span) === true
        } catch {
          return false
        }
      }

      function goTo(nextSegments) {
        if (!state.open || state.pendingPick !== null || state.space !== 'workspace') return
        restoringOpen = false
        const destinationDepth = nextSegments.length
        const upward = destinationDepth < state.segments.length
          && nextSegments.every((segment, index) => segment === state.segments[index])
        if (!state.detached) {
          internalEdit = true
          let ok = false
          try {
            ok = replaceActiveToken('&')
          } finally {
            internalEdit = false
          }
          if (!ok) {
            syncTokenNow()
            if (state.open) close()
            return
          }
        }
        const focus = upward ? upwardFocus(visitedDirs, destinationDepth) : null
        const restore = focus === null ? null : { absolute: focus, depth: destinationDepth }
        state = { ...state, segments: nextSegments, query: '', highlight: 0 }
        restoreFocus = restore
        emit()
        void loadFresh(nextSegments, '', restore === null ? {} : { restore })
      }

      function drillAt(index) {
        if (!state.open || state.space !== 'workspace' || state.status !== 'ready'
          || state.ranking || state.pendingPick !== null) return
        const items = currentVisible()
        const item = items[index]
        if (item === undefined || item.drillable !== true) return
        visitedDirs[state.segments.length + 1] = item.absolute
        goTo([...state.segments, item.name])
      }

      function drillHighlighted() {
        drillAt(state.highlight)
      }

      function back() {
        if (!state.open || state.pendingPick !== null) return
        if (state.space === 'reply-files') {
          close()
          return
        }
        if (state.segments.length === 0) {
          close()
          return
        }
        goTo(state.segments.slice(0, -1))
      }

      function goToDepth(depth) {
        if (!state.open || state.space !== 'workspace' || state.pendingPick !== null
          || depth < 0 || depth > state.segments.length) return
        if (depth === state.segments.length) return
        goTo(state.segments.slice(0, depth))
      }

      function pickAt(index) {
        const activeState = viewState()
        if (!state.open || activeState.status !== 'ready' || activeState.ranking
          || activeState.selectable === false || state.pendingPick !== null) return
        const item = currentVisible()[index]
        if (item === undefined) return
        const reference = referenceFor(item)
        if (reference === null) return
        const memory = directoryMemoryCandidate(item)
        if (state.detached) {
          pendingPick = reference
          pendingMemory = memory
          state = { ...state, pendingPick: reference.label, notice: null }
          emit()
          // If compaction ended without a subscription beat, complete the
          // staged pick immediately instead of leaving it waiting forever.
          const facadeObject = facade()
          if (facadeObject !== undefined && canEditDraft(facadeObject)) flushDetachedPick(facadeObject)
          return
        }
        const facadeObject = facade()
        if (facadeObject === undefined) {
          close()
          return
        }
        const projection = readProjection(facadeObject)
        if (projection === null) {
          close()
          return
        }
        const token = parseAmpToken(projection.detectText, projection.caret)
        if (token === null || token.start !== state.tokenStart) {
          close()
          return
        }
        let inserted = false
        internalEdit = true
        try {
          const inputState = facadeObject.state.getSnapshot()
          inserted = facadeObject.insertReference(reference, {
            start: token.start,
            end: projection.caret,
            draftRev: inputState.draftRev,
          }) === true
        } catch {
          inserted = false
        } finally {
          internalEdit = false
        }
        if (inserted) {
          writeStoredDirectoryMemory(memory)
          close()
        } else {
          scheduleSync()
        }
      }

      function pickHighlighted() {
        pickAt(viewState().highlight)
      }

      function hoverAt(index) {
        if (!state.open || viewState().status !== 'ready' || viewState().selectable === false
          || state.pendingPick !== null) return
        const items = currentVisible()
        const active = viewState()
        if (index < 0 || index >= items.length || index === active.highlight) return
        restoreFocus = null
        if (state.space === 'reply-files') {
          state = { ...state, reply: { ...state.reply, highlight: index } }
          emit()
        } else {
          set({ highlight: index })
        }
      }

      function syncCwd() {
        const cwd = clientCwd()
        if (!cwdSeen) {
          lastCwd = cwd
          cwdSeen = true
          return
        }
        if (cwd === lastCwd || (typeof cwd === 'string' && typeof lastCwd === 'string' && samePath(cwd, lastCwd))) return
        const previous = lastCwd
        lastCwd = cwd
        clearSessionCache(sessionId)
        clearReplyCache(sessionId)
        cancelReplyNetwork()
        if (typeof previous === 'string' && previous !== '' && typeof cwd === 'string' && cwd !== ''
          && !samePath(previous, cwd)) {
          forgetStoredDirectoryMemory()
          restoringOpen = false
        }
        if (state.open) close()
        else if (previous !== undefined && cwd !== undefined) {
          // Cache was cleared above; no visible state depends on it while closed.
        }
      }

      function onSessionWindowChange() {
        if (disposed || !state.open) return
        try {
          const binding = service('sessions')?.binding?.(sessionId)
          if (!hasEligibleTurnEnd(binding?.eventSource?.getSnapshot?.())) return
        } catch {
          return
        }
        if (state.space === 'reply-files') {
          restartReplyRefresh('turn')
          return
        }
        replyWarmPending = false
        cancelReplyNetwork()
      }

      function onCompositionStart(event) {
        if (disposed || event === null || !editableInCard(event.target)) return
        // A detached menu can still be open in the tiny window after the
        // editor became editable but its trigger could not be reattached.
        // Let the real IME own the interaction instead of filtering stale text.
        if (state.open && state.detached) close()
        pendingAmp = false
        if (pendingAmpTimer !== null) {
          clearTimeout(pendingAmpTimer)
          pendingAmpTimer = null
        }
        if (syncTimer !== null) {
          clearTimeout(syncTimer)
          syncTimer = null
        }
        const snapshot = projectionSnapshot(readProjection(facade()))
        compositionActive = true
        compositionBaseline = snapshot
        compositionLastProjection = snapshot
        pendingComposition = null
      }

      function onCompositionEnd(event) {
        if (!compositionActive) return
        compositionActive = false
        pendingComposition = {
          baseline: compositionBaseline,
          lastComposing: compositionLastProjection,
          data: typeof event?.data === 'string' ? event.data : '',
        }
        compositionBaseline = null
        compositionLastProjection = null
        compositionGuardUntil = Date.now() + 10
        if (syncTimer !== null) clearTimeout(syncTimer)
        syncTimer = setTimeout(() => {
          syncTimer = null
          if (compositionActive || pendingComposition === null) return
          reconcileComposition(readProjection(facade()))
        }, 0)
      }

      function onKeydown(event) {
        if (disposed || event === null) return
        if (compositionActive || event.isComposing === true || event.keyCode === 229) return
        if (Date.now() < compositionGuardUntil) return
        const facadeObject = facade()
        if (facadeObject === undefined) return
        if (pendingComposition !== null) {
          reconcileComposition(readProjection(facadeObject))
          if (pendingComposition !== null) pendingComposition = null
        }
        if (!state.open) {
          if (event.key !== '&' || event.ctrlKey || event.altKey || event.metaKey) return
          if (!editableInCard(event.target)) {
            if (!isCompactSubmission(facadeObject) || !passiveComposerTarget(event.target)) return
            stopConsume(event)
            dismissNative()
            pendingAmp = false
            if (pendingAmpTimer !== null) {
              clearTimeout(pendingAmpTimer)
              pendingAmpTimer = null
            }
            visitedDirs = []
            restoreFocus = null
            pendingPick = null
            pendingMemory = null
            state = {
              ...closedState(),
              open: true,
              detached: true,
              query: '',
              status: 'loading',
            }
            emit()
            beginWorkspaceOpen('')
            return
          }
          // Esc / root-Left may leave a lone literal "&" behind. A fresh "&"
          // press on that token reopens the picker instead of dead-ending as
          // "&&". Without an intervening dismissal, && still stays literal.
          const projection = readProjection(facadeObject)
          const existing = projection === null ? null : parseAmpToken(projection.detectText, projection.caret)
          if (existing !== null && existing.text === '&'
            && !isInsideCode(projection.detectText.slice(0, existing.start))) {
            stopConsume(event)
            dismissNative()
            visitedDirs = []
            restoreFocus = null
            state = {
              ...closedState(),
              open: true,
              query: '',
              tokenStart: existing.start,
              status: 'loading',
            }
            emit()
            beginWorkspaceOpen('')
            return
          }
          pendingAmp = true
          if (pendingAmpTimer !== null) clearTimeout(pendingAmpTimer)
          pendingAmpTimer = setTimeout(() => {
            pendingAmp = false
            pendingAmpTimer = null
          }, 0)
          return
        }
        if (!eventBelongsToPicker(event.target)) return
        if (state.pendingPick !== null) {
          stopConsume(event)
          if (event.key === 'Escape' && !event.ctrlKey && !event.altKey && !event.metaKey) close()
          return
        }
        if (event.ctrlKey && event.shiftKey && !event.altKey && !event.metaKey
          && (event.key === 'm' || event.key === 'M')) {
          stopConsume(event)
          if (!event.repeat) toggleSpace()
          return
        }
        if (event.ctrlKey && !event.altKey && !event.metaKey && !event.shiftKey
          && (event.key === 'm' || event.key === 'M')) {
          stopConsume(event)
          if (!event.repeat && state.space === 'workspace') cycleMode()
          return
        }
        if (event.ctrlKey && !event.altKey && !event.metaKey && !event.shiftKey
          && event.key === 'ArrowLeft') {
          stopConsume(event)
          if (state.space === 'workspace') goToDepth(0)
          return
        }
        if (event.ctrlKey || event.altKey || event.metaKey) {
          scheduleSync()
          return
        }
        if (state.detached) {
          if (event.key === 'Backspace') {
            stopConsume(event)
            updateQuery(state.query.slice(0, -1))
            return
          }
          if (event.key === ' ' || event.key === 'Spacebar') {
            stopConsume(event)
            close()
            return
          }
          if (event.key.length === 1 && /^[\x21-\x7e]$/u.test(event.key)) {
            stopConsume(event)
            updateQuery(state.query + event.key)
            return
          }
          if (event.key === 'Delete' || event.key === 'Home' || event.key === 'End'
            || event.key === 'PageUp' || event.key === 'PageDown') {
            stopConsume(event)
            return
          }
        }
        switch (keyCommand(event)) {
          case 'up':
            stopConsume(event)
            moveHighlight(-1)
            return
          case 'down':
            stopConsume(event)
            moveHighlight(1)
            return
          case 'back':
            stopConsume(event)
            back()
            return
          case 'pick':
            stopConsume(event)
            if (state.space === 'reply-files'
              && (viewState().status === 'error'
                || (viewState().status === 'ready' && viewState().selectable === false))) retryReplies()
            else pickHighlighted()
            return
          case 'close':
            stopConsume(event)
            close()
            return
          case 'close-passive':
            // Shift+Tab retains the historical close-without-preventDefault path.
            close()
            return
          case 'drill':
            stopConsume(event)
            if (state.space === 'workspace') drillHighlighted()
            return
          case 'sync':
            scheduleSync()
            return
          default:
            return
        }
      }

      function onPointerDown(event) {
        if (!state.open || menu === null) return
        if (event.target !== null && menu.contains(event.target)) return
        close()
      }

      function onSelectionChange() {
        if (state.open && !internalEdit && !compositionActive) scheduleSync()
      }

      function onWindowBlur() {
        resetComposition()
        if (state.open) close()
      }

      function mount() {
        if (mounted) return () => {}
        mounted = true
        disposed = false
        lastCwd = clientCwd()
        cwdSeen = true
        window.addEventListener('keydown', onKeydown, true)
        window.addEventListener('compositionstart', onCompositionStart, true)
        window.addEventListener('compositionend', onCompositionEnd, true)
        window.addEventListener('blur', onWindowBlur)
        document.addEventListener('pointerdown', onPointerDown, true)
        document.addEventListener('selectionchange', onSelectionChange)
        const facadeObject = facade()
        if (facadeObject?.state?.subscribe !== undefined) {
          unsubs.push(facadeObject.state.subscribe(handleFacadeUpdate))
        }
        try {
          const sessions = service('sessions')
          const binding = sessions?.binding?.(sessionId)
          const face = binding?.session?.projections?.faceOf?.('workingDirectory')
          if (face?.subscribe !== undefined) unsubs.push(face.subscribe(syncCwd))
          if (sessions?.list?.subscribe !== undefined) unsubs.push(sessions.list.subscribe(syncCwd))
          if (binding?.eventSource?.subscribe !== undefined) {
            unsubs.push(binding.eventSource.subscribe(onSessionWindowChange))
          }
        } catch {}
        try {
          const native = nativeController()
          if (native?.menu?.subscribe !== undefined) {
            unsubs.push(native.menu.subscribe(() => {
              try {
                if (state.open && native.menu.getSnapshot().open === true) close()
              } catch {}
            }))
          }
        } catch {}
        return () => {
          disposed = true
          mounted = false
          pendingAmp = false
          pendingPick = null
          pendingMemory = null
          detachedTransition = false
          if (pendingAmpTimer !== null) clearTimeout(pendingAmpTimer)
          if (syncTimer !== null) clearTimeout(syncTimer)
          pendingAmpTimer = null
          syncTimer = null
          cancelNetwork()
          cancelReplyNetwork()
          resetComposition()
          window.removeEventListener('keydown', onKeydown, true)
          window.removeEventListener('compositionstart', onCompositionStart, true)
          window.removeEventListener('compositionend', onCompositionEnd, true)
          window.removeEventListener('blur', onWindowBlur)
          document.removeEventListener('pointerdown', onPointerDown, true)
          document.removeEventListener('selectionchange', onSelectionChange)
          for (const off of unsubs.splice(0)) {
            try { off?.() } catch {}
          }
          visitedDirs = []
          restoreFocus = null
          lastWorkspaceHighlight = undefined
          state = closedState()
        }
      }

      return {
        subscribe,
        getSnapshot,
        mount,
        setAnchor,
        setMenu,
        hoverAt,
        pickAt,
        drillAt,
        goToDepth,
        cycleMode,
        toggleSpace,
        retryReplies,
      }
    }

    /* ------------------------------------------------------------------ */
    /* Rendering                                                           */
    /* ------------------------------------------------------------------ */

    function overlayTopMargin(min) {
      try {
        const root = document.documentElement
        const clearance = Number.parseFloat(getComputedStyle(root).getPropertyValue('--dsh-frame-top-clearance'))
        if (Number.isNaN(clearance)) return min
        return Math.max(min, (root.hasAttribute('data-fullscreen') ? 0 : clearance) + 20)
      } catch {
        return min
      }
    }

    function FileIcon() {
      return h('svg', { width: 14, height: 14, viewBox: '0 0 16 16', fill: 'none', 'aria-hidden': true },
        h('path', { vectorEffect: 'non-scaling-stroke', d: 'M4.9375 5.90295H11.0625', stroke: 'currentColor' }),
        h('path', { vectorEffect: 'non-scaling-stroke', d: 'M4.9375 9.02991H8.27841', stroke: 'currentColor' }),
        h('path', { d: 'M12.5 1.32617C13.3039 1.32617 14 1.95171 14 2.77637V13.2246C13.9996 14.0489 13.3036 14.6738 12.5 14.6738H3.5C2.69637 14.6738 2.00042 14.0489 2 13.2246V2.77637C2 1.95171 2.69613 1.32617 3.5 1.32617H12.5ZM3.5 2.32617C3.1993 2.32617 3 2.55186 3 2.77637V13.2246C3.00044 13.4489 3.19963 13.6738 3.5 13.6738H12.5C12.8004 13.6738 12.9996 13.4489 13 13.2246V2.77637C13 2.55186 12.8007 2.32617 12.5 2.32617H3.5Z', fill: 'currentColor' }))
    }

    function FolderIcon() {
      return h('svg', { width: 14, height: 14, viewBox: '0 0 16 16', fill: 'none', 'aria-hidden': true },
        h('path', { vectorEffect: 'non-scaling-stroke', d: 'M1.50439 3.11059C1.50439 2.55831 1.95211 2.1106 2.50439 2.1106H5.43389C5.67773 2.1106 5.91318 2.19969 6.09593 2.36113L7.71649 3.79265C7.89924 3.95409 8.1347 4.04319 8.3785 4.04319H13.4958C14.0481 4.04319 14.4958 4.4909 14.4958 5.04319V12.8894C14.4958 13.4417 14.0481 13.8894 13.4958 13.8894H2.50439C1.95211 13.8894 1.50439 13.4417 1.50439 12.8894V4.04319V3.11059Z', stroke: 'currentColor' }),
        h('path', { vectorEffect: 'non-scaling-stroke', d: 'M3.63501 7.66614H12.3647', stroke: 'currentColor' }))
    }

    function ChevronIcon({ size = 12 }) {
      return h('svg', { width: size, height: size, viewBox: '0 0 12 12', fill: 'none', 'aria-hidden': true },
        h('path', { d: 'M4.5 2.75 7.75 6 4.5 9.25', stroke: 'currentColor', strokeWidth: 1.2, strokeLinecap: 'round', strokeLinejoin: 'round' }))
    }

    function AmpPickerView(props) {
      const [anchorElement, setAnchorElement] = React.useState(null)
      const [menuElement, setMenuElement] = React.useState(null)
      const controllerRef = React.useRef(null)
      if (controllerRef.current === null) controllerRef.current = createPickerController(props.ctx, props)
      const controller = controllerRef.current
      const rawState = React.useSyncExternalStore(controller.subscribe, controller.getSnapshot, controller.getSnapshot)
      const state = activeView(rawState)
      const menuRef = React.useRef(null)
      const viewportRef = React.useRef(null)
      const [maxHeight, setMaxHeight] = React.useState(MAX_HEIGHT)
      const [overflowBelow, setOverflowBelow] = React.useState(false)
      const translate = typeof props.t === 'function' ? props.t : props.ctx.locale.bind(NS)
      const t = (key, params) => {
        try {
          return translate(key, params)
        } catch {
          return key
        }
      }
      const setAnchorRef = React.useCallback((element) => {
        setAnchorElement(element)
        controller.setAnchor(element)
      }, [controller])
      const setMenuRef = React.useCallback((element) => {
        menuRef.current = element
        setMenuElement(element)
        controller.setMenu(element)
      }, [controller])
      React.useEffect(() => controller.mount(), [controller])
      React.useEffect(() => {
        if (menuElement === null) return undefined
        controller.setMenu(menuElement)
        return undefined
      }, [controller, menuElement])
      React.useLayoutEffect(() => {
        if (!state.open || menuRef.current === null) return undefined
        const element = menuRef.current
        const fit = () => {
          const bottom = element.getBoundingClientRect().bottom
          setMaxHeight(Math.min(MAX_HEIGHT, Math.max(0, bottom - overlayTopMargin(TOP_MARGIN))))
        }
        fit()
        window.addEventListener('resize', fit)
        window.addEventListener('scroll', fit, true)
        return () => {
          window.removeEventListener('resize', fit)
          window.removeEventListener('scroll', fit, true)
        }
      }, [state.open, state.space, state.items, state.query, state.segments, state.status, state.showLoading, state.mode])
      const updateOverflow = React.useCallback(() => {
        const viewport = viewportRef.current
        setOverflowBelow(viewport !== null && viewport.scrollTop + viewport.clientHeight < viewport.scrollHeight - 1)
      }, [])
      React.useLayoutEffect(() => {
        updateOverflow()
      }, [state, maxHeight, updateOverflow])
      React.useEffect(() => {
        if (!state.open) return
        const id = `amp-picker-option-${state.highlight}`
        const element = document.getElementById(id)
        element?.scrollIntoView?.({ block: 'nearest' })
      }, [state.open, state.space, state.highlight, state.items, state.query, state.status, state.ranking, state.mode])

      const stats = listingStats(state)
      const visible = stats.items
      const waiting = state.pendingPick !== null
      const replyFiles = state.space === 'reply-files'
      const replyBlocked = replyFiles && state.status === 'ready' && state.selectable === false
      const replyError = replyFiles && state.error !== null && state.error !== undefined
      const replyNeedsRetry = replyFiles && (state.status === 'error' || replyBlocked)
      const replyRetrying = replyFiles && state.refreshing === true && state.selectable === false
      const showRetryButton = replyNeedsRetry && !replyRetrying
      const evidenceReady = state.status === 'ready' && !state.ranking
        && typeof state.query === 'string' && state.query !== ''
      const retryButton = () => showRetryButton ? h('button', {
        type: 'button',
        tabIndex: -1,
        className: 'amp-picker-retry',
        title: t('action.retry'),
        'aria-label': t('action.retry'),
        onMouseDown: (event) => {
          event.preventDefault()
          event.stopPropagation()
          controller.retryReplies()
        },
      }, t('action.retry')) : null
      let body = null
      if (state.status === 'loading' || (state.open && state.showLoading && state.status !== 'ready')) {
        if (state.showLoading || state.status === 'loading') {
          body = state.showLoading
            ? h('div', { role: 'status', 'aria-label': t(replyFiles ? 'aria.loadingReplies' : 'aria.loading'), className: 'amp-picker-loading' },
              h('div', { className: 'amp-picker-skeleton-row' }, h('span', { className: 'amp-picker-skeleton-bar', style: { width: '32%' } })),
              h('div', { className: 'amp-picker-skeleton-row' }, h('span', { className: 'amp-picker-skeleton-bar', style: { width: '48%' } })))
            : null
        }
      } else if (state.status === 'error') {
        body = h('div', { role: 'status', className: 'amp-picker-status amp-picker-error' },
          h('span', null, t(errorKey(state.error, replyFiles))),
          retryButton())
      } else if (state.status === 'ready' && visible.length === 0) {
        body = replyError
          ? h('div', { role: 'status', className: 'amp-picker-status amp-picker-error' },
            h('span', null, t('error.replyStale')),
            retryButton())
          : h('div', { role: 'status', className: 'amp-picker-status' }, t(emptyKeyFor(state)))
      } else if (visible.length > 0) {
        body = visible.map((item, index) => {
          const active = index === state.highlight
          const directory = item.kind === 'directory'
          const label = replyFiles ? item.displayPath : (directory ? `${item.name}/` : item.name)
          const hint = item.symlink ? t('symlink') : undefined
          const view = itemView(state, item, active, stats)
          return h('button', {
            key: `${item.absolute}:${index}`,
            id: `amp-picker-option-${index}`,
            type: 'button',
            role: 'option',
            tabIndex: -1,
            'aria-selected': active,
            'aria-disabled': waiting || replyBlocked || undefined,
            className: `${view.className}${replyBlocked ? ' amp-picker-item-blocked' : ''}`,
            onMouseDown: (event) => {
              event.preventDefault()
              controller.pickAt(index)
            },
            onMouseMove: active ? undefined : () => controller.hoverAt(index),
          },
          h('span', { className: 'amp-picker-item-icon', 'aria-hidden': true }, directory ? h(FolderIcon) : h(FileIcon)),
          h('span', { className: 'amp-picker-item-name', title: label, 'aria-hidden': true },
            ...view.parts.map((part, partIndex) => {
              if (part.matched) {
                return h('mark', { key: `part-${partIndex}`, className: 'amp-picker-name-mark' }, part.text)
              }
              return h('span', {
                key: `part-${partIndex}`,
                className: `amp-picker-name-part${part.ellipsis ? ' amp-picker-name-ellipsis' : ''}`,
              }, part.text)
            })),
          h('span', { className: 'amp-picker-sr' }, label),
          view.matched ? h('span', { className: 'amp-picker-sr' }, t(replyFiles ? 'aria.matchedPath' : 'aria.matched')) : null,
          hint !== undefined ? h('span', { className: 'amp-picker-item-description' }, hint) : null,
          directory && item.drillable === true
            ? h('span', { className: 'amp-picker-trailing' },
              h('kbd', { className: 'amp-picker-drill-hint', 'aria-hidden': true }, 'Tab / →'),
              h('span', { className: 'amp-picker-drill-hint-text', 'aria-hidden': true }, t('drill.hint')),
              h('span', {
                role: 'button',
                'aria-label': t('aria.drill'),
                className: 'amp-picker-drill',
                onMouseDown: (event) => {
                  event.preventDefault()
                  event.stopPropagation()
                  controller.drillAt(index)
                },
              }, h(ChevronIcon, { size: 12 })))
            : null)
        })
      }

      const crumbs = state.segments.length > 0
        ? h('nav', { className: 'amp-picker-crumbs', 'aria-label': t('aria.crumbs') },
          ...[-1, ...state.segments.keys()].map((index) => {
            const depth = index + 1
            const current = depth === state.segments.length
            const label = index < 0 ? (state.rootName || t('crumb.workspace')) : state.segments[index]
            const children = []
            if (index >= 0) children.push(h('span', { key: 'sep', className: 'amp-picker-crumb-separator', 'aria-hidden': true }, h(ChevronIcon, { size: 10 })))
            children.push(h('button', {
              key: 'crumb',
              type: 'button',
              className: `amp-picker-crumb${current ? ' amp-picker-crumb-current' : ''}`,
              'aria-current': current ? 'location' : undefined,
              disabled: current || waiting,
              onMouseDown: (event) => {
                event.preventDefault()
                if (!current) controller.goToDepth(depth)
              },
            }, label))
            return h(React.Fragment, { key: `${depth}:${label}` }, ...children)
          }))
        : null

      const activeId = state.status === 'ready' && visible.length > 0 ? `amp-picker-option-${state.highlight}` : undefined
      const spaceName = t(replyFiles ? 'space.replyFiles' : 'space.workspace')
      const spaceKey = 'Ctrl+Shift+M'
      const spaceText = t('space.display', { space: spaceName, key: spaceKey })
      const spaceLabel = t('space.aria', { space: spaceName, key: spaceKey })
      const spaceCompact = t('space.compact', { space: spaceName, key: spaceKey })
      const modeName = t(`mode.${state.mode}`)
      const modeKey = 'Ctrl+M'
      const modeText = t('mode.display', { mode: modeName, key: modeKey })
      const modeLabel = t('mode.aria', { mode: modeName, key: modeKey })
      const modeCompact = t('mode.compact', { mode: modeName, key: modeKey })
      const legendText = waiting
        ? t('legend.waiting')
        : t(replyFiles ? (replyNeedsRetry ? 'legend.replyRetry' : 'legend.replyFiles') : 'legend')
      const listboxLabel = replyFiles
        ? t('aria.listbox.replyFiles')
        : (state.mode === 'directories'
          ? t('aria.listbox.directories')
          : state.mode === 'files' ? t('aria.listbox.files') : t('aria.listbox'))
      let announcement = ''
      if (state.open) {
        const prefixAnnouncement = replyFiles
          ? t('announce.space', { space: spaceName })
          : t('announce.mode', { mode: modeName })
        let detail = ''
        if (waiting) detail = t('aria.waitingInsert', { name: state.pendingPick })
        else if (state.ranking) detail = t('announce.ranking')
        else if (state.status === 'loading' || (state.showLoading && state.status !== 'ready')) {
          detail = t(replyFiles ? 'aria.loadingReplies' : 'aria.loading')
        } else if (state.status === 'error') detail = t(errorKey(state.error, replyFiles))
        else if (replyRetrying) detail = t('footer.reply.checking')
        else if (replyFiles && replyError) {
          detail = t(state.status === 'ready' ? 'error.replyStale' : 'error.replyReadFailed')
        } else if (replyFiles && state.showRefreshing) detail = t('footer.reply.checking')
        else if (state.status === 'ready') {
          if (visible.length === 0) detail = t(emptyKeyFor(state))
          else {
            const current = visible[Math.min(state.highlight, visible.length - 1)]
            const currentMatched = evidenceReady && (replyFiles
              ? matchPathRanges(current.displayPath, state.query).length > 0
              : matchRanges(current.name, state.query).length > 0)
            detail = t(currentMatched ? 'announce.itemMatched' : 'announce.item', {
              name: replyFiles ? current.displayPath : (current.kind === 'directory' ? `${current.name}/` : current.name),
              index: state.highlight + 1,
              total: visible.length,
            })
          }
        }
        announcement = detail === '' ? prefixAnnouncement : `${prefixAnnouncement} ${detail}`
      }
      const notice = footerNotice(state)
      let noticeText = notice === null ? null : t(notice.key, notice.params)
      if (replyFiles) {
        if (replyRetrying) noticeText = t('footer.reply.checking')
        else if (replyError) noticeText = t(state.status === 'ready' ? 'error.replyStale' : 'error.replyReadFailed')
        else if (state.showRefreshing) noticeText = t('footer.reply.checking')
      }
      const panel = state.open
        ? h('div', {
          ref: setMenuRef,
          className: 'amp-picker-menu',
          style: { maxHeight },
          role: 'presentation',
          'data-amp-picker-menu': '',
          'data-space': state.space,
          'data-waiting': waiting || undefined,
          'data-reply-blocked': replyBlocked || undefined,
          'data-overflow-below': overflowBelow || undefined,
          onMouseDown: (event) => {
            const target = event.target
            if (target !== null && typeof target.closest === 'function'
              && (target.closest('.amp-picker-foot') !== null || target.closest('.amp-picker-status') !== null || target.closest('.amp-picker-loading') !== null)) {
              event.preventDefault()
            }
          },
        },
        h('span', { className: 'amp-picker-material', 'aria-hidden': true }),
        h('span', { className: 'amp-picker-sr', role: 'status', 'aria-live': 'polite', 'aria-atomic': 'true' }, announcement),
        crumbs,
        h('div', {
          ref: viewportRef,
          className: `amp-picker-viewport${state.ranking ? ' amp-picker-viewport-pending' : ''}`,
          role: 'listbox',
          'aria-label': listboxLabel,
          'aria-activedescendant': activeId,
          'aria-busy': state.status === 'loading' || state.pending || state.ranking || state.refreshing || undefined,
          'aria-disabled': waiting || replyNeedsRetry || undefined,
          onScroll: updateOverflow,
        }, body),
        h('div', {
          className: 'amp-picker-foot',
          role: 'group',
          'aria-label': [spaceLabel, replyFiles ? null : modeLabel, noticeText, legendText].filter(Boolean).join(' '),
        },
          h('button', {
            type: 'button',
            tabIndex: -1,
            disabled: waiting,
            className: 'amp-picker-space',
            title: spaceText,
            'aria-label': spaceLabel,
            onMouseDown: (event) => {
              event.preventDefault()
              event.stopPropagation()
              controller.toggleSpace()
            },
          }, spaceCompact),
          replyFiles ? null : h('button', {
            type: 'button',
            tabIndex: -1,
            disabled: waiting,
            className: 'amp-picker-mode',
            title: modeText,
            'aria-label': modeLabel,
            onMouseDown: (event) => {
              event.preventDefault()
              event.stopPropagation()
              controller.cycleMode()
            },
          }, modeCompact),
          showRetryButton
            ? h('div', { className: 'amp-picker-footer amp-picker-footer-error', title: noticeText ?? '' },
              noticeText === null ? null : h('span', null, noticeText),
              retryButton())
            : noticeText === null ? null : h('div', { className: 'amp-picker-footer', title: noticeText }, noticeText),
          h('div', { className: 'amp-picker-legend', title: legendText }, legendText)))
        : null

      return h(React.Fragment, null,
        h('span', { ref: setAnchorRef, className: 'amp-picker-anchor', 'aria-hidden': true }),
        panel)
    }

    const CSS = `
.amp-picker-anchor { display: none !important; }
.amp-picker-menu {
  position: absolute;
  bottom: calc(100% + 4px);
  left: 0;
  right: 0;
  z-index: 100;
  box-sizing: border-box;
  max-height: 400px;
  overflow: hidden;
  isolation: isolate;
  padding: 4px;
  display: flex;
  flex-direction: column;
  border: 0;
  border-radius: var(--dsw-radius-lg, 12px);
  background: transparent;
  box-shadow: var(--dsw-elevation-prominent, 0 8px 24px rgba(0, 0, 0, 0.16));
  font-family: inherit;
  font-size: 13px;
  line-height: 20px;
  color: var(--dsw-alias-label-primary);
  text-align: left;
  --dsh-scrollbar-thumb: var(--dsw-alias-scrollbar-bg-l2);
  --dsh-scrollbar-thumb-hover: var(--dsw-alias-scrollbar-hover-l2);
  --dsh-scrollbar-width: 6px;
  --dsh-scrollbar-thumb-border: 2px;
  --dsh-scrollbar-track-margin: 12px;
}
.amp-picker-material {
  position: absolute;
  inset: 0;
  z-index: -1;
  border-radius: inherit;
  background: var(--dsw-menu-surface-fill, var(--dsw-specific-menu, var(--dsw-alias-bg-base)));
  -webkit-backdrop-filter: var(--dsw-menu-backdrop-filter, none);
  backdrop-filter: var(--dsw-menu-backdrop-filter, none);
  pointer-events: none;
}
.amp-picker-menu[data-overflow-below]::after {
  content: '';
  position: absolute;
  right: 14px;
  bottom: 4px;
  left: 4px;
  height: 16px;
  background: linear-gradient(to bottom, transparent, var(--dsw-specific-menu, var(--dsw-menu-surface-fill)));
  pointer-events: none;
  z-index: 1;
}
.amp-picker-viewport {
  display: flex;
  flex-direction: column;
  min-height: 0;
  overflow-y: auto;
}
.amp-picker-menu[data-waiting] .amp-picker-item { cursor: default; }
.amp-picker-menu[data-reply-blocked] .amp-picker-item { cursor: default; }
.amp-picker-item {
  position: relative;
  display: flex;
  align-items: center;
  gap: 6px;
  width: 100%;
  min-height: 34px;
  padding: 6px 8px;
  border: none;
  border-radius: var(--dsw-radius-md, 8px);
  background: transparent;
  cursor: pointer;
  font-family: inherit;
  font-size: 13px;
  line-height: 20px;
  color: var(--dsw-alias-label-primary);
  text-align: left;
}
.amp-picker-item-matched { color: var(--dsw-alias-label-primary); }
.amp-picker-item-matched::before {
  content: '';
  position: absolute;
  inset-block: 8px;
  inset-inline-start: 2px;
  width: 0;
  border-inline-start: 2px solid var(--dsw-alias-state-business-primary);
  border-radius: 999px;
  pointer-events: none;
}
.amp-picker-item-unmatched { color: var(--dsw-alias-label-secondary); }
.amp-picker-item-unmatched .amp-picker-item-icon { color: currentColor; }
.amp-picker-item-active {
  background: var(--dsw-alias-interactive-bg-hover, rgba(127, 127, 127, 0.12));
  color: var(--dsw-alias-label-primary);
}
.amp-picker-item-pending { opacity: 0.6; }
.amp-picker-item-icon {
  display: inline-flex;
  flex: none;
  width: 14px;
  height: 14px;
  align-items: center;
  justify-content: center;
  color: var(--dsw-alias-menu-icon, var(--dsw-alias-label-primary));
}
.amp-picker-item-icon svg { width: 14px; height: 14px; }
.amp-picker-item-name {
  display: flex;
  align-items: center;
  flex: 0 1 auto;
  min-width: 0;
  max-width: 70%;
  overflow: hidden;
  white-space: nowrap;
}
.amp-picker-menu[data-space="reply-files"] .amp-picker-item-name { flex: 1 1 auto; max-width: 100%; }
.amp-picker-name-part {
  flex: 0 1 auto;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.amp-picker-name-ellipsis { flex: none; }
.amp-picker-name-mark {
  flex: 0 0 auto;
  box-sizing: border-box;
  min-width: 0;
  max-width: 100%;
  padding-inline: 1px;
  border-radius: 2px;
  background: color-mix(in srgb, var(--dsw-alias-state-business-primary) 16%, transparent);
  color: var(--dsw-alias-label-primary);
  font-weight: 600;
  white-space: normal;
  overflow-wrap: anywhere;
}
.amp-picker-item-description {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  text-align: right;
  color: var(--dsw-alias-label-tertiary);
  font-size: 12px;
  line-height: 18px;
}
.amp-picker-trailing {
  flex: none;
  display: inline-flex;
  align-items: center;
  gap: 3px;
  margin-left: auto;
}
.amp-picker-drill-hint-text { display: none; color: var(--dsw-alias-label-caption); font-size: 10px; line-height: 16px; white-space: nowrap; }
.amp-picker-drill-hint {
  display: none;
  padding: 0 4px;
  border-radius: var(--dsw-radius-xs, 4px);
  background: var(--dsw-alias-interactive-bg-hover, rgba(127, 127, 127, 0.12));
  color: var(--dsw-alias-label-caption);
  font-family: inherit;
  font-size: 10px;
  line-height: 16px;
}
.amp-picker-item-active .amp-picker-drill-hint-text,
.amp-picker-item-active .amp-picker-drill-hint { display: inline-flex; }
.amp-picker-drill {
  flex: none;
  display: inline-grid;
  place-items: center;
  width: 18px;
  height: 18px;
  border-radius: var(--dsw-radius-xs, 4px);
  color: var(--dsw-alias-menu-icon, var(--dsw-alias-label-primary));
}
@media (hover: hover) {
  .amp-picker-drill:hover { background: var(--dsw-alias-interactive-bg-hover); color: var(--dsw-alias-label-primary); }
  .amp-picker-crumb:not(:disabled):hover { background: var(--dsw-alias-interactive-bg-hover); color: var(--dsw-alias-label-primary); }
}
.amp-picker-crumbs {
  flex: none;
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 2px;
  padding: 3px 3px 5px;
  margin-bottom: 2px;
  border-bottom: 0.5px solid var(--dsw-alias-border-l1);
}
.amp-picker-crumb {
  flex: 0 1 auto;
  max-width: 40%;
  overflow: hidden;
  padding: 2px 5px;
  border: none;
  border-radius: var(--dsw-radius-sm, 6px);
  background: transparent;
  color: var(--dsw-alias-label-tertiary);
  cursor: pointer;
  font-family: inherit;
  font-size: 11px;
  line-height: 16px;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.amp-picker-crumb-current, .amp-picker-crumb-current:hover { background: transparent; color: var(--dsw-alias-label-primary); cursor: default; }
.amp-picker-crumb-separator { flex: none; display: inline-flex; color: var(--dsw-alias-menu-icon); }
.amp-picker-status {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  min-height: 34px;
  padding: 7px 8px;
  box-sizing: border-box;
  color: var(--dsw-alias-label-tertiary);
  font-size: 13px;
  line-height: 20px;
}
.amp-picker-error { color: var(--dsw-alias-label-tertiary); }
.amp-picker-retry {
  flex: none;
  margin: 0;
  padding: 1px 6px;
  border: none;
  border-radius: var(--dsw-radius-sm, 6px);
  background: var(--dsw-alias-interactive-bg-hover, rgba(127, 127, 127, 0.1));
  color: var(--dsw-alias-label-secondary, var(--dsw-alias-label-primary));
  cursor: pointer;
  font-family: inherit;
  font-size: 11px;
  line-height: 16px;
  white-space: nowrap;
}
@media (hover: hover) {
  .amp-picker-retry:hover { color: var(--dsw-alias-label-primary); background: var(--dsw-alias-interactive-bg-hover); }
}
.amp-picker-sr {
  position: absolute;
  width: 1px;
  height: 1px;
  padding: 0;
  margin: -1px;
  overflow: hidden;
  clip: rect(0, 0, 0, 0);
  white-space: nowrap;
  border: 0;
}
.amp-picker-foot {
  flex: none;
  display: flex;
  flex-wrap: nowrap;
  align-items: center;
  gap: 10px;
  box-sizing: border-box;
  height: 28px;
  min-width: 0;
  margin-top: 2px;
  padding: 4px 8px 3px;
  border-top: 0.5px solid var(--dsw-alias-border-l1);
}
.amp-picker-mode,
.amp-picker-space {
  flex: none;
  display: inline-flex;
  align-items: center;
  box-sizing: border-box;
  margin: 0;
  padding: 1px 6px;
  border: none;
  border-radius: var(--dsw-radius-sm, 6px);
  background: var(--dsw-alias-interactive-bg-hover, rgba(127, 127, 127, 0.1));
  color: var(--dsw-alias-label-secondary, var(--dsw-alias-label-primary));
  cursor: pointer;
  font-family: inherit;
  font-size: 11px;
  line-height: 16px;
  text-align: left;
  white-space: nowrap;
}
@media (hover: hover) {
  .amp-picker-mode:hover,
  .amp-picker-space:hover { color: var(--dsw-alias-label-primary); background: var(--dsw-alias-interactive-bg-hover); }
}
.amp-picker-footer {
  flex: 0 1 auto;
  min-width: 0;
  padding: 0;
  overflow: hidden;
  color: var(--dsw-alias-label-secondary);
  font-size: 11px;
  line-height: 16px;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.amp-picker-footer-error {
  display: flex;
  align-items: center;
  gap: 6px;
}
.amp-picker-footer-error > span {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.amp-picker-legend {
  flex: 1 1 0;
  min-width: 0;
  padding: 0;
  overflow: hidden;
  color: var(--dsw-alias-label-tertiary);
  font-size: 11px;
  line-height: 16px;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.amp-picker-skeleton-row { display: flex; align-items: center; box-sizing: border-box; min-height: 34px; padding: 6px 8px; }
.amp-picker-skeleton-bar {
  display: block;
  height: 18px;
  border-radius: var(--dsw-radius-xs, 4px);
  background: var(--dsw-alias-bg-skeleton);
  animation: amp-picker-skeleton 2s cubic-bezier(0.36, 0, 0.64, 1) infinite;
}
@keyframes amp-picker-skeleton { 0% { opacity: 1; } 40% { opacity: 0.6; } 80%, 100% { opacity: 1; } }
@media (prefers-reduced-motion: reduce) { .amp-picker-skeleton-bar { animation: none; } }
`

    return {
      inject: ['slots', 'conversation', 'sessions', 'inputTriggers', 'locale'],
      apply(ctx) {
        ctx.effect(() => ctx.locale.register(NS, { zh, en }), 'amp-picker: dictionaries')
        let style = document.head.querySelector('style[data-plugin-css="amp-picker"]')
        if (style === null) {
          style = document.createElement('style')
          style.dataset.pluginCss = 'amp-picker'
          document.head.appendChild(style)
        }
        style.textContent = CSS
        ctx.effect(() => () => {
          try { style.remove() } catch {}
        }, 'amp-picker: styles')
        ctx.effect(() => ctx.slots.inject('conversation.input.overlay', () => ctx.slots.register({
          name: 'conversation.input.overlay',
          id: 'amp-picker',
          order: -10,
          locale: NS,
          inject: () => ({ ctx }),
        }, AmpPickerView)), 'amp-picker: composer overlay')
      },
      __test: {
        NS, zh, en, MODES, compareNames, compareEntries, rankEntries, nextMode,
        parseAmpToken, isInsideCode, formatMention, samePath, listingStats,
        normalizeLocalPath, folderSegmentsInRoot, parentLocalDirectory, localPathAtDepth, normalizeDirectoryMemory,
        indexOfPath, upwardFocus, createPickerController,
        foldKeyword, matchRanges, foldPathKeyword, matchPathRanges, replyDisplayPath,
        rankReplyEntries, normalizeReplyListing, hasEligibleTurnEnd,
        nameParts, previewNameParts, previewReplyPathParts, itemView, footerNotice,
        visibleFor, emptyKeyFor, keyCommand, normalizeListing, closedState,
        closedReplyState, activeView, NAME_PREVIEW_LIMIT,
      },
    }
  },
})
