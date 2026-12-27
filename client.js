// The module factory id MUST equal package.json's name. DSH matches this id
// against the package name it mounts; a mismatch silently drops the client half.
window.__ModuleLoader__.load({
  id: '@pipefactory/dsh-plugin-amp-picker',
  factory(require) {
    const React = require('react')
    const h = React.createElement

    const NS = 'amp-picker'
    const ROUTE = '/api/amp-picker.list'
    const DISPLAY_LIMIT = 500
    const LOAD_DELAY_MS = 80
    const MAX_HEIGHT = 400
    const TOP_MARGIN = 84
    const MAX_LOCAL_CACHE = 64
    const NAME_PREVIEW_LIMIT = 48
    const MODES = Object.freeze(['all', 'directories', 'files'])

    const zh = {
      'aria.listbox': '文件和文件夹',
      'aria.listbox.directories': '文件夹',
      'aria.listbox.files': '文件',
      'aria.crumbs': '当前文件夹路径',
      'aria.drill': '进入文件夹',
      'aria.loading': '正在读取文件夹',
      'aria.matched': '名称包含关键词',
      'announce.item': '{name}，第 {index} 项，共 {total} 项',
      'announce.itemMatched': '{name}，名称包含关键词，第 {index} 项，共 {total} 项',
      'announce.ranking': '正在调整顺序…',
      'announce.mode': '显示模式：{mode}',
      'crumb.workspace': '工作区',
      'drill.hint': '下钻',
      'legend': 'Tab 下钻 · ← 返回 · Enter 选择 · Esc 关闭',
      'mode.all': '目录+文件',
      'mode.directories': '仅目录',
      'mode.files': '仅文件',
      'mode.compact': '{mode} · {key}',
      'mode.display': '模式：{mode} · {key} 切换',
      'mode.aria': '显示模式：{mode}；按 {key} 切换',
      'loading': '正在读取文件夹…',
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
      'error.NOT_FOUND': '此文件夹已不存在',
      'error.NOT_DIRECTORY': '此路径不是文件夹',
      'error.ACCESS_DENIED': '无法读取此文件夹（没有访问权限）',
      'error.WORKSPACE_UNAVAILABLE': '当前工作区不可用',
      'error.REMOTE_WORKSPACE_UNSUPPORTED': '当前会话使用非本机工作区，暂不支持',
      'error.SYMLINK_NOT_ALLOWED': '不进入符号链接或 junction',
      'error.READ_FAILED': '无法读取此文件夹',
    }

    const en = {
      'aria.listbox': 'Files and folders',
      'aria.listbox.directories': 'Folders',
      'aria.listbox.files': 'Files',
      'aria.crumbs': 'Current folder path',
      'aria.drill': 'Open folder',
      'aria.loading': 'Reading folder',
      'aria.matched': 'name contains the keyword',
      'announce.item': '{name}, item {index} of {total}',
      'announce.itemMatched': '{name}, name contains the keyword, item {index} of {total}',
      'announce.ranking': 'Reordering…',
      'announce.mode': 'Display mode: {mode}',
      'crumb.workspace': 'Workspace',
      'drill.hint': 'open',
      'legend': 'Tab open · ← back · Enter select · Esc close',
      'mode.all': 'Folders + files',
      'mode.directories': 'Folders only',
      'mode.files': 'Files only',
      'mode.compact': '{mode} · {key}',
      'mode.display': 'Mode: {mode} · {key} to switch',
      'mode.aria': 'Display mode: {mode}; press {key} to switch',
      'loading': 'Reading folder…',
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
      'error.NOT_FOUND': 'This folder no longer exists',
      'error.NOT_DIRECTORY': 'This path is not a folder',
      'error.ACCESS_DENIED': 'This folder cannot be read (permission denied)',
      'error.WORKSPACE_UNAVAILABLE': 'The current workspace is unavailable',
      'error.REMOTE_WORKSPACE_UNSUPPORTED': 'This session uses a non-local workspace, which is not supported yet',
      'error.SYMLINK_NOT_ALLOWED': 'Symbolic links and junctions are not entered',
      'error.READ_FAILED': 'This folder could not be read',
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
      const evidenceReady = state.status === 'ready' && state.ranking !== true
        && typeof state.query === 'string' && state.query !== ''
      const hasMatches = evidenceReady && stats.matchTotal > 0
      const ranges = evidenceReady ? matchRanges(item.name, state.query) : []
      const matched = ranges.length > 0
      const parts = matched ? previewNameParts(item.name, ranges) : nameParts(item.name, [])
      if (item.kind === 'directory') parts.push({ text: '/', matched: false, ellipsis: false })
      const classes = ['amp-picker-item']
      if (active) classes.push('amp-picker-item-active')
      if (state.ranking) classes.push('amp-picker-item-pending')
      if (matched) classes.push('amp-picker-item-matched')
      else if (hasMatches && !active) classes.push('amp-picker-item-unmatched')
      return { ranges, matched, dimmed: hasMatches && !matched && !active, parts, className: classes.join(' ') }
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

    function samePath(a, b) {
      if (typeof a !== 'string' || typeof b !== 'string') return false
      const normalize = value => value.replace(/\//g, '\\').replace(/\\+$/u, '').toLocaleLowerCase()
      return normalize(a) === normalize(b)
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
      if (state.status !== 'ready') return { items: [], total: 0, matchTotal: 0 }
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
      if (state.status !== 'ready') return null
      const query = typeof state.query === 'string' ? state.query : ''
      if (state.ranking) return query === '' ? null : { key: 'footer.reordering', params: {} }

      const stats = listingStats(state)
      const total = Number.isFinite(state.modeTotal) ? state.modeTotal : stats.total
      const capped = state.capped === true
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
      const stats = listingStats(state)
      const eligibleTotal = stats.total
      if (eligibleTotal === 0) {
        if (state.directoryTotal === 0) return 'empty.dir'
        if (state.mode === 'directories') return 'empty.noDirs'
        if (state.mode === 'files') return 'empty.noFiles'
      }
      return 'empty.dir'
    }

    function errorKey(code) {
      const known = code === 'NOT_FOUND' || code === 'NOT_DIRECTORY' || code === 'ACCESS_DENIED'
        || code === 'WORKSPACE_UNAVAILABLE' || code === 'REMOTE_WORKSPACE_UNSUPPORTED'
        || code === 'SYMLINK_NOT_ALLOWED'
      return known ? `error.${code}` : 'error.READ_FAILED'
    }

    /**
     * Plain navigation keys after the controller has excluded Ctrl/Alt/Meta.
     * Plain Tab drills and is swallowed even when it cannot drill; Shift+Tab
     * keeps the previous close behavior. ArrowRight is deliberately inert.
     */
    function keyCommand(event) {
      if (event === null || typeof event !== 'object') return null
      switch (event.key) {
        case 'ArrowUp':
          return event.shiftKey === true ? 'sync' : 'up'
        case 'ArrowDown':
          return event.shiftKey === true ? 'sync' : 'down'
        case 'ArrowRight':
          return event.shiftKey === true ? 'sync' : 'swallow'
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

    /* ------------------------------------------------------------------ */
    /* Picker controller                                                   */
    /* ------------------------------------------------------------------ */

    function closedState() {
      return {
        open: false,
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

      function emit() {
        for (const listener of listeners) listener()
      }
      function set(patch) {
        state = { ...state, ...patch }
        emit()
      }
      function subscribe(listener) {
        listeners.add(listener)
        return () => { listeners.delete(listener) }
      }
      function getSnapshot() {
        return state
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

      function eventBelongsToPicker(target) {
        if (menu !== null && target !== null && target !== undefined && menu.contains(target)) return true
        return editableInCard(target)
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
        state = {
          ...closedState(),
          open: true,
          query: token.query,
          tokenStart: token.start,
          status: 'loading',
        }
        emit()
        void loadFresh([], token.query, {})
        return true
      }

      function close() {
        pendingAmp = false
        if (pendingAmpTimer !== null) {
          clearTimeout(pendingAmpTimer)
          pendingAmpTimer = null
        }
        cancelNetwork()
        visitedDirs = []
        restoreFocus = null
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
        if (!state.open) return
        cancelNetwork()
        const my = seq
        const controller = new AbortController()
        abort = controller
        const mode = state.mode
        const key = cacheKey(sessionId, segments, mode)
        const cached = cacheGet(key)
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
        if (cached !== undefined && cached.mode === mode && (cached.complete || query === '')) {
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
          if (my !== seq || !state.open || disposed || state.mode !== mode) return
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
            void loadFresh(segments, currentQuery, {})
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
          emit()
        } catch (error) {
          if (my !== seq || !state.open || disposed || error?.name === 'AbortError') return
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
        if (!state.open || state.complete) return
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
          if (my !== seq || !state.open || disposed || state.mode !== mode) return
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
          if (my !== seq || !state.open || disposed || error?.name === 'AbortError') return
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
        if (state.status === 'loading') {
          set({ query, highlight: 0 })
          return
        }
        if (state.status !== 'ready') {
          set({ query, highlight: 0 })
          return
        }
        if (state.complete) {
          set({ query, highlight: 0 })
          return
        }
        if (query === '') {
          cancelNetwork()
          state = { ...state, query: '', items: state.baseItems, matchTotal: state.modeTotal, highlight: 0, ranking: false }
          emit()
          void loadFresh(state.segments, '', { preservePath: true })
          return
        }
        void loadRanking(query)
      }

      function cycleMode() {
        if (!state.open) return
        restoreFocus = null
        state = { ...state, mode: nextMode(state.mode), highlight: 0 }
        void loadFresh(state.segments, state.query, { keepCurrent: false })
      }

      function syncTokenNow() {
        if (!state.open || internalEdit || disposed || compositionActive) return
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

      function handleFacadeUpdate() {
        if (!mounted || disposed) return
        const facadeObject = facade()
        if (facadeObject === undefined) return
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
        return visibleFor(state)
      }

      function moveHighlight(delta) {
        const items = currentVisible()
        if (items.length === 0) return
        restoreFocus = null
        const current = Math.min(Math.max(state.highlight, 0), items.length - 1)
        set({ highlight: (current + delta + items.length) % items.length })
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
        if (!state.open) return
        const destinationDepth = nextSegments.length
        const upward = destinationDepth < state.segments.length
          && nextSegments.every((segment, index) => segment === state.segments[index])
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
        const focus = upward ? upwardFocus(visitedDirs, destinationDepth) : null
        const restore = focus === null ? null : { absolute: focus, depth: destinationDepth }
        state = { ...state, segments: nextSegments, query: '', highlight: 0 }
        restoreFocus = restore
        emit()
        void loadFresh(nextSegments, '', restore === null ? {} : { restore })
      }

      function drillAt(index) {
        if (!state.open || state.status !== 'ready' || state.ranking) return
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
        if (!state.open) return
        if (state.segments.length === 0) {
          close()
          return
        }
        goTo(state.segments.slice(0, -1))
      }

      function goToDepth(depth) {
        if (!state.open || depth < 0 || depth > state.segments.length) return
        if (depth === state.segments.length) return
        goTo(state.segments.slice(0, depth))
      }

      function pickAt(index) {
        if (!state.open || state.status !== 'ready' || state.ranking) return
        const item = currentVisible()[index]
        if (item === undefined) return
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
        const mention = formatMention(item.absolute, item.kind)
        if (mention === null) return
        const reference = {
          source: 'reference',
          ref: mention,
          label: item.kind === 'directory' ? `${item.name}/` : item.name,
          appearance: item.kind === 'directory' ? 'folder' : 'file',
          clipboardText: mention,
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
        if (inserted) close()
        else scheduleSync()
      }

      function pickHighlighted() {
        pickAt(state.highlight)
      }

      function hoverAt(index) {
        if (!state.open || state.status !== 'ready') return
        const items = currentVisible()
        if (index < 0 || index >= items.length || index === state.highlight) return
        restoreFocus = null
        set({ highlight: index })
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
        if (state.open) close()
        else if (previous !== undefined && cwd !== undefined) {
          // Cache was cleared above; no visible state depends on it while closed.
        }
      }

      function onCompositionStart(event) {
        if (disposed || event === null || !editableInCard(event.target)) return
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
          if (!editableInCard(event.target)) return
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
            void loadFresh([], '', {})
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
        if (event.ctrlKey && !event.altKey && !event.metaKey && !event.shiftKey
          && (event.key === 'm' || event.key === 'M')) {
          stopConsume(event)
          if (!event.repeat) cycleMode()
          return
        }
        if (event.ctrlKey && !event.altKey && !event.metaKey && !event.shiftKey
          && event.key === 'ArrowLeft') {
          stopConsume(event)
          goToDepth(0)
          return
        }
        if (event.ctrlKey || event.altKey || event.metaKey) {
          scheduleSync()
          return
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
          case 'swallow':
            stopConsume(event)
            return
          case 'back':
            stopConsume(event)
            back()
            return
          case 'pick':
            stopConsume(event)
            pickHighlighted()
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
            drillHighlighted()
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
          if (pendingAmpTimer !== null) clearTimeout(pendingAmpTimer)
          if (syncTimer !== null) clearTimeout(syncTimer)
          pendingAmpTimer = null
          syncTimer = null
          cancelNetwork()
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
      const state = React.useSyncExternalStore(controller.subscribe, controller.getSnapshot, controller.getSnapshot)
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
      }, [state.open, state.items, state.query, state.segments, state.status, state.showLoading, state.mode])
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
      }, [state.open, state.highlight, state.items, state.query, state.status, state.ranking, state.mode])

      const stats = listingStats(state)
      const visible = stats.items
      const evidenceReady = state.status === 'ready' && !state.ranking
        && typeof state.query === 'string' && state.query !== ''
      let body = null
      if (state.status === 'loading' || (state.open && state.showLoading && state.status !== 'ready')) {
        if (state.showLoading || state.status === 'loading') {
          body = state.showLoading
            ? h('div', { role: 'status', 'aria-label': t('aria.loading'), className: 'amp-picker-loading' },
              h('div', { className: 'amp-picker-skeleton-row' }, h('span', { className: 'amp-picker-skeleton-bar', style: { width: '32%' } })),
              h('div', { className: 'amp-picker-skeleton-row' }, h('span', { className: 'amp-picker-skeleton-bar', style: { width: '48%' } })))
            : null
        }
      } else if (state.status === 'error') {
        body = h('div', { role: 'status', className: 'amp-picker-status amp-picker-error' }, t(errorKey(state.error)))
      } else if (state.status === 'ready' && visible.length === 0) {
        body = h('div', { role: 'status', className: 'amp-picker-status' }, t(emptyKeyFor(state)))
      } else if (visible.length > 0) {
        body = visible.map((item, index) => {
          const active = index === state.highlight
          const directory = item.kind === 'directory'
          const label = directory ? `${item.name}/` : item.name
          const hint = item.symlink ? t('symlink') : undefined
          const view = itemView(state, item, active, stats)
          return h('button', {
            key: `${item.absolute}:${index}`,
            id: `amp-picker-option-${index}`,
            type: 'button',
            role: 'option',
            tabIndex: -1,
            'aria-selected': active,
            className: view.className,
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
          view.matched ? h('span', { className: 'amp-picker-sr' }, t('aria.matched')) : null,
          hint !== undefined ? h('span', { className: 'amp-picker-item-description' }, hint) : null,
          directory && item.drillable === true
            ? h('span', { className: 'amp-picker-trailing' },
              h('kbd', { className: 'amp-picker-drill-hint', 'aria-hidden': true }, 'Tab'),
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
              disabled: current,
              onMouseDown: (event) => {
                event.preventDefault()
                if (!current) controller.goToDepth(depth)
              },
            }, label))
            return h(React.Fragment, { key: `${depth}:${label}` }, ...children)
          }))
        : null

      const activeId = state.status === 'ready' && visible.length > 0 ? `amp-picker-option-${state.highlight}` : undefined
      const modeName = t(`mode.${state.mode}`)
      const modeKey = 'Ctrl+M'
      const modeText = t('mode.display', { mode: modeName, key: modeKey })
      const modeLabel = t('mode.aria', { mode: modeName, key: modeKey })
      const modeCompact = t('mode.compact', { mode: modeName, key: modeKey })
      const legendText = t('legend')
      const listboxLabel = state.mode === 'directories'
        ? t('aria.listbox.directories')
        : state.mode === 'files' ? t('aria.listbox.files') : t('aria.listbox')
      let announcement = ''
      if (state.open) {
        const modeAnnouncement = t('announce.mode', { mode: modeName })
        let detail = ''
        if (state.ranking) detail = t('announce.ranking')
        else if (state.status === 'loading' || (state.showLoading && state.status !== 'ready')) detail = t('aria.loading')
        else if (state.status === 'error') detail = t(errorKey(state.error))
        else if (state.status === 'ready') {
          if (visible.length === 0) detail = t(emptyKeyFor(state))
          else {
            const current = visible[Math.min(state.highlight, visible.length - 1)]
            const currentMatched = evidenceReady && matchRanges(current.name, state.query).length > 0
            detail = t(currentMatched ? 'announce.itemMatched' : 'announce.item', {
              name: current.kind === 'directory' ? `${current.name}/` : current.name,
              index: state.highlight + 1,
              total: visible.length,
            })
          }
        }
        announcement = detail === '' ? modeAnnouncement : `${modeAnnouncement} ${detail}`
      }
      const notice = footerNotice(state)
      const noticeText = notice === null ? null : t(notice.key, notice.params)
      const panel = state.open
        ? h('div', {
          ref: setMenuRef,
          className: 'amp-picker-menu',
          style: { maxHeight },
          role: 'presentation',
          'data-amp-picker-menu': '',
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
          'aria-busy': state.status === 'loading' || state.pending || state.ranking || undefined,
          onScroll: updateOverflow,
        }, body),
        h('div', {
          className: 'amp-picker-foot',
          role: 'group',
          'aria-label': [modeLabel, noticeText, legendText].filter(Boolean).join(' '),
        },
          h('button', {
            type: 'button',
            tabIndex: -1,
            className: 'amp-picker-mode',
            title: modeText,
            'aria-label': modeLabel,
            onMouseDown: (event) => {
              event.preventDefault()
              event.stopPropagation()
              controller.cycleMode()
            },
          }, modeCompact),
          noticeText === null ? null : h('div', { className: 'amp-picker-footer', title: noticeText }, noticeText),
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
  min-height: 34px;
  padding: 7px 8px;
  box-sizing: border-box;
  color: var(--dsw-alias-label-tertiary);
  font-size: 13px;
  line-height: 20px;
}
.amp-picker-error { color: var(--dsw-alias-label-tertiary); }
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
.amp-picker-mode {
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
  .amp-picker-mode:hover { color: var(--dsw-alias-label-primary); background: var(--dsw-alias-interactive-bg-hover); }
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
        indexOfPath, upwardFocus, createPickerController,
        foldKeyword, matchRanges, nameParts, previewNameParts, itemView, footerNotice,
        visibleFor, emptyKeyFor, keyCommand, normalizeListing, closedState, NAME_PREVIEW_LIMIT,
      },
    }
  },
})
