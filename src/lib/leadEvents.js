import { supabase } from './supabase.js'

// One-step, duplicate-proof save of a call or site-visit update.
//
// The lead change and its activity are written together by the database
// function public.log_lead_event (supabase/lead_lifecycle_pack.sql): either
// both are saved or neither is. Every save carries a client_id that stays the
// same across retries of the SAME save, so a double tap or a retry after a
// dropped connection can never log the call twice or fire a conversion twice.
//
// Returns the updated lead row (so screens can update in place without
// reloading everything) and the new activity.

export function newSaveId() {
  try {
    if (crypto?.randomUUID) return crypto.randomUUID()
  } catch {
    /* fall through */
  }
  // Older phones without randomUUID
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0
    return (c === 'x' ? r : (r & 0x3) | 0x8).toString(16)
  })
}

function friendly(err) {
  const m = err?.message || String(err || '')
  if (/Failed to fetch|NetworkError|network|Load failed/i.test(m)) return "No connection — nothing was saved. Your details are kept; tap Save again when you're back online."
  if (/not allowed|not found/i.test(m)) return 'You can no longer update this lead (it may have been transferred).'
  if (/log_lead_event/i.test(m) && /function|schema cache/i.test(m)) return 'The database update for this feature has not been installed yet.'
  return m || 'Could not save — please try again.'
}

export async function saveLeadEvent({ leadId, saveId, leadPatch, activity }) {
  const payload = { ...activity, client_id: saveId }
  let lastErr
  // One quiet retry for a flaky mobile connection; the same saveId makes
  // this safe.
  for (let attempt = 0; attempt < 2; attempt++) {
    const { data, error } = await supabase.rpc('log_lead_event', {
      p_lead_id: leadId,
      p_activity: payload,
      p_lead: leadPatch
    })
    if (!error) return { lead: data?.lead || null, activity: data?.activity || null, duplicate: !!data?.duplicate }
    lastErr = error
    const m = error.message || ''
    if (/duplicate_save/.test(m)) continue // the twin save won; the retry returns it
    if (!/Failed to fetch|NetworkError|network|Load failed|timeout/i.test(m)) break
    await new Promise((r) => setTimeout(r, 800))
  }
  throw new Error(friendly(lastErr))
}
