// End-to-end against a local Postgres replica of the live database.
// Payloads come from the real engine (src/lib/lifecycle.js), saved through the
// real RPC as an authenticated agent, then checked against the live triggers.
import { execFileSync } from 'node:child_process'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import * as L from '../src/lib/lifecycle.js'

const A = '00000000-0000-0000-0000-00000000000a', B = '00000000-0000-0000-0000-00000000000b', ADMIN = '00000000-0000-0000-0000-0000000000ad'
const psql = (sql) => execFileSync('psql', ['-h', '/tmp/pgsock', '-U', 'postgres', '-d', 'crm', '-At', '-v', 'ON_ERROR_STOP=1', '-c', sql], { encoding: 'utf8' }).trim()
const q = (s) => "'" + String(s).replace(/'/g, "''") + "'"
function asUser(uid, sql) {
  return psql(`begin; set local role authenticated; set local request.uid = '${uid}'; ${sql}; commit;`)
}
function rpc(uid, leadId, activity, leadPatch) {
  const out = asUser(uid, `select public.log_lead_event(${q(leadId)}::uuid, ${q(JSON.stringify(activity))}::jsonb, ${q(JSON.stringify(leadPatch))}::jsonb)`)
  return JSON.parse(out.split('\n').find((l) => l.startsWith('{')))
}
const lead = (id) => JSON.parse(psql(`select row_to_json(l) from leads l where id = ${q(id)}`))
const events = (id) => psql(`select coalesce(string_agg(event_type, ',' order by event_type), '') from meta_conversion_events where lead_id = ${q(id)}`)
const clearPending = () => psql(`update leads set fb_status_pending = false`)
let n = 0
function newLead(o = {}) {
  const id = randomUUID()
  const f = { name: 'Test', phone: '90000' + String(++n).padStart(5, '0'), assigned_to: A, meta_lead_id: 'm' + n, project: 'RIVERDALE_NOV_26', budget_max: 5000000, notes: 'keep me', status: 'new', ...o }
  const cols = Object.keys(f), vals = cols.map((c) => (f[c] === null ? 'null' : q(f[c])))
  psql(`insert into leads (id, ${cols.join(',')}) values (${q(id)}, ${vals.join(',')})`)
  clearPending()
  return id
}
const NOW = new Date()
function logCall(uid, id, outcome, extra = {}) {
  const before = lead(id)
  const d = L.decideCall({ outcome, lead: before, svChoice: extra.svChoice, isAdmin: uid === ADMIN, manualStage: extra.manualStage })
  if (d.blocked) return { blocked: d.blocked }
  const fu = L.suggestFollowup({ outcome, lead: before, now: NOW, svChoice: extra.svChoice, visit: extra.visit })
  const { leadPatch, activity } = L.buildCallSave({ outcome, lead: before, decision: d, followup: fu, visit: extra.visit, reason: extra.reason })
  activity.client_id = extra.clientId || randomUUID()
  const res = rpc(uid, id, activity, leadPatch)
  return { res, after: lead(id), d }
}
function logVisit(uid, id, kind, extra = {}) {
  const before = lead(id)
  const d = L.decideVisit({ kind, lead: before })
  const fu = L.suggestVisitFollowup({ kind, visit: extra.visit, feedback: extra.feedback, now: NOW })
  const { leadPatch, activity } = L.buildVisitSave({ kind, lead: before, decision: d, visit: extra.visit, followup: fu, feedback: extra.feedback, markWon: extra.markWon })
  activity.client_id = randomUUID()
  return { res: rpc(uid, id, activity, leadPatch), after: lead(id) }
}
const results = []
const T = (name, fn) => { fn(); results.push('PASS  ' + name) }

T('New lead + IN -> Ongoing, sheet Qualified (pending once), Meta Qualified queued once', () => {
  const id = newLead()
  const r = logCall(A, id, 'IN', { svChoice: 'not_yet' })
  assert.equal(r.after.status, 'ongoing'); assert.equal(r.after.fb_lead_status, 'Qualified'); assert.equal(r.after.fb_status_pending, true)
  assert.ok(r.after.qualified_at); assert.equal(events(id), 'Qualified')
  clearPending(); const r2 = logCall(A, id, 'IN', { svChoice: 'not_yet' })
  assert.equal(r2.after.fb_status_pending, false, 'repeat IN: no new sheet update'); assert.equal(events(id), 'Qualified', 'repeat IN: no duplicate event')
})
T('Qualified lead + NP -> stays Ongoing, sheet stays Qualified, no sheet update', () => {
  const id = newLead(); logCall(A, id, 'IN'); clearPending()
  const r = logCall(A, id, 'NP'); assert.equal(r.after.status, 'ongoing'); assert.equal(r.after.fb_lead_status, 'Qualified'); assert.equal(r.after.fb_status_pending, false)
})
T('IN + schedule visit -> SV Scheduled, appointment and follow-up stored separately', () => {
  const id = newLead({ status: 'ongoing' })
  const r = logCall(A, id, 'IN', { svChoice: 'schedule', visit: { date: '2026-12-24', time: '11:00' } })
  assert.equal(r.after.status, 'sv_scheduled'); assert.equal(r.after.fb_lead_status, 'Scheduled Visit')
  assert.equal(r.after.sv_date, '2026-12-24'); assert.equal(r.after.next_action, 'Confirm site visit'); assert.ok(r.after.next_followup_date <= '2026-12-24')
})
T('Reschedule: same stage, no new sheet value, history kept', () => {
  const id = newLead({ status: 'ongoing' }); logCall(A, id, 'IN', { svChoice: 'schedule', visit: { date: '2026-12-24', time: '11:00' } }); clearPending()
  const r = logVisit(A, id, 'reschedule', { visit: { date: '2026-12-27', time: '16:00' } })
  assert.equal(r.after.sv_date, '2026-12-27'); assert.equal(r.after.fb_status_pending, false, 'no duplicate Scheduled Visit')
  assert.equal(psql(`select count(*) from activities where lead_id=${q(id)}`), '2')
})
T('Manual SV Done (no call, no prior appointment) -> SV Done, sheet Visited, visit activity only', () => {
  const id = newLead({ status: 'ongoing' })
  const r = logVisit(A, id, 'done', { visit: { date: '2026-12-17' }, feedback: 'liked' })
  assert.equal(r.after.status, 'sv_done'); assert.equal(r.after.fb_lead_status, 'Visited'); assert.equal(events(id), 'SiteVisit')
  assert.equal(r.after.site_visit_at.slice(0, 10), '2026-12-17'); assert.equal(r.after.call_status, null, 'no fake call outcome')
  assert.equal(psql(`select type||'/'||coalesce(call_outcome,'none')||'/'||reason from activities where lead_id=${q(id)}`), 'visit/none/done:liked')
  assert.equal(r.after.next_action, 'Discuss booking decision')
})
T('Visited + IN and Visited + NP -> remain SV Done / Visited', () => {
  const id = newLead({ status: 'ongoing' }); logVisit(A, id, 'done', { visit: { date: '2026-12-17' } }); clearPending()
  assert.equal(logCall(A, id, 'IN').after.status, 'sv_done'); const r = logCall(A, id, 'NP')
  assert.equal(r.after.status, 'sv_done'); assert.equal(r.after.fb_lead_status, 'Visited')
})
T('NI -> Lost with reason, follow-up cleared, record and attribution kept', () => {
  const id = newLead({ status: 'ongoing' })
  const r = logCall(A, id, 'NI', { reason: 'Budget' })
  assert.equal(r.after.status, 'lost'); assert.equal(r.after.lost_reason, 'Budget'); assert.equal(r.after.next_followup_date, null)
  assert.equal(r.after.fb_lead_status, 'Not qualified'); assert.equal(r.after.project, 'RIVERDALE_NOV_26'); assert.equal(r.after.meta_lead_id.startsWith('m'), true)
})
T('Qualified then NI -> sheet "Lost"', () => {
  const id = newLead(); logCall(A, id, 'IN'); assert.equal(logCall(A, id, 'NI', { reason: 'Location' }).after.fb_lead_status, 'Lost')
})
T('Missed visit -> stays SV Scheduled, not Visited, no SiteVisit event, appointment remembered in history', () => {
  const id = newLead({ status: 'ongoing' }); logCall(A, id, 'IN', { svChoice: 'schedule', visit: { date: '2026-12-17', time: '11:00' } }); clearPending()
  const r = logVisit(A, id, 'missed')
  assert.equal(r.after.status, 'sv_scheduled'); assert.equal(r.after.site_visit_at, null); assert.equal(events(id), 'Qualified')
  assert.equal(r.after.sv_date, null); assert.equal(r.after.fb_status_pending, false)
  assert.equal(psql(`select visit_date from activities where lead_id=${q(id)} and reason='missed'`), '2026-12-17')
})
T('Booking protection: agent NI on Won blocked by engine; admin allowed', () => {
  const id = newLead({ status: 'won' })
  assert.ok(logCall(A, id, 'NI', { reason: 'Other' }).blocked)
  assert.equal(logCall(ADMIN, id, 'NI', { reason: 'Other' }).after.status, 'lost')
})
T('Lost lead reopening: IN -> Ongoing, reason cleared, sheet back to Qualified', () => {
  const id = newLead({ status: 'ongoing' }); logCall(A, id, 'NI', { reason: 'Budget' })
  const r = logCall(A, id, 'IN'); assert.equal(r.after.status, 'ongoing'); assert.equal(r.after.lost_reason, null); assert.equal(r.after.fb_lead_status, 'Qualified')
})
T('Hidden fields preserved (budget, notes, project, attribution untouched)', () => {
  const id = newLead({ status: 'ongoing', purpose: 'Investment', location_preference: 'Siliguri' })
  const r = logCall(A, id, 'CB')
  for (const k of ['budget_max', 'notes', 'project', 'purpose', 'location_preference', 'meta_lead_id', 'name', 'phone']) assert.notEqual(r.after[k], null, k)
  assert.equal(r.after.notes, 'keep me')
})
T('Double tap / network retry with the same save id -> saved once', () => {
  const id = newLead({ status: 'ongoing' }); const cid = randomUUID()
  const r1 = logCall(A, id, 'NP', { clientId: cid }); const r2 = logCall(A, id, 'NP', { clientId: cid })
  assert.equal(r1.res.duplicate, false); assert.equal(r2.res.duplicate, true)
  assert.equal(psql(`select count(*) from activities where lead_id=${q(id)}`), '1')
})
T('Atomic: if the lead cannot be updated (other agent), no activity is written either', () => {
  const id = newLead({ status: 'ongoing' })
  assert.throws(() => logCall(B, id, 'NP'))
  assert.equal(psql(`select count(*) from activities where lead_id=${q(id)}`), '0')
})
T('Booking confirmed after visit -> Won, sheet Converted, Booking queued once', () => {
  const id = newLead({ status: 'sv_scheduled', sv_date: '2026-12-18' })
  const r = logVisit(A, id, 'done', { visit: { date: '2026-12-18' }, feedback: 'booked', markWon: true })
  assert.equal(r.after.status, 'won'); assert.equal(r.after.fb_lead_status, 'Converted'); assert.ok(events(id).includes('Booking'))
})
T('Cancel visit -> back to Ongoing, appointment cleared', () => {
  const id = newLead({ status: 'ongoing' }); logCall(A, id, 'IN', { svChoice: 'schedule', visit: { date: '2026-12-24', time: '11:00' } })
  const r = logVisit(A, id, 'cancel'); assert.equal(r.after.status, 'ongoing'); assert.equal(r.after.sv_date, null)
})
T('Overdue follow-up attempted (NP) -> new future follow-up set, attempt recorded, not counted as answered', () => {
  const id = newLead({ status: 'ongoing', next_followup_date: '2026-12-10', next_action: 'Call again' })
  const r = logCall(A, id, 'NP'); assert.ok(r.after.next_followup_date >= new Date().toISOString().slice(0, 10)); assert.equal(r.after.call_status, 'NP')
  assert.equal(psql(`select call_outcome from activities where lead_id=${q(id)}`), 'NP')
})
T('Pre-existing SV appointment copied by the update (Old SV lead)', () => {
  assert.equal(lead('10000000-0000-0000-0000-000000000099').sv_date, '2026-12-20')
})
console.log(results.join('\n')); console.log(`\nALL ${results.length} DATABASE SCENARIOS PASSED`)
