import { DirectoryStore, PickerError, parseListRequest } from './lib/directory-store.js'
import { ReplyFileStore } from './lib/reply-file-store.js'

export const name = 'amp-picker'
export const inject = ['connection', 'sessions', 'workingDirectory', 'sessionQuery']
export const ROUTE = '/api/amp-picker.list'
export const REPLY_ROUTE = '/api/amp-picker.replies'

function json(status, payload) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store',
    },
  })
}

function statusOf(code) {
  if (code === 'BAD_REQUEST' || code === 'SYMLINK_NOT_ALLOWED') return 400
  if (code === 'ACCESS_DENIED') return 403
  if (code === 'NOT_FOUND' || code === 'NOT_DIRECTORY') return 404
  if (code === 'WORKSPACE_UNAVAILABLE' || code === 'REMOTE_WORKSPACE_UNSUPPORTED') return 409
  if (code === 'ABORTED') return 499
  return 500
}

/** Resolve a live Session's committed local working directory. */
export function sessionRoot(ctx, sessionId) {
  const sessions = ctx.get('sessions')
  const workingDirectory = ctx.get('workingDirectory')
  if (sessions === undefined || workingDirectory === undefined) {
    throw new PickerError('WORKSPACE_UNAVAILABLE', 'session directory services are unavailable')
  }
  const session = sessions.get(sessionId)
  if (session === undefined) throw new PickerError('WORKSPACE_UNAVAILABLE', 'session is not live')
  if (workingDirectory.host(session) !== undefined) {
    throw new PickerError('REMOTE_WORKSPACE_UNSUPPORTED', 'the session uses a non-local execution host')
  }
  const root = workingDirectory.get(session)
  if (typeof root !== 'string' || root === '') {
    throw new PickerError('WORKSPACE_UNAVAILABLE', 'session has no working directory')
  }
  return root
}

/** Authenticated owner-only POST handler for one directory listing page. */
export async function handleList(ctx, store, request) {
  try {
    let body
    try {
      body = parseListRequest(await request.json())
    } catch (error) {
      if (error instanceof PickerError) throw error
      throw new PickerError('BAD_REQUEST', 'request body is not valid JSON')
    }
    const root = sessionRoot(ctx, body.sessionId)
    const listing = await store.list({
      root,
      segments: body.segments,
      query: body.query,
      refresh: body.refresh,
      signal: request.signal,
      mode: body.mode,
    })
    return json(200, listing)
  } catch (error) {
    if (error?.name === 'AbortError' || error?.code === 'ABORTED') return json(499, { ok: false, error: { code: 'ABORTED' } })
    const picker = error instanceof PickerError ? error : new PickerError('READ_FAILED', error instanceof Error ? error.message : String(error))
    return json(statusOf(picker.code), { ok: false, error: { code: picker.code, message: picker.message } })
  }
}

export function parseReplyRequest(body) {
  if (body === null || typeof body !== 'object' || Array.isArray(body)
    || typeof body.sessionId !== 'string' || body.sessionId === '') {
    throw new PickerError('BAD_REQUEST', 'sessionId is required')
  }
  return body.sessionId
}

function currentLocalRoot(ctx, sessionId) {
  try {
    const sessions = ctx.get('sessions')
    const workingDirectory = ctx.get('workingDirectory')
    const session = sessions?.get?.(sessionId)
    if (session === undefined || workingDirectory === undefined) return null
    if (workingDirectory.host(session) !== undefined) return null
    const root = workingDirectory.get(session)
    return typeof root === 'string' && root !== '' ? root : null
  } catch {
    return null
  }
}

/** Authenticated owner-only POST handler for final-reply file mentions. */
export async function handleReplies(ctx, store, request) {
  try {
    let sessionId
    try {
      sessionId = parseReplyRequest(await request.json())
    } catch (error) {
      if (error instanceof PickerError) throw error
      throw new PickerError('BAD_REQUEST', 'request body is not valid JSON')
    }
    const listing = await store.list(sessionId, { signal: request.signal })
    if (request.signal.aborted) return json(499, { ok: false, error: { code: 'ABORTED' } })
    return json(200, {
      ok: true,
      rootPath: currentLocalRoot(ctx, sessionId),
      items: listing.items,
      total: listing.total,
    })
  } catch (error) {
    if (error?.name === 'AbortError' || error?.code === 'ABORTED') {
      return json(499, { ok: false, error: { code: 'ABORTED' } })
    }
    const picker = error instanceof PickerError
      ? error
      : new PickerError('READ_FAILED', error instanceof Error ? error.message : String(error))
    return json(statusOf(picker.code), { ok: false, error: { code: picker.code, message: picker.message } })
  }
}

export function apply(ctx) {
  const store = new DirectoryStore()
  const replies = new ReplyFileStore({
    readSession(sessionId) {
      const sessionQuery = ctx.get('sessionQuery')
      if (sessionQuery === undefined || typeof sessionQuery.readSession !== 'function') {
        throw new PickerError('READ_FAILED', 'session history service is unavailable')
      }
      return sessionQuery.readSession(sessionId)
    },
    getLiveSession(sessionId) {
      return ctx.get('sessions')?.get?.(sessionId)
    },
  })
  ctx.effect(() => ctx.connection.fetch.register({
    path: ROUTE,
    methods: ['POST'],
    requestBody: 'buffered',
    fetch: request => handleList(ctx, store, request),
  }), 'amp-picker: directory listing route')
  ctx.effect(() => ctx.connection.fetch.register({
    path: REPLY_ROUTE,
    methods: ['POST'],
    requestBody: 'buffered',
    fetch: request => handleReplies(ctx, replies, request),
  }), 'amp-picker: reply-file listing route')
}
