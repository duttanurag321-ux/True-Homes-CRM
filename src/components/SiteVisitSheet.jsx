import { useEffect, useMemo, useRef, useState } from 'react'
import Sheet from './Sheet.jsx'
import { useAuth } from '../lib/AuthContext.jsx'
import { readDraft, writeDraft, clearDraft } from '../lib/useDraft.js'
import { decideVisit, buildVisitSave, suggestVisitFollowup, hasActiveVisit, sheetStatus, projectLead, fromParts, VISIT_FEEDBACK } from '../lib/lifecycle.js'
import { saveLeadEvent, newSaveId } from '../lib/leadEvents.js'
import { todayStr } from '../lib/helpers.js'
import { Chip, Section, VisitPicker, FollowUpPicker, StagePreview, formatVisit } from './LifecycleBits.jsx'

// "Update Site Visit" — used straight from the lead, with or without a phone
// call. Nothing here logs a fake call: it saves a 'visit' activity.

const SHEET_NOTE = {
  'Scheduled Visit': 'Counts as a scheduled site visit.',
  Visited: 'Counts as a site visit.',
  Converted: 'Counts as a booking.',
  Qualified: 'Visit removed from the schedule.'
}

export default function SiteVisitSheet({ lead, open, onClose, onSaved }) {
  const { profile } = useAuth()
  const isAdmin = profile?.role === 'admin'
  const [kind, setKind] = useState(null)
  const [visit, setVisit] = useState({ date: '', time: '' })
  const [feedback, setFeedback] = useState('')
  const [fu, setFu] = useState({ action: '', date: '', time: '', touched: false })
  const [notes, setNotes] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [ready, setReady] = useState(null)
  const lock = useRef(false)
  const saveId = useRef(newSaveId())

  const booked = lead ? hasActiveVisit(lead) : false
  const isWon = lead?.status === 'won'

  useEffect(() => {
    if (open && lead) {
      const d = readDraft('visit:' + lead.id)
      setKind(d?.kind ?? null)
      setVisit(d?.visit || { date: '', time: '' })
      setFeedback(d?.feedback || '')
      setFu(d?.fu || { action: '', date: '', time: '', touched: false })
      setNotes(d?.notes || '')
      saveId.current = d?.saveId || newSaveId()
      setError('')
      setReady(lead.id)
    }
    if (!open) setReady(null)
  }, [open, lead?.id]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!open || !lead || ready !== lead.id) return undefined
    const t = setTimeout(() => {
      if (kind) writeDraft('visit:' + lead.id, { kind, visit, feedback, fu, notes, saveId: saveId.current })
      else clearDraft('visit:' + lead.id)
    }, 400)
    return () => clearTimeout(t)
  }, [open, ready, kind, visit, feedback, fu, notes]) // eslint-disable-line react-hooks/exhaustive-deps

  function choose(k) {
    setKind(k)
    setError('')
    setFeedback('')
    setFu((f) => ({ ...f, touched: false }))
    if (k === 'done') setVisit({ date: lead.sv_date && lead.sv_date <= todayStr() ? lead.sv_date : todayStr(), time: '' })
    else if (k === 'reschedule') setVisit({ date: '', time: lead.sv_time ? lead.sv_time.slice(0, 5) : '' })
    else setVisit({ date: '', time: '' })
  }

  const decision = useMemo(() => (lead && kind ? decideVisit({ kind, lead }) : null), [lead, kind])
  const suggestion = useMemo(
    () => (kind ? suggestVisitFollowup({ kind, visit, feedback, now: new Date() }) : null),
    [kind, visit, feedback]
  )
  const sugKey = suggestion ? `${suggestion.action}|${suggestion.date}|${suggestion.time}` : ''
  useEffect(() => {
    if (!suggestion || fu.touched) return
    setFu({ action: suggestion.action || '', date: suggestion.date || '', time: suggestion.time || '', touched: false })
  }, [sugKey]) // eslint-disable-line react-hooks/exhaustive-deps

  if (!lead) return null

  const markWon = kind === 'done' && feedback === 'booked'
  const closed = markWon || isWon
  const draft =
    decision && !(isWon && !isAdmin)
      ? buildVisitSave({ kind, lead, decision, visit, followup: closed ? null : fu, feedback, notes, markWon })
      : null
  const after = draft ? projectLead(lead, draft.leadPatch, new Date().toISOString()) : null
  const sBefore = sheetStatus(lead)
  const sAfter = after ? sheetStatus(after) : sBefore

  async function handleSave() {
    setError('')
    if (!kind) return setError('Choose what happened with the visit.')
    if (isWon && !isAdmin && kind !== 'done') return setError('This customer has a confirmed booking (Won). Ask an admin to change it.')
    if ((kind === 'schedule' || kind === 'reschedule') && !visit.date) return setError('Pick the visit date.')
    if ((kind === 'schedule' || kind === 'reschedule') && visit.date < todayStr())
      return setError('That date is in the past. If they already visited, choose "Visit done".')
    if (kind === 'done' && (!visit.date || visit.date > todayStr())) return setError('Pick the day they visited (today or earlier).')
    if (!closed) {
      if (!fu.date || !fu.action.trim()) return setError('Set the next follow-up — every open lead needs one.')
      if (fromParts(fu.date, fu.time || '23:59') < new Date(Date.now() - 5 * 60000)) return setError('That follow-up time has already passed — pick a later one.')
    }
    if (lock.current) return
    lock.current = true
    setSaving(true)
    try {
      const res = await saveLeadEvent({ leadId: lead.id, saveId: saveId.current, leadPatch: draft.leadPatch, activity: draft.activity })
      clearDraft('visit:' + lead.id)
      saveId.current = newSaveId()
      onSaved?.(res.lead ? { ...lead, ...res.lead } : null, res.activity)
      onClose()
    } catch (e) {
      setError(e.message)
    } finally {
      lock.current = false
      setSaving(false)
    }
  }

  const options = booked
    ? [
        ['done', 'Visit done'],
        ['reschedule', 'Reschedule'],
        ['missed', 'Did not visit'],
        ['cancel', 'Cancel visit']
      ]
    : [
        ['schedule', 'Schedule visit'],
        ['done', 'Visit done (walk-in)']
      ]

  const label = !kind
    ? 'Save'
    : markWon
    ? 'Save & mark booking'
    : decision?.saveLabel || 'Save'

  return (
    <Sheet open={open} onClose={onClose} title={`Site visit — ${lead.name}`}>
      <div className="space-y-5">
        <div className="rounded-2xl bg-base border border-line px-3.5 py-3">
          <p className="text-xs text-muted font-medium">Current visit</p>
          <p className="text-[15px] font-semibold mt-0.5">{booked ? formatVisit(lead) : 'No visit booked'}</p>
          {lead.site_visit_at && <p className="text-[11px] text-muted mt-0.5">Has visited before.</p>}
        </div>

        <Section title="What happened?">
          <div className="flex flex-wrap gap-1.5">
            {options.map(([k, l]) => (
              <Chip key={k} active={kind === k} onClick={() => choose(k)}>
                {l}
              </Chip>
            ))}
          </div>
        </Section>

        {decision && (
          <StagePreview
            from={lead.status || 'new'}
            to={after?.status || decision.status}
            lines={[
              ...(decision.notes || []),
              kind === 'missed' ? 'Not counted as visited, and not Lost — set a time to rearrange it.' : null,
              sAfter !== sBefore ? SHEET_NOTE[sAfter] : null
            ]}
          />
        )}

        {(kind === 'schedule' || kind === 'reschedule') && (
          <VisitPicker date={visit.date} time={visit.time} onChange={(date, time) => setVisit({ date, time })} title={kind === 'reschedule' ? 'New date & time' : 'Visit date & time'} />
        )}

        {kind === 'done' && (
          <>
            <VisitPicker allowPast date={visit.date} time="" onChange={(date) => setVisit({ date, time: '' })} title="Day of the visit" />
            <Section title="How did it go?">
              <div className="flex flex-wrap gap-1.5">
                {VISIT_FEEDBACK.map((f) => (
                  <Chip key={f.key} active={feedback === f.key} onClick={() => setFeedback(feedback === f.key ? '' : f.key)}>
                    {f.label}
                  </Chip>
                ))}
              </div>
              {feedback === 'disliked' && (
                <p className="text-[11px] text-muted mt-1">Note their objection below. If they are not interested at all, log a call with NI.</p>
              )}
            </Section>
          </>
        )}

        {kind && !closed && (
          <FollowUpPicker action={fu.action} date={fu.date} time={fu.time} why={fu.touched ? '' : suggestion?.why} required onChange={(v) => setFu(v)} />
        )}

        {kind && (
          <Section title="Notes (optional)">
            <textarea
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              rows={2}
              className="w-full rounded-xl border border-line px-3 py-2.5 text-sm bg-base"
              placeholder={feedback === 'disliked' ? 'What didn\u2019t they like?' : 'Anything worth remembering'}
            />
          </Section>
        )}

        {error && (
          <p className="text-sm text-danger font-medium" role="alert">
            {error}
          </p>
        )}

        <div className="sticky bottom-0 -mx-5 px-5 pt-2 pb-1 bg-sheet">
          <button
            type="button"
            onClick={handleSave}
            disabled={saving || !kind}
            className={`press w-full py-4 rounded-full text-white font-medium disabled:opacity-50 ${kind === 'cancel' ? 'bg-danger' : 'bg-accent'}`}
          >
            {saving ? 'Saving…' : label}
          </button>
        </div>
      </div>
    </Sheet>
  )
}
