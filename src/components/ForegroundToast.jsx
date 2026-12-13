import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'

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

  if (!toast) return null
  return (
    <button
      onClick={() => {
        navigate('/' + String(toast.path || '').replace(/^\/+/, ''))
        setToast(null)
      }}
      className="fixed top-3 left-3 right-3 z-[60] mx-auto max-w-md text-left bg-white border border-line shadow-lg rounded-2xl px-4 py-3 fade-in"
      style={{ marginTop: 'env(safe-area-inset-top)' }}
    >
      <p className="text-sm font-semibold">{toast.title}</p>
      {toast.body && <p className="text-xs text-muted mt-0.5">{toast.body}</p>}
    </button>
  )
}
