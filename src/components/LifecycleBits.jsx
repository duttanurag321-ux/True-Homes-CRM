// Small shared pieces used by the call sheet and the site-visit sheet.
// They use the app's existing tokens (bg-base, border-line, bg-ink, accent…)
// so they look the same as the rest of the app in light and dark mode.
import { useState } from 'react'
import { STAGE_MAP } from '../lib/constants.js'
import { formatDateHuman, formatTime, todayStr } from '../lib/helpers.js'
import { SHORTCUTS, applyShortcut, visitDateChips, VISIT_TIMES, WORK_START, WORK_END, fromParts } from '../lib/lifecycle.js'

export const whenText = (date, time) =>
  date ? `${formatDateHuman(date)}${time ? ` · ${formatTime(time)}` : ''}` : '—'

export function Chip({ active, onClick, children, tone }) {
  const activeCls = tone === 'danger' ? 'bg-danger text-white border-danger' : 'bg-ink text-white border-ink'
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={!!active}
      className={`press px-3 py-1.5 rounded-full text-xs font-semibold border ${active ? activeCls : 'bg-base text-ink border-line'}`}
    >
      {children}
    </button>
  )
}

export function Section({ title, hint, children }) {
  return (
    <div>
      {title && <p className="text-sm font-semibold mb-2">{title}</p>}
      {children}
      {hint && <p className="text-[11px] text-muted mt-1">{hint}</p>}
    </div>
  )
}

// Date + time for a site-visit appointment.
export function VisitPicker({ date, time, onChange, allowPast = false, title = 'Visit date & time' }) {
  const chips = allowPast ? [] : visitDateChips(new Date())
  const [custom, setCustom] = useState(false)
  const chipDates = chips.map((c) => c.date)
  const showCustom = custom || allowPast || (date && !chipDates.includes(date))
  return (
    <Section title={title}>
      {!allowPast && (
        <div className="flex flex-wrap gap-1.5">
          {chips.map((c) => (
            <Chip key={c.label + c.date} active={date === c.date && !custom} onClick={() => { setCustom(false); onChange(c.date, time) }}>
              {c.label}
            </Chip>
          ))}
          <Chip active={showCustom} onClick={() => setCustom(true)}>Custom</Chip>
        </div>
      )}
      {showCustom && (
        <input
          type="date"
          value={date || ''}
          min={allowPast ? undefined : todayStr()}
          max={allowPast ? todayStr() : undefined}
          onChange={(e) => onChange(e.target.value, time)}
          className="mt-2 w-full rounded-xl border border-line px-3 py-2.5 text-sm bg-base"
        />
      )}
      {!allowPast && (
        <>
          <div className="flex flex-wrap gap-1.5 mt-2">
            {VISIT_TIMES.map((t) => (
              <Chip key={t} active={time === t} onClick={() => onChange(date, time === t ? '' : t)}>
                {formatTime(t)}
              </Chip>
            ))}
          </div>
          <input
            type="time"
            value={time || ''}
            onChange={(e) => onChange(date, e.target.value)}
            aria-label="Visit time"
            className="mt-2 w-full rounded-xl border border-line px-3 py-2.5 text-sm bg-base"
          />
        </>
      )}
    </Section>
  )
}

// Next follow-up: shortcuts, custom date/time, and what it will be.
export function FollowUpPicker({ action, date, time, onChange, why, required, quickActions = [], label = 'Next follow-up' }) {
  const [custom, setCustom] = useState(false)
  const pick = (k) => {
    const r = applyShortcut(k, new Date())
    if (r) onChange({ action, ...r, touched: true })
    setCustom(false)
  }
  const h = time ? Number(time.slice(0, 2)) : null
  const outside = h !== null && (h < WORK_START || h >= WORK_END)
  const past = date && fromParts(date, time || '23:59') < new Date(Date.now() - 5 * 60000)
  return (
    <div className="rounded-2xl border border-line bg-base p-3.5 space-y-3">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs text-muted font-medium">{label}{required ? '' : ' (optional)'}</p>
          <p className="text-[15px] font-semibold mt-0.5">{date ? whenText(date, time) : 'Not set'}</p>
          {why && <p className="text-[11px] text-muted mt-0.5">{why}</p>}
        </div>
      </div>
      <div className="flex flex-wrap gap-1.5">
        {SHORTCUTS.map((s) => (
          <button
            key={s.key}
            type="button"
            onClick={() => pick(s.key)}
            className="press text-[11px] px-2.5 py-1 rounded-full bg-sheet border border-line text-ink font-medium"
          >
            {s.label}
          </button>
        ))}
        <button
          type="button"
          onClick={() => setCustom((v) => !v)}
          className={`press text-[11px] px-2.5 py-1 rounded-full border font-medium ${custom ? 'bg-ink text-white border-ink' : 'bg-sheet border-line text-ink'}`}
        >
          Custom
        </button>
      </div>
      {custom && (
        <div className="grid grid-cols-2 gap-2">
          <input
            type="date"
            value={date || ''}
            min={todayStr()}
            onChange={(e) => onChange({ action, date: e.target.value, time, touched: true })}
            aria-label="Follow-up date"
            className="w-full rounded-xl border border-line px-3 py-2.5 text-sm bg-sheet"
          />
          <input
            type="time"
            value={time || ''}
            onChange={(e) => onChange({ action, date, time: e.target.value, touched: true })}
            aria-label="Follow-up time"
            className="w-full rounded-xl border border-line px-3 py-2.5 text-sm bg-sheet"
          />
        </div>
      )}
      {outside && <p className="text-[11px] text-warning font-medium">That's outside working hours (8 AM – 8 PM).</p>}
      {past && <p className="text-[11px] text-danger font-medium">That time has already passed — pick a later one.</p>}
      <div>
        <input
          value={action || ''}
          onChange={(e) => onChange({ action: e.target.value, date, time, touched: true })}
          placeholder="Next action, e.g. Call again after he checks with wife"
          aria-label="Next action"
          className="w-full rounded-xl border border-line px-3 py-2.5 text-sm bg-sheet"
        />
        {quickActions.length > 0 && (
          <div className="flex gap-1.5 mt-2 flex-wrap">
            {quickActions.map((a) => (
              <button
                key={a}
                type="button"
                onClick={() => onChange({ action: a, date, time, touched: true })}
                className="press text-[11px] px-2.5 py-1 rounded-full bg-sheet border border-line text-muted"
              >
                {a}
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}

// "What saving will do" — automatic pipeline preview.
export function StagePreview({ from, to, lines = [] }) {
  const a = STAGE_MAP[from] || STAGE_MAP.new
  const b = STAGE_MAP[to] || a
  const changed = from !== to
  return (
    <div className="rounded-2xl bg-base border border-line px-3.5 py-3">
      <p className="text-xs text-muted font-medium">Pipeline</p>
      <div className="flex items-center gap-2 mt-1 flex-wrap text-sm font-semibold">
        <span style={{ color: a.color }}>{a.label}</span>
        {changed ? (
          <>
            <span className="text-muted">→</span>
            <span style={{ color: b.color }}>{b.label}</span>
          </>
        ) : (
          <span className="text-muted font-normal text-xs">stays the same</span>
        )}
      </div>
      {lines.filter(Boolean).map((l) => (
        <p key={l} className="text-[11px] text-muted mt-1">{l}</p>
      ))}
    </div>
  )
}

export function formatVisit(lead) {
  return lead?.sv_date ? whenText(lead.sv_date, lead.sv_time) : null
}
