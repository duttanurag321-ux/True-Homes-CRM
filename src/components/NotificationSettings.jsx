import { useCallback, useEffect, useState } from 'react'
import { useAuth } from '../lib/AuthContext.jsx'
import {
  api, notificationsConfigured, browserSupport, permissionState, enableOnThisDevice, disableOnThisDevice, thisDeviceRegistered
} from '../lib/notifications.js'

export function Toggle({ on, onChange, disabled }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      disabled={disabled}
      onClick={() => onChange(!on)}
      className={`press relative h-6 w-11 rounded-full transition-colors flex-shrink-0 disabled:opacity-50 ${on ? 'bg-success' : 'bg-line'}`}
    >
      <span className={`absolute left-0.5 top-0.5 h-5 w-5 rounded-full bg-white shadow transition-transform ${on ? 'translate-x-5' : 'translate-x-0'}`} />
    </button>
  )
}

const CATS = [
  ['new_lead', 'New leads', 'A lead is assigned or reassigned to you'],
  ['followup', 'Follow-up reminders', 'Before a follow-up and when it is due'],
  ['sitevisit', 'Site visit reminders', 'Before a visit, and if it is rescheduled or cancelled'],
  ['overdue', 'Overdue reminders', 'One nudge if a follow-up is still pending'],
  ['summary', 'Daily summary', 'A morning note with your follow-ups and visits'],
  ['announce', 'Announcements', 'Messages from management']
]
const PRE_OPTIONS = [[0, 'Off'], [5, '5 min'], [10, '10 min'], [15, '15 min'], [30, '30 min'], [60, '1 hour']]

export default function NotificationSettings() {
  const { user } = useAuth()
  const [data, setData] = useState(null)
  const [error, setError] = useState('')
  const [info, setInfo] = useState('')
  const [busy, setBusy] = useState(false)
  const [perm, setPerm] = useState(permissionState())
  const [here, setHere] = useState(thisDeviceRegistered())
  const support = browserSupport()
  const configured = notificationsConfigured()

  const load = useCallback(async () => {
    try {
      setData(await api('/api/me'))
      setError('')
    } catch (e) {
      setError(e.message)
    }
  }, [])

  useEffect(() => {
    if (configured && support === 'ok') load()
  }, [configured, support, load])

  async function run(fn) {
    setBusy(true); setError(''); setInfo('')
    try { await fn() } catch (e) { setError(e.message === 'blocked' ? 'blocked' : e.message === 'dismissed' ? 'You closed the permission box. Tap Enable again when you are ready.' : e.message) }
    setPerm(permissionState()); setHere(thisDeviceRegistered())
    setBusy(false)
  }

  const enable = () => run(async () => { await enableOnThisDevice(user.id); await load(); setInfo('Notifications are on for this phone.') })
  const disable = () => run(async () => { await disableOnThisDevice(); await load(); setInfo('Notifications are off for this phone.') })
  const test = () => run(async () => {
    const r = await api('/api/test', { method: 'POST', body: {} })
    setInfo(r.ok ? 'Test sent. It should appear in a few seconds. If it does not, see "Not receiving?" below.' : 'The test could not be delivered' + (r.removed_invalid ? ' — this phone was removed because its registration expired. Tap Enable again.' : '.') + (r.detail ? ' Reason: ' + r.detail : ''))
    await load()
  })
  const savePref = (patch) => run(async () => {
    setData((d) => ({ ...d, prefs: { ...d.prefs, ...patch } }))
    await api('/api/prefs', { method: 'POST', body: { prefs: patch } })
  })
  const removeDevice = (dev_id) => run(async () => { await api('/api/device/remove', { method: 'POST', body: { dev_id } }); await load() })

  const Card = ({ children }) => <div className="bg-white rounded-2xl border border-line/60 shadow-card p-4">{children}</div>

  if (!configured)
    return (
      <Card>
        <p className="text-sm font-semibold mb-1">Notifications</p>
        <p className="text-xs text-muted">Notifications are not switched on for this CRM yet. Ask your admin.</p>
      </Card>
    )
  if (support !== 'ok')
    return (
      <Card>
        <p className="text-sm font-semibold mb-1">Notifications</p>
        <p className="text-xs text-muted">
          {support === 'ios-install'
            ? 'On iPhone, first add the CRM to your Home Screen (Share → Add to Home Screen), then open it from there to turn notifications on.'
            : 'This browser cannot receive notifications. Please use Chrome on Android (or the installed CRM app).'}
        </p>
      </Card>
    )

  const enabledForMe = here && perm === 'granted'
  const prefs = data?.prefs
  const myDevices = data?.devices || []

  return (
    <Card>
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-sm font-semibold">Notifications</p>
          <p className="text-xs text-muted mt-0.5">
            {enabledForMe ? 'On for this phone' : perm === 'denied' ? 'Blocked in your browser' : 'Off for this phone'}
          </p>
        </div>
        {enabledForMe ? (
          <button onClick={disable} disabled={busy} className="press px-3 py-2 rounded-xl border border-line text-sm font-semibold disabled:opacity-50">Turn off</button>
        ) : (
          <button onClick={enable} disabled={busy || perm === 'denied'} className="press px-3 py-2 rounded-xl bg-accent text-white text-sm font-semibold disabled:opacity-50">Enable</button>
        )}
      </div>

      {(perm === 'denied' || error === 'blocked') && (
        <div className="mt-3 rounded-xl bg-warning/10 p-3 text-xs">
          <p className="font-semibold mb-1">Notifications are blocked for this site</p>
          <p className="text-muted">
            Android Chrome: tap the lock / ⓘ icon beside the address bar → Permissions (or Site settings) → Notifications → Allow.
            Installed app: long-press the app icon → App info → Notifications → turn on. Then come back and tap Enable.
          </p>
        </div>
      )}
      {error && error !== 'blocked' && <p className="mt-3 text-xs text-danger">{error}</p>}
      {info && <p className="mt-3 text-xs text-success">{info}</p>}

      {data && data.enabled === false && (
        <p className="mt-3 text-xs text-warning">Your admin has paused notifications for everyone right now.</p>
      )}

      {data && enabledForMe && (
        <>
          <button onClick={test} disabled={busy} className="press mt-3 w-full py-2.5 rounded-xl bg-accent/10 text-accent text-sm font-semibold disabled:opacity-50">Send a test notification</button>

          <div className="mt-4 divide-y divide-line">
            {CATS.map(([key, label, hint]) => (
              <div key={key} className="flex items-center justify-between gap-3 py-2.5">
                <div>
                  <p className="text-sm font-medium">{label}</p>
                  <p className="text-[11px] text-muted">{data.categories[key] ? hint : 'Switched off by your admin'}</p>
                </div>
                <Toggle on={prefs[key]} onChange={(v) => savePref({ [key]: v })} disabled={busy || !data.categories[key]} />
              </div>
            ))}
          </div>

          <div className="mt-3">
            <p className="text-sm font-medium mb-1">Remind me before a follow-up / visit</p>
            <div className="flex flex-wrap gap-2">
              {PRE_OPTIONS.map(([v, l]) => (
                <button key={v} onClick={() => savePref({ pre_minutes: v })} disabled={busy}
                  className={`press px-3 py-1.5 rounded-full text-xs font-semibold border ${prefs.pre_minutes === v ? 'bg-accent text-white border-accent' : 'border-line text-muted'}`}>{l}</button>
              ))}
            </div>
          </div>

          <div className="mt-3">
            <p className="text-sm font-medium mb-1">Quiet hours <span className="text-muted font-normal text-xs">(held until they end)</span></p>
            <div className="flex items-center gap-2 text-sm">
              <input type="time" value={prefs.quiet_start} onChange={(e) => e.target.value && savePref({ quiet_start: e.target.value })} className="border border-line rounded-lg px-2 py-1.5" />
              <span className="text-muted">to</span>
              <input type="time" value={prefs.quiet_end} onChange={(e) => e.target.value && savePref({ quiet_end: e.target.value })} className="border border-line rounded-lg px-2 py-1.5" />
            </div>
            <p className="text-[11px] text-muted mt-1">Times are India time (IST).</p>
          </div>

          <div className="mt-4">
            <p className="text-sm font-medium mb-1">Your devices</p>
            {myDevices.length === 0 && <p className="text-xs text-muted">None yet.</p>}
            {myDevices.map((d) => (
              <div key={d.dev_id} className="flex items-center justify-between py-1.5 text-xs">
                <span>{d.label || d.platform || 'Device'} <span className="text-muted">· last active {new Date(d.last_seen).toLocaleDateString('en-IN')}</span></span>
                <button onClick={() => removeDevice(d.dev_id)} disabled={busy} className="text-danger font-semibold press">Remove</button>
              </div>
            ))}
          </div>

          <details className="mt-3 text-xs text-muted">
            <summary className="font-semibold text-ink cursor-pointer">Not receiving?</summary>
            <ul className="list-disc pl-4 mt-1 space-y-1">
              <li>Check the phone is online and Notifications are allowed for Chrome / the CRM app.</li>
              <li>Turn off battery saver or "optimise battery" for Chrome / the CRM app.</li>
              <li>Notifications are held during your quiet hours.</li>
              <li>If you force-stop the app, Android may pause notifications until you open it again.</li>
              <li>Still stuck? Tap Turn off, then Enable again.</li>
            </ul>
          </details>
        </>
      )}
    </Card>
  )
}
