import path from 'node:path'

/**
 * Pure rules behind the reply-files space. Nothing here reads from disk or
 * changes a session: the Host feeds committed events and raw final-answer
 * Markdown, and checks the resulting local paths before returning them.
 */

const LOCAL_DRIVE = /^[A-Za-z]:[\\/]/u
const SCHEME = /^[A-Za-z][A-Za-z0-9+.-]*:/u
const REFERENCE_DEFINITION = /^ {0,3}\[([^\]\r\n]+)\]:\s*(.+)$/u
const ELIGIBLE_TURN_END = new Set(['completed', 'max-tokens'])

/** Resolve a working directory only when it names an absolute local drive path. */
export function normalizeLocalCwd(value) {
  if (typeof value !== 'string' || !LOCAL_DRIVE.test(value)) return null
  return path.win32.resolve(value)
}

/** Lexical Win32 normalization; symlinks are intentionally not resolved. */
export function normalizeLexicalPath(value) {
  if (typeof value !== 'string' || !LOCAL_DRIVE.test(value)) return null
  return path.win32.resolve(value)
}

/** Case-insensitive identity for a lexically normalized local path. */
export function fileKey(absolute) {
  return typeof absolute === 'string' ? absolute.replace(/\//gu, '\\').toLowerCase() : ''
}

function messageText(data) {
  if (data === null || typeof data !== 'object' || data.interrupted === true) return null
  const message = data.message
  if (message === null || typeof message !== 'object' || !Array.isArray(message.content)) return null
  const texts = []
  for (const block of message.content) {
    if (block === null || typeof block !== 'object') continue
    if (block.type === 'tool-call') return null
    if (block.type === 'text' && typeof block.text === 'string' && block.text.trim() !== '') {
      texts.push(block.text)
    }
  }
  return texts.length > 0 ? texts.join('\n') : null
}

/**
 * A final reply is the latest step of a normally closed Turn whose committed
 * append-origin assistant message has visible text and no tool call. Manual
 * interruptions are deliberately stricter than DSH's preview-friendly
 * latestAnswer: a half answer is not considered final here.
 *
 * The returned entries are ordered by completion (`turn/end` seq).
 */
export function collectFinalReplies(header, events) {
  if (!Array.isArray(events)) return []
  const turns = new Map()
  let cwd = normalizeLocalCwd(header?.cwd)
  let remoteHost = false

  function turnOf(turn) {
    let entry = turns.get(turn)
    if (entry === undefined) {
      entry = { latestStep: null, messages: [], endSeq: null, endKind: null }
      turns.set(turn, entry)
    }
    return entry
  }

  for (const event of events) {
    if (event === null || typeof event !== 'object') continue
    const data = event.data ?? {}
    if (event.type === 'workspace-root/change') {
      cwd = normalizeLocalCwd(data.cwd)
      remoteHost = data.host !== undefined && data.host !== null
      continue
    }
    if (event.type === 'turn/start') {
      turnOf(data.turn)
      continue
    }
    if (event.type === 'step/start') {
      const entry = turnOf(data.turn)
      if (Number.isInteger(data.step) && (entry.latestStep === null || data.step > entry.latestStep)) {
        entry.latestStep = data.step
      }
      continue
    }
    if (event.type === 'assistant/message' && event.surfaceOp === 'append') {
      const entry = turnOf(data.turn)
      if (Number.isInteger(data.step) && (entry.latestStep === null || data.step > entry.latestStep)) {
        entry.latestStep = data.step
      }
      entry.messages.push({
        seq: event.seq,
        step: data.step,
        data,
        localCwd: remoteHost ? null : cwd,
      })
      continue
    }
    if (event.type === 'turn/end') {
      const entry = turnOf(data.turn)
      entry.endSeq = Number.isFinite(event.seq) ? event.seq : events.indexOf(event)
      entry.endKind = data.reason?.kind
    }
  }

  const replies = []
  for (const [turn, entry] of turns) {
    if (!ELIGIBLE_TURN_END.has(entry.endKind) || entry.latestStep === null || entry.endSeq === null) continue
    const candidates = entry.messages.filter(message => message.step === entry.latestStep)
    const message = candidates[candidates.length - 1]
    if (message === undefined) continue
    const text = messageText(message.data)
    if (text === null) continue
    replies.push({
      turn,
      seq: message.seq,
      endSeq: entry.endSeq,
      endKind: entry.endKind,
      text,
      localCwd: message.localCwd,
    })
  }
  replies.sort((a, b) => a.endSeq - b.endSeq)
  return replies
}

/**
 * Incremental fold for append-only Session logs. Closed turns are final;
 * touching one again makes the fold invalid so its owner can discard it and
 * rebuild from sequence zero rather than silently combining two histories.
 */
export function createReplyFold(header) {
  return {
    cwd: normalizeLocalCwd(header?.cwd),
    remoteHost: false,
    turns: new Map(),
    eventCount: 0,
  }
}

function touchedTurn(event) {
  const type = event?.type
  if (type === 'turn/start' || type === 'turn/end' || type === 'step/start'
    || (type === 'assistant/message' && event.surfaceOp === 'append')) {
    return event.data?.turn
  }
  return undefined
}

/**
 * Advance a fold by one appended batch. `updates` contains only turns that
 * closed in this batch, with mentions deduplicated in textual order. Callers
 * validate each candidate against the filesystem themselves.
 */
export function advanceReplyFold(fold, events) {
  if (!Array.isArray(events)) throw new TypeError('events must be an array')
  const closed = new Set()
  for (const [turn, entry] of fold.turns) {
    if (entry.closed) closed.add(turn)
  }
  for (const event of events) {
    const turn = touchedTurn(event)
    if (turn !== undefined && closed.has(turn)) {
      return { invalid: true, updates: [] }
    }
    if (event?.type === 'turn/end') closed.add(turn)
  }

  const updates = []
  let eventIndex = fold.eventCount
  const entryOf = (turn) => {
    let entry = fold.turns.get(turn)
    if (entry === undefined) {
      entry = {
        latestStep: null,
        messages: [],
        endSeq: null,
        endKind: null,
        closed: false,
      }
      fold.turns.set(turn, entry)
    }
    return entry
  }

  for (const event of events) {
    eventIndex += 1
    if (event === null || typeof event !== 'object') continue
    const data = event.data ?? {}
    if (event.type === 'workspace-root/change') {
      fold.cwd = normalizeLocalCwd(data.cwd)
      fold.remoteHost = data.host !== undefined && data.host !== null
      continue
    }
    if (event.type === 'turn/start') {
      entryOf(data.turn)
      continue
    }
    if (event.type === 'step/start') {
      const entry = entryOf(data.turn)
      if (Number.isInteger(data.step) && (entry.latestStep === null || data.step > entry.latestStep)) {
        entry.latestStep = data.step
      }
      continue
    }
    if (event.type === 'assistant/message' && event.surfaceOp === 'append') {
      const entry = entryOf(data.turn)
      if (Number.isInteger(data.step) && (entry.latestStep === null || data.step > entry.latestStep)) {
        entry.latestStep = data.step
      }
      entry.messages.push({
        seq: event.seq,
        step: data.step,
        text: messageText(data),
        localCwd: fold.remoteHost ? null : fold.cwd,
      })
      continue
    }
    if (event.type === 'turn/end') {
      const entry = entryOf(data.turn)
      entry.endSeq = Number.isFinite(event.seq) ? event.seq : eventIndex - 1
      entry.endKind = data.reason?.kind
      entry.closed = true
      let final = null
      if (ELIGIBLE_TURN_END.has(entry.endKind) && entry.latestStep !== null) {
        const candidates = entry.messages.filter(message => message.step === entry.latestStep)
        const message = candidates[candidates.length - 1]
        if (message !== undefined && message.text !== null) {
          final = {
            turn: data.turn,
            seq: message.seq,
            endSeq: entry.endSeq,
            endKind: entry.endKind,
            mentions: [],
          }
          const firstByPath = new Map()
          for (const occurrence of extractMentionCandidates(message.text, message.localCwd)) {
            const key = fileKey(occurrence.absolute)
            if (key === '' || firstByPath.has(key)) continue
            const mention = { key, absolute: occurrence.absolute, offset: occurrence.offset }
            firstByPath.set(key, mention)
            final.mentions.push(mention)
          }
        }
      }
      entry.messages = []
      if (final !== null) updates.push(final)
      else updates.push({ turn: data.turn, endSeq: entry.endSeq, mentions: null })
    }
  }
  fold.eventCount = eventIndex
  return { invalid: false, updates }
}

function safeDecode(value) {
  if (!/%[0-9A-Fa-f]{2}/u.test(value)) return value
  try {
    return decodeURIComponent(value)
  } catch {
    return value
  }
}

function cleanTarget(raw) {
  if (typeof raw !== 'string') return ''
  let value = raw.trim()
  if (value.startsWith('<') && value.endsWith('>')) value = value.slice(1, -1).trim()
  if (value.length >= 2 && ((value.startsWith('"') && value.endsWith('"'))
    || (value.startsWith("'") && value.endsWith("'")))) {
    value = value.slice(1, -1).trim()
  }
  if (/^file:/iu.test(value)) return value
  value = value.replace(/\\([ ()])/gu, '$1')
  const hash = value.indexOf('#')
  if (hash !== -1) value = value.slice(0, hash)
  const question = value.indexOf('?')
  if (question !== -1) value = value.slice(0, question)
  value = safeDecode(value)
  value = value.replace(/:\d+(?::\d+)?$/u, '')
  return value.trim()
}

function resolveFileUrl(raw) {
  let url
  try {
    url = new URL(raw)
  } catch {
    return null
  }
  if (url.protocol !== 'file:' || (url.hostname !== '' && url.hostname.toLowerCase() !== 'localhost')) return null
  let pathname
  try {
    pathname = decodeURIComponent(url.pathname)
  } catch {
    pathname = url.pathname
  }
  if (/^\/[A-Za-z]:/u.test(pathname)) pathname = pathname.slice(1)
  if (!LOCAL_DRIVE.test(pathname)) return null
  return path.win32.resolve(pathname.replace(/\//gu, '\\'))
}

function looksRelative(value) {
  return (value.includes('/') || value.includes('\\')) && value !== '.' && value !== '..'
}

function resolveTarget(raw, { allowBareRelative = false, cwd = null } = {}) {
  const value = cleanTarget(raw)
  if (value === '' || value === '.' || value === '..') return null
  if (/^file:/iu.test(value)) return resolveFileUrl(value)
  // Network shares and protocol-relative names are not local files.
  if (value.startsWith('\\\\') || value.startsWith('//')) return null
  if (LOCAL_DRIVE.test(value)) return path.win32.resolve(value)
  if (SCHEME.test(value)) return null
  // A single leading slash/backslash is not a complete Windows local path.
  if (value.startsWith('/') || value.startsWith('\\')) return null
  if (cwd === null || !LOCAL_DRIVE.test(cwd)) return null
  if (!allowBareRelative && !looksRelative(value)) return null
  return path.win32.resolve(cwd, value)
}

function parseLinkDestination(inner) {
  if (typeof inner !== 'string') return null
  const value = inner.trim()
  if (value === '') return null
  if (value.startsWith('<')) {
    let end = 1
    while (end < value.length) {
      if (value[end] === '>' && value[end - 1] !== '\\') return value.slice(1, end)
      end += 1
    }
    return null
  }
  return value.replace(/\s+("(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*')\s*$/u, '').trim()
}

function trimPlainToken(token) {
  let value = token
  while (/[.,;:!?，。；：！？、]$/u.test(value)) value = value.slice(0, -1)
  // Sentence parentheses/brackets around a bare path are not part of it.
  for (const [open, close] of [['(', ')'], ['[', ']'], ['{', '}']]) {
    while (value.endsWith(close) && value.split(close).length > value.split(open).length) {
      value = value.slice(0, -1)
    }
  }
  return value
}

function normalizeReferenceLabel(label) {
  return String(label).trim().replace(/\s+/gu, ' ').toLowerCase()
}

function looksLikeWholeInlinePath(content) {
  const value = content.trim()
  if (value === '') return false
  if ((value.startsWith('<') && value.endsWith('>'))
    || (value.startsWith('"') && value.endsWith('"'))
    || (value.startsWith("'") && value.endsWith("'"))) return true
  if (/^file:/iu.test(value) || LOCAL_DRIVE.test(value)) return true
  if (!/\s/u.test(value)) return true
  // A relative path may contain spaces, but a command's first word (node,
  // Get-Content, etc.) has no directory component and is not a path.
  const first = value.split(/\s+/u)[0]
  if (!first.includes('/') && !first.includes('\\')) return false
  if (/\s-{1,2}[\p{L}\p{N}_-]/u.test(value)) return false
  return true
}

function classifyLines(text) {
  const lines = []
  let offset = 0
  let fence = null
  for (const raw of text.split('\n')) {
    const line = raw.endsWith('\r') ? raw.slice(0, -1) : raw
    let eligible = true
    const marker = /^ {0,3}(`{3,}|~{3,})/u.exec(line)
    if (fence !== null) {
      eligible = false
      if (marker !== null && marker[1][0] === fence.char && marker[1].length >= fence.length) fence = null
    } else if (marker !== null) {
      fence = { char: marker[1][0], length: marker[1].length }
      eligible = false
    } else if (/^(?: {4}|\t)\S/u.test(line)) {
      eligible = false
    }
    lines.push({ text: line, offset, eligible })
    offset += raw.length + 1
  }
  return lines
}

function maskRange(mask, start, end) {
  for (let index = Math.max(0, start); index < Math.min(mask.length, end); index += 1) mask[index] = ' '
}

/**
 * Extract local path mentions from one final assistant text. The scanner is
 * deliberately conservative: fenced/indented code is skipped, inline code is
 * a candidate only when the whole span is a path, and plain bare filenames
 * are never guessed. The returned occurrences are in textual order.
 */
export function extractMentionCandidates(text, cwd = null) {
  if (typeof text !== 'string' || text === '') return []
  const localCwd = normalizeLocalCwd(cwd)
  const lines = classifyLines(text)
  const definitions = new Map()

  for (const line of lines) {
    if (!line.eligible) continue
    const match = REFERENCE_DEFINITION.exec(line.text)
    if (match === null) continue
    const destination = parseLinkDestination(match[2])
    if (destination !== null) definitions.set(normalizeReferenceLabel(match[1]), destination)
    line.definition = true
  }

  const found = []
  function add(raw, offset, allowBareRelative) {
    const absolute = resolveTarget(raw, { allowBareRelative, cwd: localCwd })
    if (absolute !== null) found.push({ absolute, raw: cleanTarget(raw), offset })
  }

  for (const line of lines) {
    if (!line.eligible || line.definition === true) continue
    const original = line.text
    const mask = Array.from(original, character => character)
    const visible = () => mask.join('')

    // Inline code spans. Commands are masked even when they contain paths.
    for (let index = 0; index < original.length;) {
      if (original[index] !== '`' || (index > 0 && original[index - 1] === '\\')) {
        index += 1
        continue
      }
      let run = 1
      while (original[index + run] === '`') run += 1
      let search = index + run
      let close = -1
      while (search < original.length) {
        if (original[search] !== '`') {
          search += 1
          continue
        }
        let length = 1
        while (original[search + length] === '`') length += 1
        if (length === run) {
          close = search
          break
        }
        search += length
      }
      if (close === -1) {
        index += run
        continue
      }
      const content = original.slice(index + run, close)
      if (looksLikeWholeInlinePath(content)) add(content.trim(), line.offset + index + run, false)
      maskRange(mask, index, close + run)
      index = close + run
    }

    // Inline Markdown links and images, including relative bare filenames.
    const links = []
    const masked = visible()
    const linkPattern = /!?\[([^\]\r\n]*)\]\(/gu
    let link
    while ((link = linkPattern.exec(masked)) !== null) {
      const open = link.index + link[0].length - 1
      let depth = 1
      let cursor = open + 1
      let close = -1
      while (cursor < original.length) {
        const character = original[cursor]
        if (character === '\\') {
          cursor += 2
          continue
        }
        if (character === '(') depth += 1
        else if (character === ')') {
          depth -= 1
          if (depth === 0) {
            close = cursor
            break
          }
        }
        cursor += 1
      }
      if (close === -1) continue
      const destination = parseLinkDestination(original.slice(open + 1, close))
      links.push({ start: link.index, end: close + 1, destination })
      add(destination, line.offset + open + 1, true)
      linkPattern.lastIndex = close + 1
    }
    for (const linkPart of links) maskRange(mask, linkPart.start, linkPart.end)

    // Full/collapsed reference links contribute only when their definition exists.
    const references = []
    const referencePattern = /!?\[([^\]\r\n]*)\]\[([^\]\r\n]*)\]/gu
    let reference
    while ((reference = referencePattern.exec(visible())) !== null) {
      const label = normalizeReferenceLabel(reference[2] === '' ? reference[1] : reference[2])
      const destination = definitions.get(label)
      if (destination !== undefined) {
        add(destination, line.offset + reference.index, true)
        references.push({ start: reference.index, end: reference.index + reference[0].length })
      }
    }
    for (const referencePart of references) maskRange(mask, referencePart.start, referencePart.end)

    // Shortcut references ([label]) are also real uses when a definition
    // exists. Explicit links and full/collapsed references are already masked.
    const shortcuts = []
    for (const shortcut of visible().matchAll(/!?\[([^\]\r\n]+)\](?![(\[])/gu)) {
      if (shortcut.index > 0 && original[shortcut.index - 1] === '\\') continue
      const destination = definitions.get(normalizeReferenceLabel(shortcut[1]))
      if (destination === undefined) continue
      add(destination, line.offset + shortcut.index, true)
      shortcuts.push({ start: shortcut.index, end: shortcut.index + shortcut[0].length })
    }
    for (const shortcut of shortcuts) maskRange(mask, shortcut.start, shortcut.end)

    // Plain URL schemes are not local paths; mask them before relative scans.
    for (const match of visible().matchAll(/[A-Za-z][A-Za-z0-9+.-]*:\/\/[^\s<>"'`|]+/gu)) {
      const token = match[0]
      const start = match.index
      if (/^file:/iu.test(token)) {
        const end = start + token.length
        const startOffset = line.offset + start
        add(trimPlainToken(token), startOffset, false)
        maskRange(mask, start, end)
      } else {
        maskRange(mask, start, start + token.length)
      }
    }

    // Bare file URLs without the // form.
    for (const match of visible().matchAll(/\bfile:[^\s<>"'`|]+/giu)) {
      add(trimPlainToken(match[0]), line.offset + match.index, false)
      maskRange(mask, match.index, match.index + match[0].length)
    }

    // UNC paths are remote; masking also stops their tail looking relative.
    for (const match of visible().matchAll(/\\\\[^\s<>"'`|]+/gu)) {
      maskRange(mask, match.index, match.index + match[0].length)
    }

    // Quoted absolute paths may contain spaces.
    for (const match of visible().matchAll(/"([A-Za-z]:[\\/][^"\r\n]+)"|'([A-Za-z]:[\\/][^'\r\n]+)'/gu)) {
      add(match[1] ?? match[2], line.offset + match.index + 1, false)
      maskRange(mask, match.index, match.index + match[0].length)
    }

    // Unquoted absolute drive paths in visible prose.
    for (const match of visible().matchAll(/(?<![A-Za-z0-9_\\/])[A-Za-z]:[\\/][^\s<>"'`|]+/gu)) {
      const token = trimPlainToken(match[0])
      add(token, line.offset + match.index, false)
      maskRange(mask, match.index, match.index + match[0].length)
    }

    // Common non-file schemes cannot name local files. Do not treat a colon
    // in a Windows path or a :line suffix as an arbitrary URI scheme.
    for (const match of visible().matchAll(/(?<![A-Za-z0-9])(?:mailto|data|javascript|vbscript|tel|sms|urn|about|blob|ws|wss|ssh|git):[^\s<>"'`|]+/giu)) {
      maskRange(mask, match.index, match.index + match[0].length)
    }

    // Visible relative paths containing at least one directory component.
    const segment = String.raw`[\p{L}\p{N}_.@+~\-]+`
    const relativePattern = new RegExp(
      String.raw`(?<![A-Za-z0-9_\\/])(?:\.{1,2}[\\/]|${segment}[\\/])(?:${segment}[\\/])*${segment}(?::\d+(?::\d+)?)?(?![\\/\p{L}\p{N}_.@+~\-])`,
      'gu',
    )
    for (const match of visible().matchAll(relativePattern)) {
      const token = trimPlainToken(match[0])
      add(token, line.offset + match.index, false)
    }
  }

  found.sort((a, b) => a.offset - b.offset)
  return found
}
