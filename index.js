import { DirectoryStore, PickerError, parseListRequest } from './lib/directory-store.js'

export const name = 'amp-picker'
export const inject = ['connection', 'sessions', 'workingDirectory']
export const ROUTE = '/api/amp-picker.list'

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

export function apply(ctx) {
  const store = new DirectoryStore()
  ctx.effect(() => ctx.connection.fetch.register({
    path: ROUTE,
    methods: ['POST'],
    requestBody: 'buffered',
    fetch: request => handleList(ctx, store, request),
  }), 'amp-picker: directory listing route')
}
