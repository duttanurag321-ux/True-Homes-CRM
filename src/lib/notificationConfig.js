// ============================================================
// Notification settings — the ONLY file you edit after setting up
// Firebase + Cloudflare (see the step-by-step guide).
// Everything here is PUBLIC information by design (Firebase "web app"
// settings are meant to be in the browser). Secrets are NEVER put here.
// ============================================================
export const NOTIF = {
  // The address of your Cloudflare Worker, e.g. https://truehomes-notify.yourname.workers.dev
  // Leave as '' to keep notifications switched off in the app.
  workerUrl: 'https://truehomes-notify.duttanurag321.workers.dev',

  // Firebase console -> Project settings -> General -> Your apps -> "SDK setup and configuration" -> Config
  firebase: {
    apiKey: 'AIzaSyB_c0NHDHXRVf_hPuvMl7JTRoDLZ6mIzbQ',
    authDomain: 'truehomes-crm.firebaseapp.com',
    projectId: 'truehomes-crm',
    storageBucket: 'truehomes-crm.firebasestorage.app',
    messagingSenderId: '871629649055',
    appId: '1:871629649055:web:6f0f60cc3011316f18deaa'
  },

  // Firebase console -> Project settings -> Cloud Messaging -> Web Push certificates -> Key pair (public key)
  vapidKey: 'BOeHQ_wyxeXwqKqfCAnhkhgPNFKx_DOOd58Q3hQ3mhvP-ZDybobu0CE5tvQZyIkqWwyp1iOT2FpHuVgan2XQSyg'
}
