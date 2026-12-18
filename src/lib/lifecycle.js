// ============================================================================
// Lead lifecycle engine — the ONE place that decides what a call or a site
// visit does to a lead. Pure functions, no database access, no AI: the same
// input always gives the same answer, so it can be tested exhaustively
// (tests/lifecycle.test.mjs).
//
// It only uses the CRM's EXISTING values:
//   stages:   new, ongoing, sv_scheduled, sv_done, negotiation_scheduled,
//             negotiation_done, login_process, won, lost
//   outcomes: IN, NI, CB, NP, NR, OFF
// "Qualified" and "Visited" are NOT stages here. Qualification is the existing
// qualified_at milestone (stamped by the database when IN is logged) and
// "Visited" is the SV Done stage. The Google Sheet "Lead_status" value is still
// computed by the database (compute_fb_lead_status); sheetStatus() below is a
// read-only mirror used ONLY to show the employee what will happen.
// ============================================================================

export const STAGE_ORDER = [
  'new',
  'ongoing',
  'sv_scheduled',
  'sv_done',
  'negotiation_scheduled',
  'negotiation_done',
  'login_process',
  'won'
]
export const rank = (s) => (s === 'lost' ? -1 : STAGE_ORDER.indexOf(s))

export const UNSUCCESSFUL = ['NP', 'NR', 'OFF']

// Working hours for suggested follow-ups (IST, the business's day).
export const WORK_START = 8
export const WORK_END = 20

export const LOST_REASONS = [
  'Budget',
  'Location',
  'Property mismatch',
  'Financing issue',
  'Purchase postponed',
  'Purchased elsewhere',
  'No requirement',
  'Other'
]

export const VISIT_FEEDBACK = [
  { key: 'liked', label: 'Liked the property', action: 'Discuss booking decision', inDays: 1 },
  { key: 'family', label: 'Discussing with family', action: 'Follow up on family discussion', inDays: 2 },
  { key: 'price', label: 'Price negotiation required', action: 'Discuss negotiated price', inDays: 1 },
  { key: 'loan', label: 'Loan assistance required', action: 'Arrange financing assistance', inDays: 1 },
  { key: 'revisit', label: 'Wants another visit', action: 'Schedule another site visit', inDays: 1 },
  { key: 'disliked', label: 'Did not like the property', action: 'Collect objection — confirm if NI / Lost', inDays: 1 },
  { key: 'booked', label: 'Booking confirmed', action: 'Complete booking formalities', inDays: 1 }
]
export const VISIT_FEEDBACK_MAP = Object.fromEntries(VISIT_FEEDBACK.map((f) => [f.key, f]))

// ---------------------------------------------------------------------------
// Google Sheet status mirror (display only). Must match the live database
// function public.compute_fb_lead_status exactly — verified 2026-12-18.
// ---------------------------------------------------------------------------
export function sheetStatus(l) {
  if (l.status === 'lost') return l.qualified_at || l.site_visit_at || l.booking_at ? 'Lost' : 'Not qualified'
  if (l.status === 'won' || l.booking_at) return 'Converted'
  if (l.status === 'sv_scheduled') return 'Scheduled Visit'
  if (['sv_done', 'negotiation_scheduled', 'negotiation_done', 'login_process'].includes(l.status) || l.site_visit_at)
    return 'Visited'
  if (l.qualified_at || l.call_status === 'IN') return 'Qualified'
  if (l.call_status === 'NI') return 'Not qualified'
  return 'Intake'
}

// What the lead row will look like after the change — mirrors the database
// triggers that stamp milestones, so the preview is accurate.
export function projectLead(lead, patch, nowIso) {
  const next = { ...lead, ...patch }
  if (patch.call_status === 'IN' && lead.call_status !== 'IN' && !next.qualified_at) next.qualified_at = nowIso
  if (patch.status === 'sv_done' && lead.status !== 'sv_done' && !next.site_visit_at) next.site_visit_at = nowIso
  if (patch.status === 'won' && lead.status !== 'won' && !next.booking_at) next.booking_at = nowIso
  return next
}

// ---------------------------------------------------------------------------
// Time helpers (local time on the phone = IST for this team)
// ---------------------------------------------------------------------------
const pad = (n) => String(n).padStart(2, '0')
export const dateStr = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
export const timeStr = (d) => `${pad(d.getHours())}:${pad(d.getMinutes())}`
export function fromParts(date, time) {
  const [y, m, d] = date.split('-').map(Number)
  const [hh, mm] = (time || '10:00').split(':').map(Number)
  return new Date(y, m - 1, d, hh, mm || 0, 0, 0)
}
function roundUp15(d) {
  const r = new Date(d)
  const m = r.getMinutes()
  const add = (15 - (m % 15)) % 15
  r.setMinutes(m + add, 0, 0)
  return r
}
// Keep suggestions inside working hours: before opening -> opening time that
// day; after closing -> next morning.
export function clampToWorkHours(d) {
  const r = new Date(d)
  if (r.getHours() < WORK_START) r.setHours(WORK_START + 2, 0, 0, 0)
  else if (r.getHours() >= WORK_END) {
    r.setDate(r.getDate() + 1)
    r.setHours(WORK_START + 2, 0, 0, 0)
  }
  return r
}
const atDay = (now, days, hour, min = 0) => {
  const r = new Date(now)
  r.setDate(r.getDate() + days)
  r.setHours(hour, min, 0, 0)
  return r
}

// Scheduling shortcuts shown under every follow-up picker.
export const SHORTCUTS = [
  { key: '30m', label: 'In 30 min' },
  { key: '1h', label: 'In 1 hour' },
  { key: '3h', label: 'In 3 hours' },
  { key: 'tomorrow', label: 'Tomorrow' },
  { key: '3d', label: 'In 3 days' },
  { key: 'week', label: 'Next week' }
]
export function applyShortcut(key, now = new Date(), preferredHour = 11) {
  let d
  if (key === '30m') d = roundUp15(new Date(now.getTime() + 30 * 60000))
  else if (key === '1h') d = roundUp15(new Date(now.getTime() + 60 * 60000))
  else if (key === '3h') d = roundUp15(new Date(now.getTime() + 180 * 60000))
  else if (key === 'tomorrow') d = atDay(now, 1, preferredHour)
  else if (key === '3d') d = atDay(now, 3, preferredHour)
  else if (key === 'week') d = atDay(now, 7, preferredHour)
  else return null
  d = clampToWorkHours(d)
  return { date: dateStr(d), time: timeStr(d) }
}

// ---------------------------------------------------------------------------
// History: consecutive unsuccessful attempts (NP/NR/OFF) since the last time
// the customer actually answered. `history` = activities, newest first.
// ---------------------------------------------------------------------------
export function unsuccessfulStreak(history = []) {
  const calls = history.filter((a) => (a.type || 'call') === 'call' && a.call_outcome)
  let n = 0
  const hours = []
  for (const a of calls) {
    if (!UNSUCCESSFUL.includes(a.call_outcome)) break
    n++
    hours.push(new Date(a.created_at).getHours())
  }
  return { count: n, hours }
}

// ---------------------------------------------------------------------------
// Follow-up suggestion for a call outcome.
// ---------------------------------------------------------------------------
export function suggestFollowup({ outcome, lead, history = [], now = new Date(), svChoice, visit }) {
  const streak = unsuccessfulStreak(history)
  if (outcome === 'IN') {
    if (svChoice === 'schedule' && visit?.date) {
      // Call to confirm the visit: 2 hours before it, or the evening before a
      // morning visit; never in the past.
      const v = fromParts(visit.date, visit.time || '11:00')
      let c = new Date(v.getTime() - 2 * 3600000)
      if (c.getHours() < WORK_START) c = atDay(v, -1, 18)
      if (c <= now) c = roundUp15(new Date(now.getTime() + 30 * 60000))
      c = clampToWorkHours(c)
      return { date: dateStr(c), time: timeStr(c), action: 'Confirm site visit', why: 'A day-of reminder call keeps visits from being missed.' }
    }
    const stageAction =
      rank(lead.status) >= rank('sv_done')
        ? 'Discuss booking decision'
        : lead.status === 'sv_scheduled'
        ? 'Confirm site visit'
        : 'Share details & invite for site visit'
    const d = clampToWorkHours(atDay(now, 1, 11))
    return { date: dateStr(d), time: timeStr(d), action: stageAction, why: 'Interested customers are followed up the next day.' }
  }
  if (outcome === 'CB') {
    // The customer's own requested time always wins; this is just a start.
    const d = applyShortcut('3h', now)
    return { ...d, action: 'Call back', why: 'Pick the time the customer asked for.' }
  }
  if (UNSUCCESSFUL.includes(outcome)) {
    const n = streak.count + 1 // including this attempt
    const triedMorning = [now.getHours(), ...streak.hours].some((h) => h < 13)
    const triedEvening = [now.getHours(), ...streak.hours].some((h) => h >= 16)
    const otherSlot = triedMorning && !triedEvening ? 18 : 11
    let d
    let action = 'Call again'
    let why
    if (outcome === 'NR' && n >= 2) {
      d = atDay(now, 1, otherSlot)
      action = 'Verify number / try WhatsApp'
      why = `Not reachable ${n} times in a row — the number may be wrong.`
    } else if (n >= 3) {
      d = atDay(now, 1, otherSlot)
      action = 'Send WhatsApp, then call'
      why = `${n} unanswered attempts in a row — try WhatsApp and a different time of day.`
    } else if (n === 2) {
      d = atDay(now, 1, otherSlot)
      why = 'Second try: a different time of day works better.'
    } else {
      d = new Date(now.getTime() + (outcome === 'NR' ? 2 : 3) * 3600000)
      why = 'Retry later today.'
    }
    d = clampToWorkHours(roundUp15(d))
    return { date: dateStr(d), time: timeStr(d), action, why, streak: n }
  }
  return null
}

// ---------------------------------------------------------------------------
// Call decision: what saving this call will do.
// ---------------------------------------------------------------------------
// input: { outcome, lead, svChoice: 'schedule'|'not_yet'|null, manualStage, isAdmin }
// output: {
//   status        stage after saving
//   needsFollowup whether a next action + date is required
//   needsReason   NI: a lost reason is required
//   needsVisit    IN + schedule: visit date required
//   blocked       message if this cannot be saved by this user
//   saveLabel     contextual button text
//   notes[]       plain-language preview lines
// }
export function decideCall({ outcome, lead, svChoice = null, manualStage = null, isAdmin = false }) {
  const cur = lead.status || 'new'
  const r = rank(cur)
  const out = { status: cur, needsFollowup: true, needsReason: false, needsVisit: false, blocked: null, saveLabel: 'Save & mark done', notes: [] }
  if (!outcome) return { ...out, blocked: 'Pick the call outcome first.' }

  if (outcome === 'IN') {
    if (cur === 'new' || cur === 'lost') out.status = 'ongoing'
    if (cur === 'lost') out.notes.push('Reopens this customer — they are interested again.')
    if (svChoice === 'schedule') {
      out.needsVisit = true
      if (rank(out.status) < rank('sv_scheduled')) out.status = 'sv_scheduled'
      else if (r >= rank('sv_done')) out.notes.push('Repeat visit — earlier visit milestone is kept.')
      out.saveLabel = 'Save & schedule visit'
    } else if (!lead.qualified_at && lead.call_status !== 'IN') {
      out.saveLabel = 'Save & qualify lead'
    }
  } else if (outcome === 'NI') {
    if (cur === 'won' && !isAdmin) {
      return { ...out, blocked: 'This customer has a confirmed booking (Won). Ask an admin to cancel the booking before marking Lost.' }
    }
    out.status = 'lost'
    out.needsFollowup = false
    out.needsReason = true
    out.saveLabel = 'Save & mark as Lost'
    if (cur === 'won') out.notes.push('Admin: this cancels a confirmed booking.')
  } else {
    // CB / NP / NR / OFF: the stage never changes and nobody is ever marked
    // Lost just because calls didn't connect.
    out.status = cur
    if (cur === 'lost' || cur === 'won') out.needsFollowup = outcome === 'CB'
  }

  // An authorised manual correction always wins (Notes & more details).
  if (manualStage && manualStage !== out.status) {
    if (cur === 'won' && !isAdmin) return { ...out, blocked: 'Only an admin can move a lead out of Won.' }
    out.status = manualStage
    out.manual = true
    out.needsFollowup = !['won', 'lost'].includes(manualStage)
    out.needsReason = manualStage === 'lost'
    // Moving to SV Scheduled by hand still needs the appointment itself.
    out.needsVisit = (manualStage === 'sv_scheduled' && !lead.sv_date) || (out.needsVisit && rank(manualStage) >= rank('sv_scheduled'))
    out.saveLabel = manualStage === 'lost' ? 'Save & mark as Lost' : out.needsVisit ? 'Save & schedule visit' : 'Save & update stage'
  }
  return out
}

// Builds the lead patch + activity for a call. Only fields that should change
// are included (anything not listed is left untouched in the database).
export function buildCallSave({ outcome, lead, decision, followup, visit, reason, notes, extra = {} }) {
  const lp = { status: decision.status, call_status: outcome, touch_contacted: 'true', ...extra }
  if (decision.status === 'lost' || (decision.status === 'won' && !decision.needsFollowup)) {
    lp.next_action = null
    lp.next_followup_date = null
    lp.next_followup_time = null
  } else if (followup?.date) {
    lp.next_action = followup.action || null
    lp.next_followup_date = followup.date
    lp.next_followup_time = followup.time || null
  }
  if (decision.status === 'lost') lp.lost_reason = reason || null
  if (lead.status === 'lost' && decision.status !== 'lost') lp.lost_reason = null // reopened
  if (decision.needsVisit && visit?.date) {
    lp.sv_date = visit.date
    lp.sv_time = visit.time || null
  } else if (
    lead.sv_date &&
    (decision.status === 'lost' ||
      rank(decision.status) < rank('sv_scheduled') ||
      (lead.status === 'sv_scheduled' && rank(decision.status) >= rank('sv_done')))
  ) {
    // The lead left the "visit booked" state — the appointment no longer applies.
    lp.sv_date = null
    lp.sv_time = null
  }
  const act = {
    type: 'call',
    call_outcome: outcome,
    stage_at_time: decision.status,
    next_action: lp.next_action ?? null,
    followup_date: lp.next_followup_date ?? null,
    followup_time: lp.next_followup_time ?? null,
    notes: notes || null,
    reason: decision.status === 'lost' ? reason || null : null,
    visit_date: decision.needsVisit ? visit?.date || null : null,
    visit_time: decision.needsVisit ? visit?.time || null : null
  }
  return { leadPatch: lp, activity: act }
}

// ---------------------------------------------------------------------------
// Site visit decisions (no phone call involved)
// ---------------------------------------------------------------------------
export const hasActiveVisit = (lead) => !!lead.sv_date && lead.status !== 'lost'

// kind: 'schedule' | 'reschedule' | 'done' | 'missed' | 'cancel'
export function decideVisit({ kind, lead }) {
  const cur = lead.status || 'new'
  const r = rank(cur)
  const out = { status: cur, blocked: null, notes: [], saveLabel: 'Save' }
  if (kind === 'schedule' || kind === 'reschedule') {
    if (kind === 'schedule' && hasActiveVisit(lead)) out.notes.push('A visit is already booked — this moves it to the new time.')
    if (r < rank('sv_scheduled')) out.status = 'sv_scheduled' // new / ongoing / lost (reopen)
    else if (r >= rank('sv_done')) out.notes.push('Repeat visit — earlier visit milestone is kept.')
    if (cur === 'lost') out.notes.push('Reopens this customer.')
    out.saveLabel = hasActiveVisit(lead) ? 'Save new visit time' : 'Save & schedule visit'
  } else if (kind === 'done') {
    if (r < rank('sv_done')) out.status = 'sv_done' // incl. direct walk-in visits and reopened Lost
    if (cur === 'lost') out.notes.push('Reopens this customer — they visited.')
    out.saveLabel = 'Save visit done'
  } else if (kind === 'missed') {
    // Stays SV Scheduled (the visit is still being arranged), appointment is
    // cleared. Not Visited, not Lost, and no new "Scheduled Visit" signal.
    out.saveLabel = 'Save — visit missed'
  } else if (kind === 'cancel') {
    if (cur === 'sv_scheduled') out.status = 'ongoing'
    out.saveLabel = 'Cancel visit'
  }
  return out
}

export function buildVisitSave({ kind, lead, decision, visit, followup, feedback, notes, markWon = false }) {
  const lp = {}
  if (decision.status !== lead.status) lp.status = decision.status
  const act = {
    type: 'visit',
    call_outcome: null,
    stage_at_time: decision.status,
    notes: notes || null,
    reason: kind,
    visit_date: null,
    visit_time: null
  }
  if (kind === 'schedule' || kind === 'reschedule') {
    lp.sv_date = visit.date
    lp.sv_time = visit.time || null
    act.visit_date = visit.date
    act.visit_time = visit.time || null
    if (lead.status === 'lost') lp.lost_reason = null
  } else if (kind === 'done') {
    act.visit_date = visit?.date || null
    act.reason = feedback ? `done:${feedback}` : 'done'
    lp.sv_date = null
    lp.sv_time = null
    if (visit?.date) lp.site_visit_at = fromParts(visit.date, '12:00').toISOString()
    if (lead.status === 'lost') lp.lost_reason = null
    if (markWon && lead.status !== 'won') {
      // Booking confirmed: same Won stage the existing stage picker sets.
      lp.status = 'won'
      act.stage_at_time = 'won'
    }
  } else if (kind === 'missed' || kind === 'cancel') {
    act.visit_date = lead.sv_date || null // remember which appointment it was
    act.visit_time = lead.sv_time || null
    lp.sv_date = null
    lp.sv_time = null
  }
  if (lp.status === 'won') {
    // confirmed booking: closed, like the existing Won stage
    lp.next_action = null
    lp.next_followup_date = null
    lp.next_followup_time = null
  } else if (followup?.date) {
    lp.next_action = followup.action || null
    lp.next_followup_date = followup.date
    lp.next_followup_time = followup.time || null
    act.next_action = lp.next_action
    act.followup_date = followup.date
    act.followup_time = followup.time || null
  }
  return { leadPatch: lp, activity: act }
}

// Follow-up suggestion after a visit action.
export function suggestVisitFollowup({ kind, visit, feedback, now = new Date() }) {
  if (kind === 'schedule' || kind === 'reschedule') return suggestFollowup({ outcome: 'IN', lead: {}, svChoice: 'schedule', visit, now })
  if (kind === 'done') {
    const f = VISIT_FEEDBACK_MAP[feedback]
    const d = clampToWorkHours(atDay(now, f?.inDays ?? 1, 11))
    return { date: dateStr(d), time: timeStr(d), action: f?.action || 'Take feedback on the visit', why: 'Follow up while the visit is fresh.' }
  }
  if (kind === 'missed') {
    const d = clampToWorkHours(roundUp15(new Date(now.getTime() + 60 * 60000)))
    return { date: dateStr(d), time: timeStr(d), action: 'Call to arrange another visit', why: 'Missed visits are best rebooked the same day.' }
  }
  if (kind === 'cancel') {
    const d = clampToWorkHours(atDay(now, 1, 11))
    return { date: dateStr(d), time: timeStr(d), action: 'Ask about rescheduling the visit', why: '' }
  }
  return null
}

// ---------------------------------------------------------------------------
// Progressive customer intelligence: the ONE most useful missing detail to
// ask for during a successful conversation. Never shown for unanswered calls.
// ---------------------------------------------------------------------------
export function missingDetail(lead, outcome) {
  if (!['IN', 'CB'].includes(outcome)) return null
  if (!lead.budget_max && !lead.budget_answer) return { key: 'budget_max', label: 'Budget (₹)', type: 'number', placeholder: 'e.g. 5500000' }
  if (!lead.location_preference) return { key: 'location_preference', label: "Customer's location", type: 'text', placeholder: 'e.g. Sevoke Road, Siliguri' }
  if (!lead.purpose) return { key: 'purpose', label: 'Purpose', type: 'purpose' }
  if (!lead.katha && !lead.sqft) return { key: 'katha', label: 'Plot size (katha)', type: 'number', placeholder: 'e.g. 2' }
  if (!lead.buying_plan) return { key: 'buying_plan', label: 'When do they plan to buy?', type: 'text', placeholder: 'e.g. Within 3 months' }
  return null
}

// Visit date quick picks.
export function visitDateChips(now = new Date()) {
  const chips = [
    { label: 'Today', date: dateStr(now) },
    { label: 'Tomorrow', date: dateStr(atDay(now, 1, 12)) },
    { label: 'Day after', date: dateStr(atDay(now, 2, 12)) }
  ]
  for (let i = 1; i <= 7; i++) {
    const d = atDay(now, i, 12)
    if (d.getDay() === 6 && !chips.some((c) => c.date === dateStr(d))) chips.push({ label: 'Saturday', date: dateStr(d) })
    if (d.getDay() === 0 && !chips.some((c) => c.date === dateStr(d))) chips.push({ label: 'Sunday', date: dateStr(d) })
  }
  return chips
}
export const VISIT_TIMES = ['10:00', '11:00', '12:00', '15:00', '16:00', '17:00']
