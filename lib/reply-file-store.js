import { promises as fs } from 'node:fs'
import path from 'node:path'
import { collectFinalReplies, extractMentionCandidates, fileKey } from './reply-mentions.js'

function aborted(signal) {
  if (signal?.aborted !== true) return false
  const error = new Error('reply-file listing aborted')
  error.name = 'AbortError'
  error.code = 'ABORTED'
  throw error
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

/**
 * Rebuilds the complete, ordered set of existing local files mentioned by
 * eligible final replies. Reply parsing is pure; filesystem existence is
 * checked afresh on every call, including for cached session history.
 */
export class ReplyFileStore {
  constructor({ readSession, stat = fs.stat, concurrency = 32 } = {}) {
    if (typeof readSession !== 'function') throw new TypeError('readSession is required')
    this.readSession = readSession
    this.stat = stat
    this.concurrency = concurrency
  }

  async list(sessionId, { signal } = {}) {
    aborted(signal)
    const snapshot = await this.readSession(sessionId)
    aborted(signal)
    if (snapshot === null || typeof snapshot !== 'object' || !Array.isArray(snapshot.events)) {
      throw new Error('invalid session snapshot')
    }
    const replies = collectFinalReplies(snapshot.session, snapshot.events)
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

    // Later replies win the recency slot; within one reply the first written
    // occurrence of each path comes first.
    const ordered = [...mentions.values()].sort((a, b) => {
      if (a.endSeq !== b.endSeq) return b.endSeq - a.endSeq
      if (a.offset !== b.offset) return a.offset - b.offset
      return a.key.localeCompare(b.key)
    })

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
