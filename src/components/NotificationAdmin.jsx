import { useState } from 'react'
import { api } from '../lib/notifications.js'
import { Toggle } from './NotificationSettings.jsx'

const CATS = [['cat_new_lead', 'New leads'], ['cat_followup', 'Follow-ups'], ['cat_sitevisit', 'Site visits'], ['cat_overdue', 'Overdue nudges'], ['cat_summary', 'Daily summary'], ['cat_announce', 'Announcements']]

export default function NotificationAdmin() {
  const [open, setOpen] = useState(false)
  const [d, setD] = useState(null)
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState('')
  const [err, setErr] = useState('')
  const [title, setTitle] = useState('')
  const [text, setText] = useState('')

  async function load() {
    try { setD(await api('/api/admin/overview')); setErr('') } catch (e) { setErr(e.message) }
  }
  async function run(fn, ok) {
    setBusy(true); setErr(''); setMsg('')
    try { await fn(); if (ok) setMsg(ok) } catch (e) { setErr(e.message) }
    setBusy(false)
  }
  const setCfg = (patch) => run(async () => { await api('/api/admin/config', { method: 'POST', body: { config: patch } }); await load() }, 'Saved.')
  const today = d?.usage?.[0]

  return (
    <div className="bg-white rounded-2xl border border-line/60 shadow-card p-4">
      <button className="w-full flex items-center justify-between text-left" onClick={() => { const n = !open; setOpen(n); if (n && !d) load() }}>
        <div>
          <p className="text-sm font-semibold">Notification Management</p>
          <p className="text-xs text-muted">Categories, timings, announcements, devices</p>
        </div>
        <span className="text-muted">{open ? '▲' : '▼'}</span>
      </button>

      {open && (
        <div className="mt-3 space-y-4">
          {err && <p className="text-xs text-danger">{err}</p>}
          {msg && <p className="text-xs text-success">{msg}</p>}
          {!d && !err && <p className="text-xs text-muted">Loading…</p>}
          {d && (
            <>
              <div className="flex items-center justify-between rounded-xl bg-danger/5 p-3">
                <div>
                  <p className="text-sm font-semibold">Notification system</p>
                  <p className="text-[11px] text-muted">Switch OFF to pause everything. The CRM itself is not affected.</p>
                </div>
                <Toggle label="Notification system" on={d.config.enabled === '1'} disabled={busy} onChange={(v) => setCfg({ enabled: v ? '1' : '0' })} />
              </div>

              <div className="divide-y divide-line">
                {CATS.map(([k, l]) => (
                  <div key={k} className="flex items-center justify-between py-2">
                    <span className="text-sm">{l}</span>
                    <Toggle label={l} on={d.config[k] === '1'} disabled={busy} onChange={(v) => setCfg({ [k]: v ? '1' : '0' })} />
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-2 gap-3 text-xs">
                <label>Default "before" reminder (minutes)
                  <input type="number" min="0" max="240" defaultValue={d.config.pre_minutes} onBlur={(e) => e.target.value !== d.config.pre_minutes && setCfg({ pre_minutes: e.target.value })} className="mt-1 w-full border border-line rounded-lg px-2 py-1.5 text-sm" />
                </label>
                <label>Overdue nudge after (minutes, sent once)
                  <input type="number" min="15" max="1440" defaultValue={d.config.overdue_delay_min} onBlur={(e) => e.target.value !== d.config.overdue_delay_min && setCfg({ overdue_delay_min: e.target.value })} className="mt-1 w-full border border-line rounded-lg px-2 py-1.5 text-sm" />
                </label>
                <label>Time for follow-ups with no time
                  <input type="time" defaultValue={d.config.default_followup_time} onBlur={(e) => e.target.value && e.target.value !== d.config.default_followup_time && setCfg({ default_followup_time: e.target.value })} className="mt-1 w-full border border-line rounded-lg px-2 py-1.5 text-sm" />
                </label>
                <label>Daily summary time
                  <input type="time" defaultValue={d.config.summary_time} onBlur={(e) => e.target.value && e.target.value !== d.config.summary_time && setCfg({ summary_time: e.target.value })} className="mt-1 w-full border border-line rounded-lg px-2 py-1.5 text-sm" />
                </label>
                <label>Default quiet hours start
                  <input type="time" defaultValue={d.config.quiet_start} onBlur={(e) => e.target.value && e.target.value !== d.config.quiet_start && setCfg({ quiet_start: e.target.value })} className="mt-1 w-full border border-line rounded-lg px-2 py-1.5 text-sm" />
                </label>
                <label>Default quiet hours end
                  <input type="time" defaultValue={d.config.quiet_end} onBlur={(e) => e.target.value && e.target.value !== d.config.quiet_end && setCfg({ quiet_end: e.target.value })} className="mt-1 w-full border border-line rounded-lg px-2 py-1.5 text-sm" />
                </label>
              </div>

              <div>
                <p className="text-sm font-semibold mb-1">Send an announcement</p>
                <input value={title} maxLength={60} onChange={(e) => setTitle(e.target.value)} placeholder="Title" className="w-full border border-line rounded-lg px-3 py-2 text-sm mb-2" />
                <textarea value={text} maxLength={200} onChange={(e) => setText(e.target.value)} placeholder="Message (max 200 characters)" rows={2} className="w-full border border-line rounded-lg px-3 py-2 text-sm" />
                <button disabled={busy || !title.trim() || !text.trim()} onClick={() => run(async () => { await api('/api/admin/announce', { method: 'POST', body: { title, body: text } }); setTitle(''); setText('') }, 'Announcement queued — it goes out within a few minutes.')} className="press mt-2 w-full py-2.5 rounded-full bg-accent text-white text-sm font-semibold disabled:opacity-50">Send to everyone</button>
              </div>

              <div>
                <p className="text-sm font-semibold mb-1">Registered devices ({d.devices.length})</p>
                {d.devices.length === 0 && <p className="text-xs text-muted">No devices yet.</p>}
                {d.devices.map((x) => (
                  <div key={x.dev_id} className="flex items-center justify-between py-1 text-xs">
                    <span>{x.name || 'Unknown'} · {x.label || x.platform} <span className="text-muted">· {new Date(x.last_seen).toLocaleDateString('en-IN')}</span></span>
                    <button className="text-danger font-semibold press" disabled={busy} onClick={() => run(async () => { await api('/api/admin/device/remove', { method: 'POST', body: { dev_id: x.dev_id } }); await load() })}>Remove</button>
                  </div>
                ))}
              </div>

              <div>
                <p className="text-sm font-semibold mb-1">Recent failures</p>
                {d.failures.length === 0 && <p className="text-xs text-muted">None. 🎉</p>}
                {d.failures.map((f, i) => (
                  <p key={i} className="text-[11px] text-muted">{new Date(f.ts).toLocaleString('en-IN')} · {f.kind} · {f.detail}</p>
                ))}
              </div>

              <div>
                <p className="text-sm font-semibold mb-1">Usage</p>
                <p className="text-xs text-muted">
                  Today: {today?.hooks || 0} CRM events received · {today?.sent || 0} notifications accepted by Google · {today?.failed || 0} failed · {today?.skipped || 0} skipped.
                  {' '}Waiting: {d.jobs.find((j) => j.state === 'pending')?.n || 0}.
                </p>
                <p className="text-[11px] text-muted mt-1">For exact Cloudflare numbers open Cloudflare → Workers & Pages → your Worker → Metrics, and D1 → your database → Metrics.</p>
              </div>
              <button className="press text-xs text-accent font-semibold" onClick={load} disabled={busy}>Refresh</button>
            </>
          )}
        </div>
      )}
    </div>
  )
}
