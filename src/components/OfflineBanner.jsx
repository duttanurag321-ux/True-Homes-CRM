import { useEffect, useRef, useState } from 'react'
import { useRefreshTrigger } from '../lib/RefreshContext.jsx'
import { LiquidGlassToast } from './glass/LiquidGlass.jsx'

// Slim notice at the top when there is no internet. When the signal comes
// back it says so, and quietly reloads the screen that is open.
export default function OfflineBanner() {
  const [online, setOnline] = useState(typeof navigator === 'undefined' ? true : navigator.onLine !== false)
  const [showBack, setShowBack] = useState(false)
  const [cached, setCached] = useState(false)
  const trigger = useRefreshTrigger()
  const wasOffline = useRef(false)

  useEffect(() => {
    const off = () => { setOnline(false); wasOffline.current = true; setShowBack(false) }
    const on = () => {
      setOnline(true)
      setCached(false)
      if (wasOffline.current) {
        wasOffline.current = false
        setShowBack(true)
        setTimeout(() => setShowBack(false), 2500)
        Promise.resolve(trigger?.()).catch(() => {})
      }
    }
    const served = () => setCached(true)
    window.addEventListener('offline', off)
    window.addEventListener('online', on)
    window.addEventListener('th-cache-served', served)
    return () => {
      window.removeEventListener('offline', off)
      window.removeEventListener('online', on)
      window.removeEventListener('th-cache-served', served)
    }
  }, [trigger])

  const show = !online || showBack
  return (
    <LiquidGlassToast show={show} role="status" aria-live="polite" className={`lg-strong px-4 py-2.5 text-center text-sm ${online ? 'lg-ok' : ''}`}>
      <span className="relative">
        {online
          ? 'Back online'
          : cached
          ? "You're offline. Showing what you opened earlier. Changes can't be saved yet."
          : "You're offline. Changes can't be saved until you're back online."}
      </span>
    </LiquidGlassToast>
  )
}
