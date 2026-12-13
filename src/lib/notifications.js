// Browser side of the push-notification system.
// - Firebase is used ONLY for Cloud Messaging (getToken). It is loaded on demand,
//   so people who never switch notifications on never download it.
// - Everything else goes to our own Cloudflare Worker with the employee's
//   Supabase login token. The browser never chooses who gets a notification.
import { supabase } from './supabase.js'
import { NOTIF } from './notificationConfig.js'

const LS_TOKEN = 'th_push_token'
const LS_USER = 'th_push_user'
const LS_SYNC = 'th_push_synced_at'
const DAY = 86400000

export function notificationsConfigured() {
  return !!(NOTIF.workerUrl && NOTIF.vapidKey && NOTIF.firebase?.apiKey && NOTIF.firebase?.messagingSenderId && NOTIF.firebase?.appId)
}

const ls = {
  get: (k) => { try { return localStorage.getItem(k) } catch { return null } },
  set: (k, v) => { try { localStorage.setItem(k, v) } catch { /* private mode etc. */ } },
  del: (k) => { try { localStorage.removeItem(k) } catch { /* ignore */ } }
}

// 'ok' | 'unsupported' | 'ios-install'
export function browserSupport() {
  const standalone = window.matchMedia?.('(display-mode: standalone)').matches || window.navigator.standalone === true
  const ios = /iPad|iPhone|iPod/.test(navigator.userAgent)
  if (!('serviceWorker' in navigator) || !('Notification' in window) || !('PushManager' in window)) {
    return ios && !standalone ? 'ios-install' : 'unsupported'
  }
  return 'ok'
}

export function permissionState() {
  return typeof Notification === 'undefined' ? 'unsupported' : Notification.permission // granted | denied | default
}

export function deviceLabel() {
  const ua = navigator.userAgent
  const os = /Android/.test(ua) ? 'Android' : /iPhone|iPad/.test(ua) ? 'iPhone/iPad' : /Windows/.test(ua) ? 'Windows' : /Mac/.test(ua) ? 'Mac' : /Linux/.test(ua) ? 'Linux' : 'Device'
  const br = /Edg\//.test(ua) ? 'Edge' : /Chrome\//.test(ua) ? 'Chrome' : /Firefox\//.test(ua) ? 'Firefox' : /Safari\//.test(ua) ? 'Safari' : 'Browser'
  const installed = window.matchMedia?.('(display-mode: standalone)').matches ? ' (installed app)' : ''
  return `${os} · ${br}${installed}`
}

async function authHeader() {
  const { data } = await supabase.auth.getSession() // local read, no network call
  const t = data?.session?.access_token
  if (!t) throw new Error('Please log in again.')
  return { Authorization: 'Bearer ' + t }
}

export async function api(path, { method = 'GET', body } = {}) {
  const res = await fetch(NOTIF.workerUrl.replace(/\/$/, '') + path, {
    method,
    headers: { ...(await authHeader()), ...(body ? { 'Content-Type': 'application/json' } : {}) },
    body: body ? JSON.stringify(body) : undefined
  })
  let json = null
  try { json = await res.json() } catch { /* empty */ }
  if (!res.ok) {
    const err = new Error(json?.message || json?.error || 'Request failed (' + res.status + ')')
    err.status = res.status
    err.code = json?.error
    throw err
  }
  return json
}

let messagingPromise = null
async function getMessagingParts() {
  if (!messagingPromise) {
    messagingPromise = (async () => {
      const [{ initializeApp, getApps }, msg] = await Promise.all([import('firebase/app'), import('firebase/messaging')])
      if (!(await msg.isSupported())) throw new Error('This browser does not support push notifications.')
      const app = getApps()[0] || initializeApp(NOTIF.firebase)
      return { messaging: msg.getMessaging(app), ...msg }
    })()
  }
  return messagingPromise
}

async function getFcmToken() {
  const { messaging, getToken } = await getMessagingParts()
  const registration = await navigator.serviceWorker.ready // OUR existing service worker (same scope)
  const token = await getToken(messaging, { vapidKey: NOTIF.vapidKey, serviceWorkerRegistration: registration })
  if (!token) throw new Error('Could not get a device token. Check that notifications are allowed for this site.')
  return token
}

async function registerToken(token, userId) {
  await api('/api/register', { method: 'POST', body: { token, platform: /Android/.test(navigator.userAgent) ? 'android' : 'web', label: deviceLabel() } })
  ls.set(LS_TOKEN, token)
  ls.set(LS_USER, userId)
  ls.set(LS_SYNC, String(Date.now()))
}

// Called ONLY from a button tap (browsers require an explicit user action).
export async function enableOnThisDevice(userId) {
  if (!notificationsConfigured()) throw new Error('Notifications are not set up yet. Ask your admin.')
  if (browserSupport() !== 'ok') throw new Error('This browser cannot receive notifications.')
  if (Notification.permission === 'denied') throw new Error('blocked')
  const perm = Notification.permission === 'granted' ? 'granted' : await Notification.requestPermission()
  if (perm !== 'granted') throw new Error(perm === 'denied' ? 'blocked' : 'dismissed')
  await registerToken(await getFcmToken(), userId)
}

export async function disableOnThisDevice() {
  const token = ls.get(LS_TOKEN)
  try { if (token) await api('/api/unregister', { method: 'POST', body: { token } }) } catch { /* best effort */ }
  try {
    const { messaging, deleteToken } = await getMessagingParts()
    await deleteToken(messaging)
  } catch { /* ignore */ }
  ls.del(LS_TOKEN); ls.del(LS_USER); ls.del(LS_SYNC)
}

export function thisDeviceRegistered() {
  return !!ls.get(LS_TOKEN)
}

// Runs quietly after login: keeps the device token fresh and handles account switching.
// At most one check per day, and no network call at all when nothing changed.
export async function syncDeviceOnStart(userId) {
  try {
    if (!notificationsConfigured() || browserSupport() !== 'ok' || Notification.permission !== 'granted') return
    const stored = ls.get(LS_TOKEN)
    if (!stored) return // this device never enabled notifications
    const sameUser = ls.get(LS_USER) === userId
    const last = Number(ls.get(LS_SYNC) || 0)
    if (sameUser && Date.now() - last < DAY) return
    const token = await getFcmToken()
    if (token !== stored || !sameUser || Date.now() - last > 7 * DAY) {
      await registerToken(token, userId)
      if (token !== stored && sameUser) await api('/api/unregister', { method: 'POST', body: { token: stored } }).catch(() => {})
    } else {
      ls.set(LS_SYNC, String(Date.now()))
    }
  } catch { /* never disturb the app */ }
}

// Called when logging out: stop this phone receiving this employee's notifications.
export async function releaseDeviceOnLogout() {
  try {
    const token = ls.get(LS_TOKEN)
    if (!token || !notificationsConfigured()) return
    await Promise.race([api('/api/unregister', { method: 'POST', body: { token } }), new Promise((r) => setTimeout(r, 2500))])
    ls.del(LS_USER); ls.del(LS_SYNC)
    // keep LS_TOKEN: the next login on this phone re-registers the same token to the new user
  } catch { /* ignore */ }
}
