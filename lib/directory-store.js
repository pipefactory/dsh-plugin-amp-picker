/**
 * Host-side directory snapshots for the & picker.
 *
 * Navigation is deliberately shallow: each request resolves one directory,
 * reads only its direct children, and caches the full sorted snapshot for
 * host-side filtering of large directories. Nothing here walks a subtree.
 */
import { promises as nodeFs } from 'node:fs'
import path from 'node:path'

export const DISPLAY_LIMIT = 500
export const MAX_CACHED_DIRECTORIES = 64

/** A stable error code that the HTTP adapter can map without parsing Node errors. */
export class PickerError extends Error {
  constructor(code, message = code, cause) {
    super(message, cause === undefined ? undefined : { cause })
    this.name = 'PickerError'
    this.code = code
  }
}

/** Compare entry names the same way in every UI row and test. */
export function compareNames(a, b) {
  const folded = a.toLocaleLowerCase().localeCompare(b.toLocaleLowerCase(), undefined, {
    numeric: true,
    sensitivity: 'base',
  })
  return folded !== 0 ? folded : a < b ? -1 : a > b ? 1 : 0
}

/** Directories first, then a stable natural name order. */
export function compareEntries(a, b) {
  if (a.kind !== b.kind) return a.kind === 'directory' ? -1 : 1
  return compareNames(a.name, b.name)
}

/**
 * Filter an already-sorted full snapshot. Directories remain one group and
 * files another; inside each group prefix matches precede ordinary substring
 * matches. The returned page is capped, while total counts stay complete.
 */
export function filterEntries(entries, query = '', limit = DISPLAY_LIMIT) {
  const raw = typeof query === 'string' ? query : ''
  if (raw.length > 1024) throw new PickerError('BAD_REQUEST', 'query is too long')
  const needle = raw.toLocaleLowerCase()
  if (needle === '') {
    return {
      items: entries.slice(0, limit),
      total: entries.length,
      matchTotal: entries.length,
    }
  }
  const matches = []
  for (const entry of entries) {
    const lower = entry.name.toLocaleLowerCase()
    if (!lower.includes(needle)) continue
    const prefix = lower.startsWith(needle) ? 0 : 1
    matches.push({ entry, prefix })
  }
  matches.sort((a, b) => {
    if (a.entry.kind !== b.entry.kind) return a.entry.kind === 'directory' ? -1 : 1
    if (a.prefix !== b.prefix) return a.prefix - b.prefix
    return compareNames(a.entry.name, b.entry.name)
  })
  return {
    items: matches.slice(0, limit).map(match => match.entry),
    total: entries.length,
    matchTotal: matches.length,
  }
}

function mapFsError(error, missingCode = 'NOT_FOUND') {
  if (error instanceof PickerError) return error
  const code = error?.code
  if (code === 'ENOENT') return new PickerError(missingCode, error.message, error)
  if (code === 'ENOTDIR') return new PickerError('NOT_DIRECTORY', error.message, error)
  if (code === 'EACCES' || code === 'EPERM') return new PickerError('ACCESS_DENIED', error.message, error)
  return new PickerError('READ_FAILED', error instanceof Error ? error.message : String(error), error)
}

function validateSegments(segments) {
  if (segments === undefined) return []
  if (!Array.isArray(segments)) throw new PickerError('BAD_REQUEST', 'segments must be an array')
  return segments.map((segment) => {
    if (typeof segment !== 'string' || segment === '' || segment === '.' || segment === '..'
      || segment.includes('\0') || segment.includes('/') || segment.includes('\\') || segment.includes(':')) {
      throw new PickerError('BAD_REQUEST', 'invalid directory segment')
    }
    return segment
  })
}

function isContained(root, candidate) {
  const rel = path.relative(root, candidate)
  return rel === '' || (!rel.startsWith('..') && !path.isAbsolute(rel))
}

export class DirectoryStore {
  constructor({ fs = nodeFs, limit = DISPLAY_LIMIT, maxCached = MAX_CACHED_DIRECTORIES } = {}) {
    this.fs = fs
    this.limit = limit
    this.maxCached = maxCached
    /** @type {Map<string, { entries: any[], fetchedAt: number }>} */
    this.cache = new Map()
    this.reads = 0
  }

  clear() {
    this.cache.clear()
  }

  entryKey(root, segments) {
    return `${root}\0${segments.join('\0')}`
  }

  remember(key, entries) {
    if (this.cache.has(key)) this.cache.delete(key)
    this.cache.set(key, { entries, fetchedAt: Date.now() })
    while (this.cache.size > this.maxCached) {
      const oldest = this.cache.keys().next().value
      if (oldest === undefined) break
      this.cache.delete(oldest)
    }
  }

  /** Resolve an existing, local directory without following link-like path components. */
  async resolveDirectory(root, rawSegments, signal) {
    if (typeof root !== 'string' || root === '' || root.includes('\0')) {
      throw new PickerError('WORKSPACE_UNAVAILABLE', 'the session has no usable working directory')
    }
    const segments = validateSegments(rawSegments)
    let rootReal
    try {
      rootReal = await this.fs.realpath(root)
      const rootInfo = await this.fs.stat(rootReal)
      if (!rootInfo.isDirectory()) throw new PickerError('WORKSPACE_UNAVAILABLE', 'working directory is not a directory')
    } catch (error) {
      if (error instanceof PickerError) throw error
      throw mapFsError(error, 'WORKSPACE_UNAVAILABLE')
    }
    let current = rootReal
    for (const segment of segments) {
      if (signal?.aborted) throw signal.reason ?? new PickerError('ABORTED', 'aborted')
      const next = path.join(current, segment)
      let info
      try {
        info = await this.fs.lstat(next)
      } catch (error) {
        throw mapFsError(error, 'NOT_FOUND')
      }
      if (info.isSymbolicLink()) throw new PickerError('SYMLINK_NOT_ALLOWED', 'link directories are not entered')
      if (!info.isDirectory()) throw new PickerError('NOT_DIRECTORY', 'path component is not a directory')
      current = next
    }
    if (!isContained(rootReal, current)) throw new PickerError('ACCESS_DENIED', 'directory is outside the workspace')
    return { rootReal, directory: current, segments }
  }

  /** Read direct children. Links are shown but never marked drillable. */
  async readEntries(directory, signal) {
    if (signal?.aborted) throw signal.reason ?? new PickerError('ABORTED', 'aborted')
    let dirents
    try {
      dirents = await this.fs.readdir(directory, { withFileTypes: true })
    } catch (error) {
      throw mapFsError(error, 'NOT_FOUND')
    }
    this.reads += 1
    const items = []
    for (const dirent of dirents) {
      if (signal?.aborted) throw signal.reason ?? new PickerError('ABORTED', 'aborted')
      const absolute = path.join(directory, dirent.name)
      let kind
      let symlink = false
      if (dirent.isSymbolicLink()) {
        symlink = true
        try {
          const info = await this.fs.stat(absolute)
          if (info.isDirectory()) kind = 'directory'
          else if (info.isFile()) kind = 'file'
          else continue
        } catch {
          // A broken link is still visible and can be inserted as a literal path.
          kind = 'file'
        }
      } else if (dirent.isDirectory()) {
        kind = 'directory'
      } else if (dirent.isFile()) {
        kind = 'file'
      } else {
        continue
      }
      items.push({
        name: dirent.name,
        kind,
        symlink,
        drillable: kind === 'directory' && !symlink,
        absolute,
      })
    }
    items.sort(compareEntries)
    return items
  }

  /**
   * Return one listing page.
   * `refresh` reads disk and replaces the snapshot; otherwise the last full
   * snapshot serves repeated filters on a large directory.
   */
  async list({ root, segments, query = '', refresh = true, signal } = {}) {
    const resolved = await this.resolveDirectory(root, segments, signal)
    const key = this.entryKey(resolved.rootReal, resolved.segments)
    let cached = refresh ? undefined : this.cache.get(key)
    if (cached !== undefined) {
      this.cache.delete(key)
      this.cache.set(key, cached)
    }
    if (cached === undefined) {
      const entries = await this.readEntries(resolved.directory, signal)
      this.remember(key, entries)
      cached = this.cache.get(key)
    }
    const entries = cached.entries
    const complete = entries.length <= this.limit
    const directoryTotal = entries.length
    // A complete snapshot always travels whole so the client can filter every
    // later keystroke locally. Only oversized directories are filtered here.
    const page = complete
      ? filterEntries(entries, '', this.limit)
      : filterEntries(entries, query, this.limit)
    const matchTotal = complete && typeof query === 'string' && query !== ''
      ? filterEntries(entries, query, this.limit).matchTotal
      : page.matchTotal
    return {
      ok: true,
      rootPath: resolved.rootReal,
      rootName: path.basename(resolved.rootReal) || resolved.rootReal,
      directory: resolved.directory,
      segments: resolved.segments,
      complete,
      capped: !complete,
      directoryTotal,
      matchTotal,
      total: directoryTotal,
      limit: this.limit,
      query: typeof query === 'string' ? query : '',
      fetchedAt: cached.fetchedAt,
      items: page.items,
    }
  }
}

/** Validate a decoded request body before it reaches filesystem code. */
export function parseListRequest(body) {
  if (body === null || typeof body !== 'object' || Array.isArray(body)) {
    throw new PickerError('BAD_REQUEST', 'request body must be an object')
  }
  const { sessionId, segments, query, refresh } = body
  if (typeof sessionId !== 'string' || sessionId === '') {
    throw new PickerError('BAD_REQUEST', 'sessionId is required')
  }
  if (segments !== undefined && !Array.isArray(segments)) {
    throw new PickerError('BAD_REQUEST', 'segments must be an array')
  }
  validateSegments(segments)
  if (query !== undefined && typeof query !== 'string') {
    throw new PickerError('BAD_REQUEST', 'query must be a string')
  }
  if (typeof query === 'string' && query.length > 1024) {
    throw new PickerError('BAD_REQUEST', 'query is too long')
  }
  if (refresh !== undefined && typeof refresh !== 'boolean') {
    throw new PickerError('BAD_REQUEST', 'refresh must be a boolean')
  }
  return {
    sessionId,
    segments: segments === undefined ? [] : segments,
    query: query === undefined ? '' : query,
    refresh: refresh !== false,
  }
}
