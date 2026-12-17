import { useState } from 'react'

// iPhone/iPad only: when the CRM is opened inside Safari or Chrome (not from a
// proper home-screen web app), explain how to add it so it opens full screen.
// Code can't flip iOS's "Open as Web App" switch, so this is the only fix.
const KEY = 'th_ios_hint_hidden'

function shouldShow() {
  if (typeof window === 'undefined') return false
  const ua = navigator.userAgent
  const ios = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)
  const standalone = window.navigator.standalone === true || window.matchMedia?.('(display-mode: standalone)').matches
  let hidden = false
  try {
    hidden = localStorage.getItem(KEY) === '1'
  } catch {
    /* private mode */
  }
  return ios && !standalone && !hidden
}

export default function IosInstallHint() {
  const [show, setShow] = useState(shouldShow)
  if (!show) return null
  const notSafari = /CriOS|FxiOS|EdgiOS/.test(navigator.userAgent)

  function close() {
    try {
      localStorage.setItem(KEY, '1')
    } catch {
      /* ignore */
    }
    setShow(false)
  }

  return (
    <div
      role="note"
      className="fixed left-3 right-3 top-0 z-[60] mx-auto max-w-md"
      style={{ paddingTop: 'max(0.75rem, env(safe-area-inset-top))' }}
    >
      <div className="bg-sheet rounded-3xl border border-line shadow-card p-4 text-sm">
        <div className="flex items-start justify-between gap-3">
          <p className="font-semibold">Open True Homes full screen</p>
          <button onClick={close} aria-label="Hide this tip" className="press -mt-1 -mr-1 h-8 w-8 rounded-full flex items-center justify-center text-muted">
            ✕
          </button>
        </div>
        <ol className="mt-1.5 space-y-1 text-muted list-decimal pl-5">
          {notSafari && <li>Open this page in <b className="text-ink">Safari</b> (not Chrome).</li>}
          <li>
            Tap the <b className="text-ink">Share</b> button, then <b className="text-ink">Add to Home Screen</b>.
          </li>
          <li>
            Keep <b className="text-ink">Open as Web App</b> switched on, then tap <b className="text-ink">Add</b>.
          </li>
          <li>Delete the old True Homes icon and use the new one.</li>
        </ol>
      </div>
    </div>
  )
}
