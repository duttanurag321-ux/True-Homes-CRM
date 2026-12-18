import { useEffect, useMemo, useRef, useState } from 'react'
import Sheet from './Sheet.jsx'
import { CALL_OUTCOMES, STAGES, STAGE_MAP, LEAD_PURPOSES } from '../lib/constants.js'
import { supabase } from '../lib/supabase.js'
import { useAuth } from '../lib/AuthContext.jsx'
import { readDraft, writeDraft, clearDraft } from '../lib/useDraft.js'
import {
  decideCall,
  buildCallSave,
  suggestFollowup,
  missingDetail,
  hasActiveVisit,
  sheetStatus,
  projectLead,
  fromParts,
  LOST_REASONS,
  UNSUCCESSFUL
} from '../lib/lifecycle.js'
import { saveLeadEvent, newSaveId } from '../lib/leadEvents.js'
import { todayStr, formatDateHuman } from '../lib/helpers.js'
import { IconCaretDown } from './Icons.jsx'
import { Chip, Section, VisitPicker, FollowUpPicker, StagePreview, formatVisit } from './LifecycleBits.jsx'

const QUICK_NEXT_ACTIONS = [
  'Call again',
  'Send WhatsApp brochure',
  'Confirm site visit',
  'Follow up after SV',
  'Share negotiated price',
  'Awaiting documents'
]

// Lead columns the decisions need that list screens (Work, Today) don't load.
const DETAIL_COLUMNS =
  'id,status,call_status,qualified_at,site_visit_at,booking_at,sv_date,sv_time,lost_reason,budget_max,budget_answer,location_preference,purpose,katha,sqft,buying_plan,next_followup_date,next_followup_time,next_action'

// Plain-language line about what the Google Sheet / ads status becomes.
// Employees never pick these — they follow from the call automatically.
const SHEET_NOTE = {
  Qualified: 'Counts as a qualified lead.',
  'Scheduled Visit': 'Counts as a scheduled site visit.',
  Visited: 'Counts as a site visit.',
  Converted: 'Counts as a booking.',
  Lost: 'Closed as Lost.',
  'Not qualified': 'Closed — not qualified.'
}

const NO_HISTORY = []

export default function FollowUpSheet({ lead: leadProp, open, onClose, onSaved, history: historyProp }) {
  const { profile } = useAuth()
  const isAdmin = profile?.role === 'admin'

  const [extra, setExtra] = useState(null) // detail columns for list-screen leads
  const [fetchedHistory, setFetchedHistory] = useState(null)
  const [outcome, setOutcome] = useState(null)
  const [svChoice, setSvChoice] = useState(null) // 'schedule' | 'not_yet' | null
  const [visit, setVisit] = useState({ date: '', time: '' })
  const [reason, setReason] = useState('')
  const [fu, setFu] = useState({ action: '', date: '', time: '', touched: false })
  const [notes, setNotes] = useState('')
  const [purpose, setPurpose] = useState('')
  const [location, setLocation] = useState('')
  const [detail, setDetail] = useState('')
  const [manualStage, setManualStage] = useState('')
  const [moreOpen, setMoreOpen] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [restoredDraft, setRestoredDraft] = useState(false)
  const [ready, setReady] = useState(null)
  const lock = useRef(false)
  const saveId = useRef(newSaveId())

  const lead = useMemo(() => (leadProp ? { ...leadProp, ...(extra || {}) } : null), [leadProp, extra])
  const history = historyProp || fetchedHistory || NO_HISTORY

  // Fresh form for whichever lead was tapped; bring back an unsaved draft.
  useEffect(() => {
    if (open && leadProp) {
      setOutcome(null)
      setSvChoice(null)
      setVisit({ date: '', time: '' })
      setReason('')
      setFu({ action: '', date: '', time: '', touched: false })
      setNotes('')
      setPurpose(leadProp.purpose || '')
      setLocation('')
      setDetail('')
      setManualStage('')
      setMoreOpen(false)
      setError('')
      const d = readDraft('call:' + leadProp.id)
      setRestoredDraft(!!d)
      if (d) {
        setOutcome(d.outcome ?? null)
        setSvChoice(d.svChoice ?? null)
        setVisit(d.visit || { date: '', time: '' })
        setReason(d.reason || '')
        setFu(d.fu || { action: '', date: '', time: '', touched: false })
        setNotes(d.notes || '')
        setPurpose(d.purpose ?? (leadProp.purpose || ''))
        setLocation(d.location || '')
        setDetail(d.detail || '')
        setManualStage(d.manualStage || '')
        if (d.notes || d.manualStage) setMoreOpen(true)
        if (d.saveId) saveId.current = d.saveId // same save if it already reached the server
      } else {
        saveId.current = newSaveId()
      }
      setReady(leadProp.id)

      // One small read on open, only for what isn't already on screen.
      const needLead = !('qualified_at' in leadProp)
      const needHist = !historyProp
      setExtra(null)
      setFetchedHistory(null)
      if (needLead || needHist) {
        Promise.all([
          needLead ? supabase.from('leads').select(DETAIL_COLUMNS).eq('id', leadProp.id).maybeSingle() : Promise.resolve({ data: null }),
          needHist
            ? supabase
                .from('activities')
                .select('type,call_outcome,created_at')
                .eq('lead_id', leadProp.id)
                .order('created_at', { ascending: false })
                .limit(8)
            : Promise.resolve({ data: null })
        ]).then(([l, h]) => {
          if (l.data) setExtra(l.data)
          if (h.data) setFetchedHistory(h.data)
        })
      }
    }
    if (!open) setReady(null)
  }, [open, leadProp?.id]) // eslint-disable-line react-hooks/exhaustive-deps

  // Keep a draft while filling in (phone rang, signal dropped…).
  useEffect(() => {
    if (!open || !leadProp || ready !== leadProp.id) return undefined
    const t = setTimeout(() => {
      if (outcome || notes.trim() || fu.touched) {
        writeDraft('call:' + leadProp.id, { outcome, svChoice, visit, reason, fu, notes, purpose, location, detail, manualStage, saveId: saveId.current })
      } else {
        clearDraft('call:' + leadProp.id)
      }
    }, 400)
    return () => clearTimeout(t)
  }, [open, ready, outcome, svChoice, visit, reason, fu, notes, purpose, location, detail, manualStage]) // eslint-disable-line react-hooks/exhaustive-deps

  const decision = useMemo(
    () => (lead && outcome ? decideCall({ outcome, lead, svChoice, manualStage: manualStage || null, isAdmin }) : null),
    [lead, outcome, svChoice, manualStage, isAdmin]
  )
  const suggestion = useMemo(
    () =>
      lead && outcome
        ? suggestFollowup({ outcome, lead: { ...lead, status: decision?.status || lead.status }, history, now: new Date(), svChoice: decision?.needsVisit ? 'schedule' : svChoice, visit })
        : null,
    [lead, outcome, svChoice, visit, history, decision?.status, decision?.needsVisit]
  )

  // Fill in the suggested follow-up until the employee changes it themselves.
  const sugKey = suggestion ? `${suggestion.action}|${suggestion.date}|${suggestion.time}` : ''
  useEffect(() => {
    if (!suggestion || fu.touched) return
    setFu({ action: suggestion.action || '', date: suggestion.date || '', time: suggestion.time || '', touched: false })
  }, [sugKey]) // eslint-disable-line react-hooks/exhaustive-deps

  if (!lead) return null

  const visitBooked = hasActiveVisit(lead)
  const showFollowup = decision && !decision.blocked && decision.status !== 'lost' && !(decision.status === 'won' && !decision.needsFollowup)
  const need = outcome ? missingDetail(lead, outcome) : null
  const answered = outcome && !UNSUCCESSFUL.includes(outcome)
  const overdue = lead.next_followup_date && lead.next_followup_date < todayStr() && !['won', 'lost'].includes(lead.status)

  // Extra fields — only what the employee actually typed; never blanks a field.
  function extraFields() {
    const x = {}
    if (purpose && purpose !== (lead.purpose || '')) x.purpose = purpose
    if (location.trim() && !lead.location_preference) x.location_preference = location.trim()
    if (need && answered && detail !== '' && detail !== null) {
      if (need.type === 'number') {
        const n = Number(String(detail).replace(/[^0-9.]/g, ''))
        if (n > 0) x[need.key] = n
      } else if (need.type === 'purpose') {
        x.purpose = detail
      } else if (String(detail).trim()) {
        x[need.key] = String(detail).trim()
      }
    }
    return x
  }

  const draftSave =
    decision && !decision.blocked
      ? buildCallSave({ outcome, lead, decision, followup: showFollowup ? fu : null, visit, reason, notes, extra: extraFields() })
      : null
  const after = draftSave ? projectLead(lead, draftSave.leadPatch, new Date().toISOString()) : null
  const sheetBefore = sheetStatus(lead)
  const sheetAfter = after ? sheetStatus(after) : sheetBefore

  async function handleSave() {
    setError('')
    if (!outcome) return setError('Pick the call outcome first.')
    if (decision.blocked) return setError(decision.blocked)
    if (decision.needsReason && !reason) return setError('Pick why the customer is not interested.')
    if (decision.needsVisit) {
      if (!visit.date) return setError('Pick the site visit date.')
      if (visit.date < todayStr()) return setError('That visit date is in the past. If they already visited, use "Site visit → Visit done" instead.')
    }
    if (showFollowup && (decision.needsFollowup || fu.date)) {
      if (!fu.date || !fu.action.trim()) return setError("Every open lead needs a next action and a follow-up date — that's the one rule.")
      if (outcome === 'CB' && !fu.time) return setError('Add the time the customer asked you to call back.')
      if (fromParts(fu.date, fu.time || '23:59') < new Date(Date.now() - 5 * 60000)) return setError('That follow-up time has already passed — pick a later one.')
    }
    if (lock.current) return
    lock.current = true
    setSaving(true)
    try {
      const { leadPatch, activity } = draftSave
      const res = await saveLeadEvent({ leadId: lead.id, saveId: saveId.current, leadPatch, activity })
      clearDraft('call:' + lead.id)
      saveId.current = newSaveId()
      onSaved?.(res.lead ? { ...lead, ...res.lead } : null, res.activity)
      onClose()
    } catch (e) {
      setError(e.message) // everything typed stays on screen
    } finally {
      lock.current = false
      setSaving(false)
    }
  }

  const label = !outcome || decision?.blocked ? 'Save' : decision.saveLabel

  return (
    <Sheet open={open} onClose={onClose} title={`Log call — ${lead.name}`}>
      <div className="space-y-5">
        {restoredDraft && (
          <p className="text-xs text-muted rounded-2xl bg-base px-3 py-2">We kept what you filled in earlier for this lead.</p>
        )}
        {overdue && (
          <p className="text-xs rounded-2xl bg-warning/10 text-ink px-3 py-2">
            Follow-up was due {formatDateHuman(lead.next_followup_date)}
            {lead.next_action ? ` — ${lead.next_action}` : ''}. Logging this call sets the next one.
          </p>
        )}

        <div>
          <p className="text-sm font-semibold mb-2">Call outcome</p>
          <div className="grid grid-cols-3 gap-2">
            {CALL_OUTCOMES.map((o) => (
              <button
                key={o.key}
                type="button"
                onClick={() => {
                  setOutcome(o.key)
                  setError('')
                  setFu((f) => ({ ...f, touched: false }))
                  if (o.key !== 'IN') setSvChoice(null)
                }}
                aria-pressed={outcome === o.key}
                className={`press rounded-xl py-2.5 text-xs font-semibold border ${
                  outcome === o.key ? 'text-white border-transparent' : 'border-line text-ink'
                }`}
                style={outcome === o.key ? { backgroundColor: o.color } : {}}
              >
                {o.key}
                <div className="text-[9px] font-normal opacity-80 mt-0.5 leading-tight">{o.label}</div>
              </button>
            ))}
          </div>
        </div>

        {decision && (
          <StagePreview
            from={lead.status || 'new'}
            to={decision.blocked ? lead.status || 'new' : decision.status}
            lines={[...(decision.notes || []), sheetAfter !== sheetBefore ? SHEET_NOTE[sheetAfter] : null, decision.blocked]}
          />
        )}

        {outcome === 'IN' && !decision?.manual && (
          <Section title={visitBooked ? `Site visit booked — ${formatVisit(lead)}` : 'Schedule a site visit?'}>
            <div className="flex gap-2">
              <Chip active={svChoice === 'schedule'} onClick={() => setSvChoice(svChoice === 'schedule' ? null : 'schedule')}>
                {visitBooked ? 'Reschedule visit' : 'Schedule SV'}
              </Chip>
              <Chip active={svChoice === 'not_yet'} onClick={() => setSvChoice(svChoice === 'not_yet' ? null : 'not_yet')}>
                {visitBooked ? 'Visit still on' : 'Not yet'}
              </Chip>
            </div>
          </Section>
        )}

        {decision?.needsVisit && !decision.blocked && (
          <VisitPicker date={visit.date} time={visit.time} onChange={(date, time) => setVisit({ date, time })} />
        )}

        {decision?.needsReason && !decision.blocked && (
          <Section title="Why not interested?">
            <div className="flex flex-wrap gap-1.5">
              {LOST_REASONS.map((r) => (
                <Chip key={r} tone="danger" active={reason === r} onClick={() => setReason(reason === r ? '' : r)}>
                  {r}
                </Chip>
              ))}
            </div>
          </Section>
        )}

        {need && answered && (
          <Section title={`If you can, ask: ${need.label.toLowerCase()}`} hint="Optional — only saved if you fill it in.">
            {need.type === 'purpose' ? (
              <div className="flex flex-wrap gap-1.5">
                {LEAD_PURPOSES.map((p) => (
                  <Chip key={p} active={detail === p} onClick={() => setDetail(detail === p ? '' : p)}>
                    {p}
                  </Chip>
                ))}
              </div>
            ) : (
              <input
                value={detail}
                onChange={(e) => setDetail(e.target.value)}
                inputMode={need.type === 'number' ? 'decimal' : 'text'}
                placeholder={need.placeholder}
                aria-label={need.label}
                className="w-full rounded-xl border border-line px-3 py-2.5 text-sm bg-base"
              />
            )}
          </Section>
        )}

        {showFollowup && (
          <FollowUpPicker
            label={outcome === 'CB' ? 'Call back when the customer asked' : 'Next follow-up'}
            action={fu.action}
            date={fu.date}
            time={fu.time}
            why={fu.touched ? '' : suggestion?.why}
            required={decision.needsFollowup}
            quickActions={QUICK_NEXT_ACTIONS}
            onChange={(v) => setFu(v)}
          />
        )}

        <div className="rounded-2xl border border-line">
          <button
            type="button"
            onClick={() => setMoreOpen((v) => !v)}
            aria-expanded={moreOpen}
            className="press w-full flex items-center justify-between px-3.5 py-3 text-sm font-semibold"
          >
            Notes & more details
            <IconCaretDown size={14} className={`text-muted transition-transform ${moreOpen ? 'rotate-180' : ''}`} />
          </button>
          {moreOpen && (
            <div className="px-3.5 pb-3.5 space-y-4 border-t border-line pt-3">
              <Section title="Notes">
                <textarea
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  rows={2}
                  className="w-full rounded-xl border border-line px-3 py-2.5 text-sm bg-base"
                  placeholder="Anything worth remembering about this call"
                />
              </Section>
              {need?.type !== 'purpose' && (
                <Section title="Purpose">
                  <div className="flex flex-wrap gap-1.5">
                    {LEAD_PURPOSES.map((p) => (
                      <Chip key={p} active={purpose === p} onClick={() => setPurpose(purpose === p ? lead.purpose || '' : p)}>
                        {p}
                      </Chip>
                    ))}
                  </div>
                </Section>
              )}
              {!lead.location_preference && need?.key !== 'location_preference' && (
                <Section title="Lead's location (city / area)">
                  <input
                    value={location}
                    onChange={(e) => setLocation(e.target.value)}
                    placeholder="e.g. Sevoke Road, Siliguri"
                    className="w-full rounded-xl border border-line px-3 py-2.5 text-sm bg-base"
                  />
                </Section>
              )}
              <Section title="Change stage manually" hint="Only if the automatic stage is wrong.">
                <select
                  value={manualStage}
                  onChange={(e) => setManualStage(e.target.value)}
                  className="w-full rounded-xl border border-line px-3 py-2.5 text-sm bg-base"
                >
                  <option value="">Automatic</option>
                  {STAGES.map((s) => (
                    <option key={s.key} value={s.key}>
                      {s.label}
                    </option>
                  ))}
                </select>
                {manualStage && <p className="text-[11px] text-muted mt-1">Will be saved as {STAGE_MAP[manualStage]?.label}.</p>}
              </Section>
            </div>
          )}
        </div>

        {error && (
          <p className="text-sm text-danger font-medium" role="alert">
            {error}
          </p>
        )}

        <div className="sticky bottom-0 -mx-5 px-5 pt-2 pb-1 bg-sheet">
          <button
            type="button"
            onClick={handleSave}
            disabled={saving || !outcome}
            className={`press w-full py-4 rounded-full text-white font-medium disabled:opacity-50 ${
              decision?.status === 'lost' && !decision?.blocked ? 'bg-danger' : 'bg-accent'
            }`}
          >
            {saving ? 'Saving…' : label}
          </button>
        </div>
      </div>
    </Sheet>
  )
}
