import { createClient } from '@supabase/supabase-js'

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY

if (!supabaseUrl || !supabaseAnonKey) {
  // eslint-disable-next-line no-console
  console.error(
    'Missing Supabase env vars. Create a .env file with VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY. See README.md.'
  )
}

// ---------------------------------------------------------------------------
// A safer "fetch" for every call the app makes to Supabase:
//
// 1. NO INTERNET  - fails straight away with a clear message instead of a
//    spinner that never ends. Screens you already opened still show their last
//    saved data (read-only copy kept on this phone, wiped on logout).
// 2. SLOW NETWORK - gives up after 25 seconds with a clear message.
// 3. DOUBLE TAPS  - if the exact same save is sent twice within 2 seconds
//    (a double tap), the second one is not sent; both get the first result.
//
// It sends nothing extra to Supabase, so it does not add to your usage.
// ---------------------------------------------------------------------------
const CACHE_PREFIX = 'th_c:'
const MAX_ENTRY_CHARS = 600000
const TIMEOUT_MS = 25000
const DEDUPE_MS = 2000
const OFFLINE_MSG = 'No internet connection. Check your signal and try again.'
const SLOW_MSG = 'The connection is too slow. Please try again.'

const inflight = new Map()

function failResponse(message) {
  return new Response(JSON.stringify({ message, msg: message, error_description: message, code: 'offline' }), {
    status: 503,
    headers: { 'Content-Type': 'application/json' }
  })
}

function hdr(init, name) {
  const h = init?.headers
  if (!h) return ''
  if (typeof h.get === 'function') return h.get(name) || ''
  const k = Object.keys(h).find((x) => x.toLowerCase() === name.toLowerCase())
  return k ? h[k] : ''
}

function cacheKey(method, url, init) {
  return CACHE_PREFIX + method + '|' + url + '|' + hdr(init, 'accept') + '|' + hdr(init, 'prefer') + '|' + hdr(init, 'range')
}

function cacheGet(key) {
  try {
    const raw = localStorage.getItem(key)
    if (!raw) return null
    const { s, b, cr } = JSON.parse(raw)
    return new Response(b || null, { status: s, headers: { 'Content-Type': 'application/json', ...(cr ? { 'Content-Range': cr } : {}) } })
  } catch {
    return null
  }
}

function cachePut(key, status, body, contentRange) {
  if (body.length > MAX_ENTRY_CHARS) return
  const value = JSON.stringify({ s: status, b: body, cr: contentRange })
  try {
    localStorage.setItem(key, value)
  } catch {
    clearOfflineCache() // storage full: drop old copies, keep the newest
    try { localStorage.setItem(key, value) } catch { /* give up quietly */ }
  }
}

export function clearOfflineCache() {
  try {
    Object.keys(localStorage).filter((k) => k.startsWith(CACHE_PREFIX)).forEach((k) => localStorage.removeItem(k))
  } catch { /* ignore */ }
}

async function send(input, init, url, method) {
  const isRest = url.includes('/rest/v1/')
  const readOnly = isRest && (method === 'GET' || method === 'HEAD')
  const key = readOnly ? cacheKey(method, url, init) : null

  const fromCache = () => {
    const hit = key && cacheGet(key)
    if (hit) window.dispatchEvent(new Event('th-cache-served'))
    return hit
  }

  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return fromCache() || failResponse(OFFLINE_MSG)
  }

  const ctl = new AbortController()
  const timer = setTimeout(() => ctl.abort(), TIMEOUT_MS)
  if (init?.signal) init.signal.addEventListener('abort', () => ctl.abort())
  try {
    const res = await fetch(input, { ...init, signal: ctl.signal })
    if (key && res.ok) {
      const copy = res.clone()
      copy.text().then((t) => cachePut(key, res.status, t, res.headers.get('content-range'))).catch(() => {})
    }
    return res
  } catch (err) {
    if (init?.signal?.aborted) throw err // the app cancelled it on purpose
    const slow = ctl.signal.aborted
    return fromCache() || failResponse(slow ? SLOW_MSG : OFFLINE_MSG)
  } finally {
    clearTimeout(timer)
  }
}

function resilientFetch(input, init = {}) {
  const url = typeof input === 'string' ? input : input.url
  const method = (init.method || (typeof input !== 'string' && input.method) || 'GET').toUpperCase()
  const isWrite = method !== 'GET' && method !== 'HEAD' && url.includes('/rest/v1/') && typeof init.body === 'string'

  if (!isWrite) return send(input, init, url, method)

  const k = method + '|' + url + '|' + init.body
  const hit = inflight.get(k)
  if (hit) return hit.then((r) => r.clone())
  const p = send(input, init, url, method)
  inflight.set(k, p)
  const done = () => setTimeout(() => inflight.delete(k), DEDUPE_MS)
  p.then(done, done)
  return p.then((r) => r.clone())
}

export const supabase = createClient(supabaseUrl, supabaseAnonKey, {
  auth: {
    persistSession: true,
    autoRefreshToken: true
  },
  global: { fetch: resilientFetch }
})
