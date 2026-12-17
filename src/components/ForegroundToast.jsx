import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { LiquidGlassToast } from './glass/LiquidGlass.jsx'

// Shows an in-app banner when a notification arrives while the CRM is open,
// and handles "open this screen" messages from the service worker when a
// notification is tapped. No network use.
export default function ForegroundToast() {
  const [toast, setToast] = useState(null)
  const navigate = useNavigate()

  useEffect(() => {
    if (!('serviceWorker' in navigator)) return
    const onMsg = (e) => {
      const d = e.data || {}
      if (d.type === 'th-push') setToast({ title: d.title, body: d.body, path: d.path })
      if (d.type === 'th-open') navigate(d.path || '/')
    }
    navigator.serviceWorker.addEventListener('message', onMsg)
    return () => navigator.serviceWorker.removeEventListener('message', onMsg)
  }, [navigate])

  useEffect(() => {
    if (!toast) return
    const t = setTimeout(() => setToast(null), 8000)
    return () => clearTimeout(t)
  }, [toast])

  return (
    <LiquidGlassToast
      show={!!toast}
      as="button"
      onClick={() => {
        navigate('/' + String(toast?.path || '').replace(/^\/+/, ''))
        setToast(null)
      }}
      className="lg-strong block w-full text-left px-4 py-3"
    >
      <span className="relative block">
        <span className="block text-sm font-semibold">{toast?.title}</span>
        {toast?.body && <span className="block text-xs text-muted mt-0.5">{toast.body}</span>}
      </span>
    </LiquidGlassToast>
  )
}
