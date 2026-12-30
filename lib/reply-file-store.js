import { promises as fs } from 'node:fs'
import path from 'node:path'
import {
  advanceReplyFold,
  collectFinalReplies,
  createReplyFold,
  extractMentionCandidates,
  fileKey,
} from './reply-mentions.js'

function abortError() {
  const error = new Error('reply-file listing aborted')
  error.name = 'AbortError'
  error.code = 'ABORTED'
  return error
}

function aborted(signal) {
  if (signal?.aborted !== true) return false
  throw abortError()
}

async function waitWithSignal(promise, signal) {
  if (signal === undefined) return promise
  aborted(signal)
  let onAbort
  const stopped = new Promise((_, reject) => {
    onAbort = () => reject(abortError())
    signal.addEventListener('abort', onAbort, { once: true })
  })
  try {
    return await Promise.race([promise, stopped])
  } finally {
    signal.removeEventListener('abort', onAbort)
  }
}

async function mapLimit(values, limit, worker, signal) {
  const results = new Array(values.length)
  let cursor = 0
  async function run() {
    while (cursor < values.length) {
      aborted(signal)
      const index = cursor
      cursor += 1
      results[index] = await worker(values[index], index)
    }
  }
  const count = Math.min(Math.max(1, limit), values.length)
  await Promise.all(Array.from({ length: count }, () => run()))
  return results
}

function mentionsFromReplies(replies) {
  const mentions = new Map()
  for (const reply of replies) {
    const firstByPath = new Map()
    for (const occurrence of extractMentionCandidates(reply.text, reply.localCwd)) {
      const key = fileKey(occurrence.absolute)
      if (key !== '' && !firstByPath.has(key)) firstByPath.set(key, occurrence)
    }
    for (const [key, occurrence] of firstByPath) {
      mentions.set(key, {
        key,
        absolute: occurrence.absolute,
        endSeq: reply.endSeq,
        offset: occurrence.offset,
      })
    }
  }
  return mentions
}

function orderedMentions(mentions) {
  return [...mentions.values()].sort((a, b) => {
    if (a.endSeq !== b.endSeq) return b.endSeq - a.endSeq
    if (a.offset !== b.offset) return a.offset - b.offset
    return a.key.localeCompare(b.key)
  })
}

/**
 * Rebuilds the complete, ordered set of existing local files mentioned by
 * eligible final replies. Live Sessions reuse an append-only candidate index;
 * file existence is still checked afresh on every call.
 */
export class ReplyFileStore {
  constructor({
    readSession,
    getLiveSession,
    stat = fs.stat,
    concurrency = 32,
    maxSessions = 8,
  } = {}) {
    if (typeof readSession !== 'function') throw new TypeError('readSession is required')
    this.readSession = readSession
    this.getLiveSession = getLiveSession
    this.stat = stat
    this.concurrency = concurrency
    this.maxSessions = Math.max(1, maxSessions)
    this.liveIndexes = new Map()
  }

  /** Return the live Session only when it exposes the official range reader. */
  liveSession(sessionId) {
    let session
    try {
      session = this.getLiveSession?.(sessionId)
    } catch {
      return undefined
    }
    if (session === null || typeof session !== 'object') return undefined
    if (typeof session.readEvents !== 'function' || !Number.isInteger(session.seq)) return undefined
    if (session.header === null || typeof session.header !== 'object') return undefined
    return session
  }

  trimIndexes(keep) {
    for (const [id, entry] of this.liveIndexes) {
      if (this.liveIndexes.size <= this.maxSessions) break
      if (entry === keep || entry.syncing !== null) continue
      this.liveIndexes.delete(id)
    }
  }

  indexFor(sessionId, session) {
    let entry = this.liveIndexes.get(sessionId)
    if (entry !== undefined && (entry.session !== session || entry.seq > session.seq)) {
      this.liveIndexes.delete(sessionId)
      entry = undefined
    }
    if (entry === undefined) {
      entry = {
        session,
        seq: 0,
        fold: createReplyFold(session.header),
        replies: new Map(),
        syncing: null,
        disabled: false,
      }
    } else {
      this.liveIndexes.delete(sessionId)
    }
    this.liveIndexes.set(sessionId, entry)
    this.trimIndexes(entry)
    return entry
  }

  resetIndex(entry, session) {
    entry.seq = 0
    entry.fold = createReplyFold(session.header)
    entry.replies = new Map()
  }

  async syncIndex(entry, session, target) {
    for (let attempt = 0; attempt < 2; attempt += 1) {
      if (entry.seq > target) this.resetIndex(entry, session)
      const from = entry.seq
      const events = await session.readEvents(from, target)
      if (!Array.isArray(events) || events.length !== target - from) {
        this.resetIndex(entry, session)
        continue
      }
      const advance = advanceReplyFold(entry.fold, events)
      if (advance.invalid) {
        this.resetIndex(entry, session)
        continue
      }
      for (const update of advance.updates) {
        if (update.mentions === null) entry.replies.delete(update.turn)
        else {
          entry.replies.set(update.turn, {
            endSeq: update.endSeq,
            mentions: update.mentions,
          })
        }
      }
      entry.seq = target
      return
    }
    entry.disabled = true
    throw Object.assign(new Error('live reply history cannot be folded incrementally'), {
      code: 'LIVE_INDEX_UNAVAILABLE',
    })
  }

  async advanceIndex(entry, session, signal) {
    for (;;) {
      aborted(signal)
      if (entry.syncing !== null) {
        await waitWithSignal(entry.syncing, signal)
        continue
      }
      const target = session.seq
      if (entry.seq === target) return
      const job = this.syncIndex(entry, session, target)
      entry.syncing = job
      const clear = () => {
        if (entry.syncing === job) entry.syncing = null
      }
      job.then(clear, clear)
      await waitWithSignal(job, signal)
    }
  }

  mentionsForLive(sessionId, session, signal) {
    const entry = this.indexFor(sessionId, session)
    return this.advanceIndex(entry, session, signal).then(() => {
      const replies = [...entry.replies.values()].sort((a, b) => a.endSeq - b.endSeq)
      const mentions = new Map()
      for (const reply of replies) {
        for (const mention of reply.mentions) {
          mentions.set(mention.key, {
            key: mention.key,
            absolute: mention.absolute,
            endSeq: reply.endSeq,
            offset: mention.offset,
          })
        }
      }
      return mentions
    })
  }

  async mentionsForSnapshot(sessionId, signal) {
    const snapshot = await this.readSession(sessionId)
    aborted(signal)
    if (snapshot === null || typeof snapshot !== 'object' || !Array.isArray(snapshot.events)) {
      throw new Error('invalid session snapshot')
    }
    const replies = collectFinalReplies(snapshot.session, snapshot.events)
    return mentionsFromReplies(replies)
  }

  async list(sessionId, { signal } = {}) {
    aborted(signal)
    let mentions
    const session = this.liveSession(sessionId)
    if (session !== undefined) {
      const existing = this.liveIndexes.get(sessionId)
      if (existing?.disabled === true && existing.session === session) {
        mentions = await this.mentionsForSnapshot(sessionId, signal)
      } else {
        try {
          mentions = await this.mentionsForLive(sessionId, session, signal)
        } catch (error) {
          if (error?.code !== 'LIVE_INDEX_UNAVAILABLE') throw error
          mentions = await this.mentionsForSnapshot(sessionId, signal)
        }
      }
    } else {
      mentions = await this.mentionsForSnapshot(sessionId, signal)
    }
    aborted(signal)

    const ordered = orderedMentions(mentions)

    const checks = await mapLimit(ordered, this.concurrency, async (mention) => {
      aborted(signal)
      try {
        const info = await this.stat(mention.absolute)
        return info !== null && typeof info.isFile === 'function' && info.isFile() === true ? mention : null
      } catch {
        return null
      }
    }, signal)
    aborted(signal)

    const items = checks
      .filter(item => item !== null)
      .map(item => ({
        name: path.win32.basename(item.absolute),
        absolute: item.absolute,
        kind: 'file',
      }))
    return { items, total: items.length }
  }
}
