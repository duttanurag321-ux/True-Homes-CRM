import { useEffect, useRef, useState } from 'react'

// Keeps what someone has typed in a form on this phone, so a phone call, a
// lost signal, a closed tab or a crash does not lose it. Cleared after a
// successful save. Stored per form (key) and wiped on logout via 'th_draft:'.
const PREFIX = 'th_draft:'

export function clearAllDrafts() {
  try {
    Object.keys(localStorage).filter((k) => k.startsWith(PREFIX)).forEach((k) => localStorage.removeItem(k))
  } catch { /* ignore */ }
}

export function clearDraft(key) {
  try { localStorage.removeItem(PREFIX + key) } catch { /* ignore */ }
}

function load(key) {
  try {
    const raw = localStorage.getItem(PREFIX + key)
    if (!raw) return null
    const { v, t } = JSON.parse(raw)
    if (!v || Date.now() - t > 7 * 86400000) return null // drafts expire after 7 days
    return v
  } catch {
    return null
  }
}

// useDraft(key, isMeaningful) -> { restored, save(value), discard() }
//  - restored: the saved draft (or null) found when the form opened
//  - save(value): call on every change; written after a short pause
//  - discard(): forget the draft (after saving, or when the person taps "Discard")
export function useDraft(key, isMeaningful = () => true) {
  const [restored, setRestored] = useState(() => (key ? load(key) : null))
  const timer = useRef(null)

  useEffect(() => () => clearTimeout(timer.current), [])

  function save(value) {
    if (!key) return
    clearTimeout(timer.current)
    timer.current = setTimeout(() => {
      try {
        if (isMeaningful(value)) localStorage.setItem(PREFIX + key, JSON.stringify({ v: value, t: Date.now() }))
        else localStorage.removeItem(PREFIX + key)
      } catch { /* storage full or blocked: skip */ }
    }, 400)
  }

  function discard() {
    clearTimeout(timer.current)
    clearDraft(key)
    setRestored(null)
  }

  return { restored, save, discard }
}

// Plain helpers for a sheet that is re-used for different records (key changes).
export function readDraft(key) {
  return load(key)
}
export function writeDraft(key, value) {
  try { localStorage.setItem(PREFIX + key, JSON.stringify({ v: value, t: Date.now() })) } catch { /* skip */ }
}
