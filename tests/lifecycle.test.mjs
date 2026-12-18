// Run: node tests/lifecycle.test.mjs
import assert from 'node:assert/strict'
import * as L from '../src/lib/lifecycle.js'

const STAGES = ['new', 'ongoing', 'sv_scheduled', 'sv_done', 'negotiation_scheduled', 'negotiation_done', 'login_process', 'won', 'lost']
const OUTCOMES = ['IN', 'NI', 'CB', 'NP', 'NR', 'OFF']
const NOW = new Date(2026, 11, 18, 12, 30) // Fri 18 Dec 2026, 12:30
const NOW_ISO = NOW.toISOString()
let pass = 0
const rows = []
const t = (name, fn) => { fn(); pass++; }

// Full matrix: outcome x stage x (agent/admin) x (svChoice)
for (const st of STAGES) for (const oc of OUTCOMES) for (const admin of [false, true]) for (const sv of [null, 'not_yet', 'schedule']) {
  if (oc !== 'IN' && sv) continue
  const lead = { status: st, call_status: st === 'new' ? null : 'NP', qualified_at: ['new', 'ongoing'].includes(st) ? null : '2026-12-01T00:00:00Z', site_visit_at: L.rank(st) >= 3 ? '2026-12-05T00:00:00Z' : null }
  const d = L.decideCall({ outcome: oc, lead, svChoice: sv, isAdmin: admin })
  // Universal invariants
  if (!['IN', 'NI'].includes(oc)) assert.equal(d.status, st, `${oc} must never change stage (${st})`)
  if (L.UNSUCCESSFUL.includes(oc) && st !== 'lost') assert.notEqual(d.status, 'lost', 'unsuccessful calls never mark Lost')
  if (oc === 'IN' && st !== 'lost' && st !== 'new') assert.ok(L.rank(d.status) >= L.rank(st), `IN must never downgrade ${st} -> ${d.status}`)
  if (oc === 'NI' && st === 'won' && !admin) assert.ok(d.blocked, 'agent cannot NI a Won lead')
  if (oc === 'NI' && !(st === 'won' && !admin)) { assert.equal(d.status, 'lost'); assert.ok(d.needsReason); assert.equal(d.needsFollowup, false) }
  if (!d.blocked) {
    const fu = L.suggestFollowup({ outcome: oc, lead, now: NOW, svChoice: sv, visit: { date: '2026-12-20', time: '11:00' } })
    const save = L.buildCallSave({ outcome: oc, lead, decision: d, followup: fu, visit: { date: '2026-12-20', time: '11:00' }, reason: 'Budget' })
    const after = L.projectLead(lead, save.leadPatch, NOW_ISO)
    rows.push([oc, st, admin ? 'admin' : 'agent', sv || '', d.status, L.sheetStatus(lead), L.sheetStatus(after), d.saveLabel])
    if (fu?.time) { const h = +fu.time.slice(0, 2); assert.ok(h >= L.WORK_START && h < L.WORK_END, `follow-up inside work hours (${fu.time})`) }
    if (fu?.date) assert.ok(L.fromParts(fu.date, fu.time) > NOW, 'follow-up is in the future')
  }
  pass++
}

const base = (o) => ({ status: 'new', call_status: null, qualified_at: null, site_visit_at: null, booking_at: null, ...o })
const call = (outcome, lead, extra = {}) => {
  const d = L.decideCall({ outcome, lead, ...extra })
  const fu = L.suggestFollowup({ outcome, lead, now: NOW, svChoice: extra.svChoice, visit: extra.visit })
  const s = L.buildCallSave({ outcome, lead, decision: d, followup: fu, visit: extra.visit, reason: extra.reason })
  return { d, fu, s, after: L.projectLead(lead, s.leadPatch, NOW_ISO) }
}

t('New + IN -> Ongoing, sheet Qualified, "Save & qualify lead"', () => {
  const r = call('IN', base())
  assert.equal(r.d.status, 'ongoing'); assert.equal(L.sheetStatus(r.after), 'Qualified'); assert.equal(r.d.saveLabel, 'Save & qualify lead')
})
t('Qualified lead + NP -> stays, sheet stays Qualified', () => {
  const lead = base({ status: 'ongoing', call_status: 'IN', qualified_at: NOW_ISO })
  const r = call('NP', lead)
  assert.equal(r.d.status, 'ongoing'); assert.equal(L.sheetStatus(r.after), 'Qualified')
})
t('IN + schedule visit -> SV Scheduled, appointment set, follow-up separate', () => {
  const r = call('IN', base({ status: 'ongoing' }), { svChoice: 'schedule', visit: { date: '2026-12-20', time: '11:00' } })
  assert.equal(r.d.status, 'sv_scheduled'); assert.equal(L.sheetStatus(r.after), 'Scheduled Visit')
  assert.equal(r.s.leadPatch.sv_date, '2026-12-20'); assert.equal(r.s.leadPatch.next_action, 'Confirm site visit')
  assert.ok(r.s.leadPatch.next_followup_date <= '2026-12-20')
})
t('Manual SV Done (direct walk-in, no appointment) -> Visited', () => {
  const lead = base({ status: 'ongoing', call_status: 'IN', qualified_at: NOW_ISO })
  const d = L.decideVisit({ kind: 'done', lead })
  const s = L.buildVisitSave({ kind: 'done', lead, decision: d, visit: { date: '2026-12-18' }, feedback: 'liked', followup: L.suggestVisitFollowup({ kind: 'done', feedback: 'liked', now: NOW }) })
  const after = L.projectLead(lead, s.leadPatch, NOW_ISO)
  assert.equal(d.status, 'sv_done'); assert.equal(L.sheetStatus(after), 'Visited'); assert.equal(s.activity.type, 'visit'); assert.equal(s.activity.call_outcome, null)
  assert.equal(s.leadPatch.next_action, 'Discuss booking decision'); assert.equal(s.leadPatch.call_status, undefined, 'visit does not fake a call outcome')
})
t('Visited + IN -> remains SV Done (Visited)', () => {
  const lead = base({ status: 'sv_done', call_status: 'IN', qualified_at: NOW_ISO, site_visit_at: NOW_ISO })
  const r = call('IN', lead); assert.equal(r.d.status, 'sv_done'); assert.equal(L.sheetStatus(r.after), 'Visited')
})
t('Visited + NP -> remains Visited', () => {
  const lead = base({ status: 'sv_done', call_status: 'IN', qualified_at: NOW_ISO, site_visit_at: NOW_ISO })
  const r = call('NP', lead); assert.equal(r.d.status, 'sv_done'); assert.equal(L.sheetStatus(r.after), 'Visited')
})
t('NI -> Lost with reason; sheet "Not qualified" if never qualified, "Lost" if it was', () => {
  const r1 = call('NI', base({ status: 'ongoing', call_status: 'NP' }), { reason: 'Budget' })
  assert.equal(r1.d.status, 'lost'); assert.equal(r1.s.leadPatch.lost_reason, 'Budget'); assert.equal(r1.s.leadPatch.next_followup_date, null)
  assert.equal(L.sheetStatus(r1.after), 'Not qualified')
  const r2 = call('NI', base({ status: 'ongoing', call_status: 'IN', qualified_at: NOW_ISO }), { reason: 'Location' })
  assert.equal(L.sheetStatus(r2.after), 'Lost')
})
t('Reschedule keeps SV Scheduled -> no new sheet value (no duplicate Scheduled Visit)', () => {
  const lead = base({ status: 'sv_scheduled', call_status: 'IN', qualified_at: NOW_ISO, sv_date: '2026-12-19', sv_time: '11:00' })
  const d = L.decideVisit({ kind: 'reschedule', lead })
  const s = L.buildVisitSave({ kind: 'reschedule', lead, decision: d, visit: { date: '2026-12-21', time: '16:00' } })
  assert.equal(s.leadPatch.status, undefined); assert.equal(L.sheetStatus(L.projectLead(lead, s.leadPatch, NOW_ISO)), L.sheetStatus(lead))
})
t('Scheduling again while a visit is booked moves it (no second appointment)', () => {
  const lead = base({ status: 'sv_scheduled', sv_date: '2026-12-19' })
  const d = L.decideVisit({ kind: 'schedule', lead }); assert.equal(d.status, 'sv_scheduled'); assert.match(d.notes.join(' '), /already booked/)
})
t('Missed visit: not Visited, not Lost, appointment cleared, history kept', () => {
  const lead = base({ status: 'sv_scheduled', call_status: 'IN', qualified_at: NOW_ISO, sv_date: '2026-12-17', sv_time: '11:00' })
  const d = L.decideVisit({ kind: 'missed', lead })
  const s = L.buildVisitSave({ kind: 'missed', lead, decision: d, followup: L.suggestVisitFollowup({ kind: 'missed', now: NOW }) })
  const after = L.projectLead(lead, s.leadPatch, NOW_ISO)
  assert.equal(d.status, 'sv_scheduled'); assert.equal(after.site_visit_at, null); assert.notEqual(L.sheetStatus(after), 'Visited')
  assert.equal(s.leadPatch.sv_date, null); assert.equal(s.activity.visit_date, '2026-12-17'); assert.equal(s.activity.reason, 'missed')
})
t('Booking protection: agent NI on Won is blocked; manual move out of Won blocked for agents', () => {
  assert.ok(L.decideCall({ outcome: 'NI', lead: base({ status: 'won' }) }).blocked)
  assert.ok(L.decideCall({ outcome: 'NP', lead: base({ status: 'won' }), manualStage: 'ongoing' }).blocked)
  assert.ok(!L.decideCall({ outcome: 'NI', lead: base({ status: 'won' }), isAdmin: true }).blocked)
})
t('Lost lead reopening: IN -> Ongoing, lost_reason cleared', () => {
  const lead = base({ status: 'lost', call_status: 'NI', lost_reason: 'Budget' })
  const r = call('IN', lead); assert.equal(r.d.status, 'ongoing'); assert.equal(r.s.leadPatch.lost_reason, null)
})
t('Hidden fields are never blanked: patch only contains intended keys', () => {
  const r = call('NP', base({ status: 'ongoing', budget_max: 5000000, notes: 'x', project: 'RIVERDALE_NOV_26' }))
  for (const k of ['budget_max', 'notes', 'project', 'name', 'phone', 'source', 'purpose', 'location_preference', 'meta_lead_id'])
    assert.ok(!(k in r.s.leadPatch), `patch must not touch ${k}`)
})
t('NP streak: 3rd unanswered -> next day, other time of day, WhatsApp', () => {
  const hist = [
    { type: 'call', call_outcome: 'NP', created_at: new Date(2026, 11, 17, 11).toISOString() },
    { type: 'call', call_outcome: 'NP', created_at: new Date(2026, 11, 16, 11).toISOString() },
    { type: 'call', call_outcome: 'IN', created_at: new Date(2026, 11, 10, 11).toISOString() }
  ]
  const fu = L.suggestFollowup({ outcome: 'NP', lead: base({ status: 'ongoing' }), history: hist, now: NOW })
  assert.equal(fu.streak, 3); assert.equal(fu.date, '2026-12-19'); assert.equal(fu.time, '18:00'); assert.match(fu.action, /WhatsApp/)
})
t('NR twice -> verify number', () => {
  const fu = L.suggestFollowup({ outcome: 'NR', lead: base(), history: [{ type: 'call', call_outcome: 'NR', created_at: NOW_ISO }], now: NOW })
  assert.match(fu.action, /Verify number/)
})
t('Follow-up after closing time moves to next morning', () => {
  const late = new Date(2026, 11, 18, 19, 10)
  const fu = L.suggestFollowup({ outcome: 'NP', lead: base(), now: late })
  assert.equal(fu.date, '2026-12-19'); assert.equal(fu.time, '10:00')
})
t('Shortcuts give real future times', () => {
  for (const k of ['30m', '1h', '3h', 'tomorrow', '3d', 'week']) { const r = L.applyShortcut(k, NOW); assert.ok(L.fromParts(r.date, r.time) > NOW, k) }
  assert.deepEqual(L.applyShortcut('30m', NOW), { date: '2026-12-18', time: '13:00' })
})
t('Repeat visit for a Visited customer keeps SV Done', () => {
  const lead = base({ status: 'sv_done', site_visit_at: NOW_ISO })
  assert.equal(L.decideVisit({ kind: 'schedule', lead }).status, 'sv_done')
  assert.equal(L.decideCall({ outcome: 'IN', lead, svChoice: 'schedule' }).status, 'sv_done')
})
t('Booking confirmed after visit -> Won, follow-up closed', () => {
  const lead = base({ status: 'sv_scheduled', sv_date: '2026-12-18' })
  const d = L.decideVisit({ kind: 'done', lead })
  const s = L.buildVisitSave({ kind: 'done', lead, decision: d, visit: { date: '2026-12-18' }, feedback: 'booked', markWon: true, followup: { date: '2026-12-19', time: '11:00', action: 'x' } })
  assert.equal(s.leadPatch.status, 'won'); assert.equal(s.leadPatch.next_followup_date, null)
  assert.equal(L.sheetStatus(L.projectLead(lead, s.leadPatch, NOW_ISO)), 'Converted')
})
t('Liked the property does NOT mark Won', () => {
  const lead = base({ status: 'sv_scheduled' })
  const s = L.buildVisitSave({ kind: 'done', lead, decision: L.decideVisit({ kind: 'done', lead }), visit: { date: '2026-12-18' }, feedback: 'liked' })
  assert.equal(s.leadPatch.status, 'sv_done')
})
t('Progressive detail: only for answered calls, never re-asks known info', () => {
  assert.equal(L.missingDetail(base(), 'NP'), null)
  assert.equal(L.missingDetail(base(), 'IN').key, 'budget_max')
  assert.equal(L.missingDetail(base({ budget_answer: '50L' }), 'IN').key, 'location_preference')
  assert.equal(L.missingDetail(base({ budget_max: 1, location_preference: 'a', purpose: 'b', katha: 2, buying_plan: 'c' }), 'IN'), null)
})
t('Sheet mirror matches every live value', () => {
  const seen = new Set(rows.flatMap((r) => [r[5], r[6]]))
  for (const v of seen) assert.ok(['Intake', 'Qualified', 'Scheduled Visit', 'Visited', 'Converted', 'Lost', 'Not qualified'].includes(v), v)
})

t('Manual move to SV Scheduled asks for the visit date', () => {
  const d = L.decideCall({ outcome: 'IN', lead: base({ status: 'ongoing' }), manualStage: 'sv_scheduled' })
  assert.ok(d.needsVisit); assert.equal(d.saveLabel, 'Save & schedule visit')
  assert.ok(!L.decideCall({ outcome: 'IN', lead: base({ status: 'ongoing', sv_date: '2026-12-20' }), manualStage: 'sv_scheduled' }).needsVisit)
})
t('NI on a lead with a booked visit clears the appointment', () => {
  const r = call('NI', base({ status: 'sv_scheduled', sv_date: '2026-12-20', sv_time: '11:00' }), { reason: 'Budget' })
  assert.equal(r.s.leadPatch.sv_date, null)
})
t('Unanswered call keeps the booked visit', () => {
  const r = call('NP', base({ status: 'sv_scheduled', sv_date: '2026-12-20' }))
  assert.ok(!('sv_date' in r.s.leadPatch))
})

import { writeFileSync } from 'node:fs'
writeFileSync(new URL('./matrix.csv', import.meta.url), 'outcome,stage_before,user,visit_choice,stage_after,sheet_before,sheet_after,save_button\n' + rows.map((r) => r.join(',')).join('\n') + '\n')
console.log(`ALL PASSED: ${pass} checks (${rows.length} matrix combinations)`)
