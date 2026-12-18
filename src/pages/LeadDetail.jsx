import { useEffect, useState, useCallback } from 'react'
import { useParams, useNavigate, Link } from 'react-router-dom'
import { supabase } from '../lib/supabase.js'
import { useAuth } from '../lib/AuthContext.jsx'
import TopBar from '../components/TopBar.jsx'
import Sheet from '../components/Sheet.jsx'
import { StagePill, OutcomePill } from '../components/Pills.jsx'
import FollowUpSheet from '../components/FollowUpSheet.jsx'
import SiteVisitSheet from '../components/SiteVisitSheet.jsx'
import { VISIT_FEEDBACK_MAP } from '../lib/lifecycle.js'
import { DetailSkeleton } from '../components/Loader.jsx'
import { IconWhatsapp, IconCall, IconCalendar, IconChevron, IconVisit } from '../components/Icons.jsx'
import { useRegisterRefresh } from '../lib/RefreshContext.jsx'
import {
  displayPhone,
  whatsappLink,
  ordinal,
  telLink,
  formatDateHuman,
  formatTime,
  formatINR
} from '../lib/helpers.js'

export default function LeadDetail() {
  const { id } = useParams()
  const navigate = useNavigate()
  const { user, profile } = useAuth()
  const isAdmin = profile?.role === 'admin'
  const [lead, setLead] = useState(null)
  const [activities, setActivities] = useState([])
  const [sheetOpen, setSheetOpen] = useState(false)
  const [visitOpen, setVisitOpen] = useState(false)
  const [loading, setLoading] = useState(true)
  const [deleting, setDeleting] = useState(false)
  const [showFormAnswers, setShowFormAnswers] = useState(false)
  const [agents, setAgents] = useState([])
  const [transferOpen, setTransferOpen] = useState(false)
  const [transferring, setTransferring] = useState(false)

  const load = useCallback(async () => {
    setLoading(true)
    const [{ data: leadData }, { data: acts }] = await Promise.all([
      supabase.from('leads').select('*').eq('id', id).single(),
      supabase.from('activities').select('*').eq('lead_id', id).order('created_at', { ascending: false })
    ])
    setLead(leadData)
    setActivities(acts || [])
    setLoading(false)
  }, [id])

  useEffect(() => {
    load()
  }, [load])

  // After a call / visit save: update this screen in place from what the
  // database returned — no full reload.
  const handleSaved = useCallback(
    (updated, act) => {
      if (updated) setLead(updated)
      if (act) setActivities((prev) => (prev.some((a) => a.id === act.id) ? prev : [act, ...prev]))
      if (!updated || !act) load()
    },
    [load]
  )

  // Lets the pull-down-to-refresh gesture re-run this page's own load().
  useRegisterRefresh(load)

  useEffect(() => {
    supabase
      .from('profiles')
      .select('id,full_name,email')
      .eq('role', 'agent')
      .order('full_name')
      .then(({ data }) => setAgents(data || []))
  }, [])

  async function handleTransfer(toAgentId) {
    setTransferring(true)
    const { error } = await supabase.rpc('transfer_lead', { p_lead_id: id, p_to_agent: toAgentId })
    setTransferring(false)
    setTransferOpen(false)
    if (error) {
      alert('Could not transfer — ' + error.message)
      return
    }
    // A non-admin who just transferred their own lead away can no longer
    // see it (same rule as everywhere else — you only see leads assigned
    // to you) — reloading it in place would just show a blank/broken
    // page, so send them back to their list instead. Admin can still see
    // it either way, so just refresh in place.
    if (isAdmin) {
      load()
    } else {
      navigate('/leads')
    }
  }

  async function handleDelete() {
    if (!confirm(`Delete ${lead.name} permanently? This also removes their call history. This can't be undone.`)) return
    setDeleting(true)
    const { error } = await supabase.from('leads').delete().eq('id', id)
    setDeleting(false)
    if (error) {
      alert('Could not delete — ' + error.message)
      return
    }
    navigate('/leads')
  }

  if (loading || !lead) {
    return (
      <div>
        <TopBar title="Lead" back fallback="/leads" />
        <DetailSkeleton />
      </div>
    )
  }

  return (
    <div>
      <TopBar
        title={lead.name}
        subtitle={(lead.project || 'Unspecified project') + (lead.enquiry_number > 1 ? ` · ${ordinal(lead.enquiry_number)} enquiry` : '')}
        back
        fallback="/leads"
        right={
          <Link to={`/leads/${id}/edit`} className="text-accent text-sm font-semibold press">
            Edit
          </Link>
        }
      />

      <div className="px-4 space-y-4">
        <div className="flex gap-2">
          <a href={telLink(lead.phone)} className="press flex-1 py-3 rounded-full bg-accent text-white text-sm font-semibold flex items-center justify-center gap-2">
            <IconCall size={16} /> Call
          </a>
          <a
            href={whatsappLink(lead.whatsapp_number || lead.phone, `Hi ${lead.name.split(' ')[0]}, `)}
            target="_blank"
            rel="noreferrer"
            className="press flex-1 py-3 rounded-xl bg-success text-white text-sm font-semibold flex items-center justify-center gap-2"
          >
            <IconWhatsapp size={16} /> WhatsApp
          </a>
        </div>

        <div className="bg-white rounded-2xl border border-line/60 shadow-card p-4 space-y-3">
          <div className="flex items-center gap-2 flex-wrap">
            <StagePill stage={lead.status} size="lg" />
            <OutcomePill code={lead.call_status} size="lg" />
          </div>
          <Row label="Phone" value={displayPhone(lead.phone)} />
          {lead.whatsapp_number && <Row label="WhatsApp Number" value={displayPhone(lead.whatsapp_number)} />}
          <Row label="Project" value={lead.project || '—'} />
          <Row label="Source" value={lead.source} />
          {lead.budget_answer && <Row label="Budget (from form)" value={lead.budget_answer} />}
          {lead.visit_plan && <Row label="Visit Plan" value={lead.visit_plan} />}
          {lead.buying_plan && <Row label="Buying Plan" value={lead.buying_plan} />}
          {lead.profession && <Row label="Profession" value={lead.profession} />}
          <Row label="Budget" value={formatINR(lead.budget_max)} />
          {(lead.sqft || lead.katha) && (
            <Row label="Plot size" value={`${lead.sqft ? `${lead.sqft} sqft` : ''}${lead.sqft && lead.katha ? ' · ' : ''}${lead.katha ? `${lead.katha} katha` : ''}`} />
          )}
          <Row label="Location" value={lead.location_preference || '—'} />
          {lead.purpose && <Row label="Purpose" value={lead.purpose} />}
          {lead.status === 'lost' && lead.lost_reason && <Row label="Lost reason" value={lead.lost_reason} />}
          {lead.notes && <Row label="Notes" value={lead.notes} />}
        </div>

        {lead.form_answers && Object.keys(lead.form_answers).length > 0 && (
          <div className="bg-white rounded-2xl border border-line/60 shadow-card p-4">
            <button
              onClick={() => setShowFormAnswers((v) => !v)}
              className="press w-full flex items-center justify-between text-sm font-semibold"
            >
              <span className="flex items-center gap-2">
                <span className="text-accent">📝</span>
                Form Answers
              </span>
              <IconChevron size={14} className={`text-muted transition-transform ${showFormAnswers ? 'rotate-90' : ''}`} />
            </button>
            {showFormAnswers && (
              <div className="mt-3 pt-3 border-t border-line space-y-2.5">
                {Object.entries(lead.form_answers).map(([question, answer]) => (
                  <div key={question}>
                    <p className="text-xs text-muted">{question}</p>
                    <p className="text-sm font-medium mt-0.5">{answer}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        <div className="bg-white rounded-2xl border border-line/60 shadow-card p-4">
          <div className="flex items-center gap-2 text-sm font-semibold mb-1">
            <IconCalendar size={16} className="text-accent" />
            Next follow-up
          </div>
          {lead.next_followup_date ? (
            <>
              <p className="text-[15px] font-medium mt-1">
                {formatDateHuman(lead.next_followup_date)}
                {lead.next_followup_time ? ` at ${formatTime(lead.next_followup_time)}` : ''}
              </p>
              <p className="text-sm text-muted mt-0.5">{lead.next_action}</p>
            </>
          ) : (
            <p className="text-sm text-muted mt-1">
              {lead.status === 'won' || lead.status === 'lost'
                ? 'Closed — no follow-up needed.'
                : lead.call_status
                ? 'No follow-up set.'
                : "Not called yet — log the first call to set one."}
            </p>
          )}
        </div>

        {(lead.sv_date || lead.status === 'sv_scheduled' || lead.site_visit_at) && (
          <div className="bg-white rounded-2xl border border-line/60 shadow-card p-4 flex items-center justify-between gap-3">
            <div>
              <div className="flex items-center gap-2 text-sm font-semibold">
                <IconVisit size={16} className="text-accent" />
                Site visit
              </div>
              <p className="text-[15px] font-medium mt-1">
                {lead.sv_date
                  ? `${formatDateHuman(lead.sv_date)}${lead.sv_time ? ` at ${formatTime(lead.sv_time)}` : ''}`
                  : lead.status === 'sv_scheduled'
                  ? 'Date not set'
                  : 'Visited'}
              </p>
              {lead.site_visit_at && lead.sv_date && <p className="text-xs text-muted mt-0.5">Repeat visit — has visited before</p>}
            </div>
            <button onClick={() => setVisitOpen(true)} className="press px-3.5 py-2 rounded-xl bg-base border border-line text-sm font-semibold flex-shrink-0">
              Update
            </button>
          </div>
        )}

        {(isAdmin || lead.assigned_to === user.id) && (
          <div className="bg-white rounded-2xl border border-line/60 shadow-card p-4 flex items-center justify-between">
            <div>
              <p className="text-xs text-muted font-medium">Assigned to</p>
              <p className="text-sm font-semibold mt-0.5">
                {isAdmin
                  ? agents.find((a) => a.id === lead.assigned_to)?.full_name ||
                    agents.find((a) => a.id === lead.assigned_to)?.email ||
                    (lead.assigned_to ? 'Agent' : 'Unassigned — in Lead Pool')
                  : 'You'}
              </p>
            </div>
            <button onClick={() => setTransferOpen(true)} className="press px-3.5 py-2 rounded-xl bg-base border border-line text-sm font-semibold">
              Transfer
            </button>
          </div>
        )}


        <div>
          <p className="text-sm font-semibold mb-2 mt-2">Activity timeline</p>
          <div className="space-y-2 pb-8">
            {activities.length === 0 && <p className="text-sm text-muted py-6 text-center">No activity logged yet.</p>}
            {activities.map((a) => (
              <div key={a.id} className="bg-white rounded-xl border border-line/60 p-3.5">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2 flex-wrap">
                    {a.call_outcome && <OutcomePill code={a.call_outcome} />}
                    {a.type === 'visit' && <VisitTag a={a} />}
                    <span className="text-xs text-muted">
                      {new Date(a.created_at).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })} ·{' '}
                      {new Date(a.created_at).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' })}
                    </span>
                  </div>
                </div>
                {a.type === 'visit' && visitLine(a) && <p className="text-sm mt-1.5">{visitLine(a)}</p>}
                {a.type === 'call' && a.visit_date && (
                  <p className="text-sm mt-1.5">Site visit set for {formatDateHuman(a.visit_date)}{a.visit_time ? ` · ${formatTime(a.visit_time)}` : ''}</p>
                )}
                {a.reason && a.type === 'call' && <p className="text-sm mt-1.5">Lost reason: {a.reason}</p>}
                {a.next_action && <p className="text-sm mt-1.5">Next: {a.next_action}</p>}
                {a.followup_date && (
                  <p className="text-xs text-muted mt-0.5">
                    Follow up {formatDateHuman(a.followup_date)} {a.followup_time ? `· ${formatTime(a.followup_time)}` : ''}
                  </p>
                )}
                {a.notes && <p className="text-sm text-muted mt-1.5 italic">"{a.notes}"</p>}
              </div>
            ))}
          </div>
        </div>

        {profile?.role === 'admin' && (
          <button
            onClick={handleDelete}
            disabled={deleting}
            className="press w-full py-3 rounded-xl bg-danger/10 text-danger font-semibold text-sm disabled:opacity-50"
          >
            {deleting ? 'Deleting…' : 'Delete this lead'}
          </button>
        )}
      </div>

      {/* Sticky actions — the main nav is hidden on this screen so these stay in thumb reach. */}
      <div className="fixed bottom-0 left-0 right-0 z-30 pointer-events-none">
        <div className="mx-auto max-w-md px-4" style={{ paddingBottom: 'max(0.75rem, env(safe-area-inset-bottom))' }}>
          <div className="glass pointer-events-auto rounded-full border border-white/60 dark:border-white/10 shadow-card flex gap-1.5 p-1.5">
            <button onClick={() => setSheetOpen(true)} className="press flex-1 h-12 rounded-full bg-ink text-white text-sm font-semibold flex items-center justify-center gap-2">
              <IconCall size={16} /> Log call & update
            </button>
            <button onClick={() => setVisitOpen(true)} className="press h-12 px-4 rounded-full bg-base border border-line text-ink text-sm font-semibold flex items-center justify-center gap-1.5">
              <IconVisit size={16} /> Site visit
            </button>
          </div>
        </div>
      </div>

      <FollowUpSheet lead={lead} open={sheetOpen} onClose={() => setSheetOpen(false)} onSaved={handleSaved} history={activities} />
      <SiteVisitSheet lead={lead} open={visitOpen} onClose={() => setVisitOpen(false)} onSaved={handleSaved} />

      <Sheet open={transferOpen} onClose={() => setTransferOpen(false)} title={`Transfer ${lead.name}`}>
        <div className="space-y-2">
          {agents
            .filter((a) => a.id !== lead.assigned_to)
            .map((a) => (
              <button
                key={a.id}
                onClick={() => handleTransfer(a.id)}
                disabled={transferring}
                className="press w-full flex items-center justify-between bg-base rounded-xl border border-line px-4 py-3 text-left disabled:opacity-50"
              >
                <span className="text-sm font-medium">{a.full_name || a.email}</span>
              </button>
            ))}
          {agents.length <= 1 && <p className="text-sm text-muted text-center py-4">No other agents to transfer to.</p>}
        </div>
      </Sheet>
    </div>
  )
}

function Row({ label, value, sub, mono }) {
  return (
    <div className="flex items-start justify-between gap-4 text-sm">
      <span className="text-muted flex-shrink-0">{label}</span>
      <div className="text-right">
        <p className={`font-medium ${mono ? 'font-mono text-xs' : ''}`}>{value}</p>
        {sub && <p className="text-xs text-muted">{sub}</p>}
      </div>
    </div>
  )
}

const VISIT_KIND = {
  schedule: 'Visit scheduled',
  reschedule: 'Visit rescheduled',
  done: 'Visit done',
  missed: 'Did not visit',
  cancel: 'Visit cancelled'
}

function VisitTag({ a }) {
  const kind = (a.reason || '').split(':')[0]
  const bad = kind === 'missed' || kind === 'cancel'
  return (
    <span className={`text-[11px] font-semibold px-2 py-0.5 rounded-full ${bad ? 'bg-danger/10 text-danger' : 'bg-accent/10 text-accent'}`}>
      {VISIT_KIND[kind] || 'Site visit'}
    </span>
  )
}

function visitLine(a) {
  const [kind, fb] = (a.reason || '').split(':')
  const when = a.visit_date ? `${formatDateHuman(a.visit_date)}${a.visit_time ? ` · ${formatTime(a.visit_time)}` : ''}` : ''
  if (kind === 'done') return [when && `Visited ${when}`, fb && VISIT_FEEDBACK_MAP[fb]?.label].filter(Boolean).join(' — ')
  if (kind === 'missed' || kind === 'cancel') return when ? `Was booked for ${when}` : ''
  return when ? `For ${when}` : ''
}
