// Small shared pieces used by the call sheet and the site-visit sheet.
// They use the app's existing tokens (bg-base, border-line, bg-ink, accent…)
// so they look the same as the rest of the app in light and dark mode.
//
// One size system for everything in these sheets:
//   section title 14px semibold · chips 36px tall, 13px · fields 44px tall
//   helper text 12px · cards 16px radius, 14px padding
import { useState } from 'react'
import { STAGE_MAP } from '../lib/constants.js'
import { formatDateHuman, formatTime, todayStr } from '../lib/helpers.js'
import { SHORTCUTS, applyShortcut, visitDateChips, VISIT_TIMES, WORK_START, WORK_END, fromParts } from '../lib/lifecycle.js'

export const FIELD = 'block w-full min-w-0 h-11 rounded-xl border border-line px-3.5 text-[0.9375rem] bg-base'
export const AREA = 'block w-full min-w-0 rounded-xl border border-line px-3.5 py-2.5 text-[0.9375rem] bg-base'

export const whenText = (date, time) =>
  date ? `${formatDateHuman(date)}${time ? ` · ${formatTime(time)}` : ''}` : '—'

// on="sheet" when the chip sits on the sheet background, "card" inside a bg-base card
export function Chip({ active, onClick, children, tone, on = 'sheet', small }) {
  const activeCls = tone === 'danger' ? 'bg-danger text-white border-danger' : 'bg-ink text-white border-ink'
  const idle = on === 'card' ? 'bg-sheet text-ink border-line' : 'bg-base text-ink border-line'
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={!!active}
      className={`press inline-flex items-center justify-center rounded-full border font-medium whitespace-nowrap ${
        small ? 'h-8 px-3 text-xs' : 'h-9 px-3.5 text-[0.8125rem]'
      } ${active ? activeCls : idle}`}
    >
      {children}
    </button>
  )
}

export function Chips({ children }) {
  return <div className="flex flex-wrap gap-2">{children}</div>
}

export function Section({ title, hint, children }) {
  return (
    <div>
      {title && <p className="text-sm font-semibold mb-2.5">{title}</p>}
      {children}
      {hint && <p className="text-xs text-muted mt-1.5">{hint}</p>}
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
        <Chips>
          {chips.map((c) => (
            <Chip key={c.label + c.date} active={date === c.date && !custom} onClick={() => { setCustom(false); onChange(c.date, time) }}>
              {c.label}
            </Chip>
          ))}
          <Chip active={showCustom} onClick={() => setCustom(true)}>Other date</Chip>
        </Chips>
      )}
      {showCustom && (
        <input
          type="date"
          value={date || ''}
          min={allowPast ? undefined : todayStr()}
          max={allowPast ? todayStr() : undefined}
          onChange={(e) => onChange(e.target.value, time)}
          aria-label="Visit date"
          className={`${FIELD} ${allowPast ? '' : 'mt-2.5'}`}
        />
      )}
      {!allowPast && (
        <>
          <p className="text-xs text-muted mt-3.5 mb-2">Time</p>
          <Chips>
            {VISIT_TIMES.map((t) => (
              <Chip key={t} active={time === t} onClick={() => onChange(date, time === t ? '' : t)}>
                {formatTime(t)}
              </Chip>
            ))}
          </Chips>
          <input
            type="time"
            value={time || ''}
            onChange={(e) => onChange(date, e.target.value)}
            aria-label="Visit time"
            className={`${FIELD} mt-2.5`}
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
  const field = FIELD.replace('bg-base', 'bg-sheet')
  return (
    <div className="rounded-2xl border border-line bg-base p-3.5 space-y-3.5">
      <div>
        <p className="text-xs text-muted font-medium">
          {label}
          {required ? '' : ' (optional)'}
        </p>
        <p className="text-[1rem] font-semibold mt-0.5">{date ? whenText(date, time) : 'Not set'}</p>
        {why && <p className="text-xs text-muted mt-0.5">{why}</p>}
      </div>

      <Chips>
        {SHORTCUTS.map((s) => (
          <Chip key={s.key} on="card" small onClick={() => pick(s.key)}>
            {s.label}
          </Chip>
        ))}
        <Chip on="card" small active={custom} onClick={() => setCustom((v) => !v)}>
          Custom
        </Chip>
      </Chips>

      {custom && (
        <div className="grid grid-cols-2 gap-2">
          <label className="min-w-0">
            <span className="block text-xs text-muted mb-1">Date</span>
            <input
              type="date"
              value={date || ''}
              min={todayStr()}
              onChange={(e) => onChange({ action, date: e.target.value, time, touched: true })}
              className={field}
            />
          </label>
          <label className="min-w-0">
            <span className="block text-xs text-muted mb-1">Time</span>
            <input
              type="time"
              value={time || ''}
              onChange={(e) => onChange({ action, date, time: e.target.value, touched: true })}
              className={field}
            />
          </label>
        </div>
      )}
      {outside && <p className="text-xs text-warning font-medium">That's outside working hours (8 AM – 8 PM).</p>}
      {past && <p className="text-xs text-danger font-medium">That time has already passed — pick a later one.</p>}

      <div>
        <span className="block text-xs text-muted mb-1">Next action</span>
        <input
          value={action || ''}
          onChange={(e) => onChange({ action: e.target.value, date, time, touched: true })}
          placeholder="e.g. Call again after he checks with wife"
          aria-label="Next action"
          className={field}
        />
        {quickActions.length > 0 && (
          <div className="mt-2.5">
            <Chips>
              {quickActions.map((a) => (
                <Chip key={a} on="card" small active={action === a} onClick={() => onChange({ action: a, date, time, touched: true })}>
                  {a}
                </Chip>
              ))}
            </Chips>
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
      <div className="flex items-center gap-2 mt-0.5 flex-wrap text-[0.9375rem] font-semibold">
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
        <p key={l} className="text-xs text-muted mt-1">
          {l}
        </p>
      ))}
    </div>
  )
}

// Small notice strip (draft restored, overdue follow-up…)
export function Notice({ tone, children }) {
  return (
    <p className={`text-[0.8125rem] leading-snug rounded-2xl px-3.5 py-2.5 ${tone === 'warning' ? 'bg-warning/10 text-ink' : 'bg-base text-muted'}`}>
      {children}
    </p>
  )
}

export function formatVisit(lead) {
  return lead?.sv_date ? whenText(lead.sv_date, lead.sv_time) : null
}
