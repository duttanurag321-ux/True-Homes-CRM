import { useNavigate } from 'react-router-dom'
import { StagePill, OutcomePill } from './Pills.jsx'
import { IconWhatsapp, IconCall, IconCalendar } from './Icons.jsx'
import { ordinal, displayPhone, whatsappLink, telLink, formatDateHuman, formatTime, formatINRCompact } from '../lib/helpers.js'

export default function LeadCard({ lead, onLogClick, showFollowUp = true, selectable = false, selected = false, onToggleSelect }) {
  const navigate = useNavigate()
  const overdue = lead.next_followup_date && lead.next_followup_date < new Date().toISOString().slice(0, 10)

  return (
    <div
      className="bg-white rounded-[1.5rem] shadow-card border border-white/70 dark:border-white/10 p-4 press cursor-pointer flex gap-3 fade-in"
      onClick={() => (selectable ? onToggleSelect?.(lead.id) : navigate(`/leads/${lead.id}`))}
    >
      {selectable && (
        <input
          type="checkbox"
          checked={selected}
          onChange={() => onToggleSelect?.(lead.id)}
          onClick={(e) => e.stopPropagation()}
          className="h-4 w-4 rounded mt-1 flex-shrink-0"
        />
      )}
      <div className="flex-1 min-w-0">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          {/* Project first, above the name — it's the first thing an
              agent needs to know before picking up the phone. */}
          <p className={`text-[11px] font-bold uppercase tracking-wide truncate mb-0.5 ${lead.project ? 'text-accent' : 'text-muted/70'}`}>
            {lead.project || 'Unspecified project'}
          </p>
          <p className="font-semibold text-[15px] truncate">
            {lead.name}
            {lead.enquiry_number > 1 && (
              <span className="ml-2 align-middle text-[10px] font-bold uppercase tracking-wide px-1.5 py-0.5 rounded bg-amber-100 text-amber-800">
                {ordinal(lead.enquiry_number)} enquiry
              </span>
            )}
          </p>
          <p className="text-sm text-muted">{displayPhone(lead.phone)}</p>
          {lead.whatsapp_number && (
            <p className="text-xs text-success font-medium mt-0.5 flex items-center gap-1">
              <IconWhatsapp size={11} />
              <span className="text-muted font-normal">WhatsApp number:</span> {displayPhone(lead.whatsapp_number)}
            </p>
          )}
        </div>
        <div className="flex gap-1.5 flex-shrink-0">
          <a
            href={telLink(lead.phone)}
            onClick={(e) => e.stopPropagation()}
            aria-label={`Call ${lead.name || ""}`} className="lg-press h-11 w-11 rounded-full bg-[rgb(var(--ink)/0.06)] text-ink flex items-center justify-center ring-1 ring-[rgb(var(--ink)/0.06)]"
          >
            <IconCall size={17} />
          </a>
          <a
            href={whatsappLink(lead.whatsapp_number || lead.phone, `Hi ${lead.name?.split(' ')[0] || ''}, `)}
            target="_blank"
            rel="noreferrer"
            onClick={(e) => e.stopPropagation()}
            aria-label={`WhatsApp ${lead.name || ""}`} className="lg-press h-11 w-11 rounded-full bg-success/12 text-success flex items-center justify-center ring-1 ring-success/20"
          >
            <IconWhatsapp size={16} />
          </a>
        </div>
      </div>

      <div className="flex items-center gap-1.5 mt-3 flex-wrap">
        <StagePill stage={lead.status} />
        <OutcomePill code={lead.call_status} />
        {lead.budget_max ? (
          <span className="text-[11px] text-muted font-medium">{formatINRCompact(lead.budget_max)}</span>
        ) : null}
        {lead.katha ? <span className="text-[11px] text-muted font-medium">{lead.katha} katha</span> : null}
      </div>

      {showFollowUp && lead.next_followup_date && (
        <div
          className={`flex items-center gap-1.5 mt-3 pt-3 border-t border-line text-xs font-medium ${
            overdue ? 'text-danger' : 'text-muted'
          }`}
        >
          <IconCalendar size={14} />
          <span>
            Follow up {formatDateHuman(lead.next_followup_date)}
            {lead.next_followup_time ? ` · ${formatTime(lead.next_followup_time)}` : ''}
          </span>
          {lead.next_action && <span className="truncate">— {lead.next_action}</span>}
        </div>
      )}

      {onLogClick && (
        <button
          onClick={(e) => {
            e.stopPropagation()
            onLogClick(lead)
          }}
          className="press mt-3 w-full py-2.5 rounded-full bg-accent text-white text-sm font-semibold"
        >
          Log call & follow-up
        </button>
      )}
      </div>
    </div>
  )
}
