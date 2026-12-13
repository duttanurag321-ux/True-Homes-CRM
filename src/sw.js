// Custom service worker. Keeps the original app-shell behaviour and adds
// push-notification handling for Firebase Cloud Messaging (FCM).
//
// `self.__WB_MANIFEST` below is required: the build step replaces it
// with the list of files to precache. It has to be assigned to something
// used, or the bundler strips it out as dead code.
const PRECACHE_MANIFEST = self.__WB_MANIFEST
self.__precacheManifest = PRECACHE_MANIFEST

const APP_SCOPE = self.registration.scope

self.addEventListener('install', () => {
  self.skipWaiting()
})

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim())
})

// ---------------------------------------------------------------------------
// Push messages. The server sends "data" messages only, so WE decide how to
// show them: same `tag` replaces the earlier notification (no clutter / no
// duplicates), and when the CRM is open and visible we show an in-app banner
// instead of a system notification.
// ---------------------------------------------------------------------------
function readPayload(event) {
  let raw = {}
  try {
    raw = event.data ? event.data.json() : {}
  } catch {
    raw = { title: 'True Homes', body: event.data ? event.data.text() : '' }
  }
  // FCM wraps custom fields in `data`; older/plain pushes put them at the top.
  const d = raw && typeof raw.data === 'object' && raw.data ? raw.data : raw
  const n = raw && typeof raw.notification === 'object' && raw.notification ? raw.notification : {}
  return {
    title: d.title || n.title || 'True Homes',
    body: d.body || n.body || '',
    path: d.path || '',
    tag: d.tag || undefined,
    kind: d.kind || '',
    ts: Number(d.ts) || Date.now()
  }
}

self.addEventListener('push', (event) => {
  const m = readPayload(event)
  event.waitUntil(
    (async () => {
      const wins = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
      const visible = wins.filter((c) => c.url.startsWith(APP_SCOPE) && c.visibilityState === 'visible')
      if (visible.length) {
        visible.forEach((c) => c.postMessage({ type: 'th-push', title: m.title, body: m.body, path: m.path }))
        return // CRM is open on screen: in-app banner only
      }
      await self.registration.showNotification(m.title, {
        body: m.body,
        icon: `${APP_SCOPE}icon-192.png`,
        badge: `${APP_SCOPE}favicon-32.png`,
        tag: m.tag, // same tag = replaces the old one
        renotify: false,
        timestamp: m.ts,
        data: { path: m.path }
      })
    })()
  )
})

self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  const path = String(event.notification.data?.path || '').replace(/^\/+/, '')
  const url = APP_SCOPE + path // always inside our own app scope

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientsArr) => {
      const existing = clientsArr.find((c) => c.url.startsWith(APP_SCOPE))
      if (existing) {
        // Tell the open app to navigate in-app (no reload, no data re-download).
        existing.postMessage({ type: 'th-open', path: '/' + path })
        return existing.focus()
      }
      return self.clients.openWindow(url)
    })
  )
})
