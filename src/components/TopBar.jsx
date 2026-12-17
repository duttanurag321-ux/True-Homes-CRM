import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { IconBack } from './Icons.jsx'

// Slides out of the way while you scroll down a list, and comes straight back
// when you scroll up (or are at the top) — like Instagram's header.
function useHideOnScroll() {
  const [hidden, setHidden] = useState(false)
  useEffect(() => {
    const el = document.getElementById('root')
    if (!el) return undefined
    let last = el.scrollTop
    let ticking = false
    function onScroll() {
      if (ticking) return
      ticking = true
      requestAnimationFrame(() => {
        ticking = false
        const y = el.scrollTop
        const dy = y - last
        if (y <= 8) setHidden(false)
        else if (dy > 6 && y > 70) setHidden(true)
        else if (dy < -6) setHidden(false)
        if (Math.abs(dy) > 6 || y <= 8) last = y
      })
    }
    el.addEventListener('scroll', onScroll, { passive: true })
    return () => el.removeEventListener('scroll', onScroll)
  }, [])
  return hidden
}

export default function TopBar({ title, subtitle, back, right, fallback = '/' }) {
  const navigate = useNavigate()
  const hidden = useHideOnScroll()

  function handleBack() {
    // navigate(-1) assumes there's a previous page in THIS session's
    // history — true when you tapped into this page from inside the
    // app, but not when a notification (or any direct link) opened it
    // fresh. history.state.idx is how deep into the app's own
    // navigation we are; 0 means there's nothing behind us to go back
    // to, so fall back to a real destination instead of doing nothing
    // (or exiting the app entirely).
    if (window.history.state && window.history.state.idx > 0) {
      navigate(-1)
    } else {
      navigate(fallback, { replace: true })
    }
  }

  return (
    <div
      className="topbar-fade sticky top-0 z-30 px-5 pt-4 pb-6 safe-top transition-transform duration-300 ease-out"
      style={{ transform: hidden ? 'translateY(-110%)' : 'none' }}
    >
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center min-w-0">
          {back && (
            <button
              onClick={handleBack}
              aria-label="Back"
              className="press mr-3 h-11 w-11 flex-shrink-0 rounded-full bg-white border border-white/70 dark:border-white/10 shadow-card flex items-center justify-center text-ink"
            >
              <IconBack size={20} />
            </button>
          )}
          <div className="min-w-0">
            <h1 className="text-[1.75rem] leading-tight font-normal tracking-tight truncate">{title}</h1>
            {subtitle && <p className="text-sm text-muted">{subtitle}</p>}
          </div>
        </div>
        {right}
      </div>
    </div>
  )
}
