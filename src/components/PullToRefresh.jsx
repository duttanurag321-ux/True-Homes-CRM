import { useEffect, useRef, useState } from 'react'
import { useRefreshTrigger } from '../lib/RefreshContext.jsx'
import { Spinner } from './Loader.jsx'

const THRESHOLD = 70 // px of pull before letting go triggers a refresh
const MIN_SPIN_MS = 600 // keep the spinner visible long enough to be seen

// Attaches a native touch gesture to the app's one scrollable container
// (#root — see index.css) instead of each page building its own: pull
// down while already at the top of a list, and whatever page is
// currently mounted re-runs its own `load()` (registered via
// useRegisterRefresh), same as a native pull-to-refresh.
//
// iOS notes (why this used to work on Android but not on iPhones):
//  - Safari "rubber-bands" at the top, which makes scrollTop go NEGATIVE
//    while pulling. The old `scrollTop === 0` checks failed instantly
//    there, so the gesture cancelled itself. We now use `<= 0`.
//  - touchmove must be NON-passive so we can preventDefault() and stop
//    Safari's own rubber-band from fighting our indicator.
//  - touchcancel is handled, because iOS fires it when it takes over.
export default function PullToRefresh() {
  const trigger = useRefreshTrigger()
  const triggerRef = useRef(trigger)
  triggerRef.current = trigger

  const [pull, setPull] = useState(0)
  const [refreshing, setRefreshing] = useState(false)
  const pullRef = useRef(0)
  const refreshingRef = useRef(false)
  const startY = useRef(null)
  const active = useRef(false)

  useEffect(() => {
    const el = document.getElementById('root')
    if (!el) return undefined

    function reset() {
      active.current = false
      startY.current = null
      pullRef.current = 0
      setPull(0)
    }

    function onTouchStart(e) {
      if (refreshingRef.current || el.scrollTop > 0) return
      // Don't hijack gestures that start inside an open bottom sheet / modal.
      if (e.target.closest && e.target.closest('[data-no-ptr]')) return
      startY.current = e.touches[0].clientY
      active.current = true
    }

    function onTouchMove(e) {
      if (!active.current || startY.current == null) return
      const dy = e.touches[0].clientY - startY.current
      if (dy > 0 && el.scrollTop <= 0) {
        if (e.cancelable) e.preventDefault() // stop Safari's own rubber-band
        const next = Math.min(dy * 0.5, 110)
        pullRef.current = next
        setPull(next)
      } else {
        reset()
      }
    }

    async function onTouchEnd() {
      if (!active.current) return
      active.current = false
      startY.current = null
      if (pullRef.current > THRESHOLD && triggerRef.current) {
        refreshingRef.current = true
        setRefreshing(true)
        setPull(THRESHOLD)
        const started = Date.now()
        try {
          await triggerRef.current()
        } finally {
          const wait = Math.max(0, MIN_SPIN_MS - (Date.now() - started))
          setTimeout(() => {
            refreshingRef.current = false
            setRefreshing(false)
            pullRef.current = 0
            setPull(0)
          }, wait)
        }
      } else {
        pullRef.current = 0
        setPull(0)
      }
    }

    el.addEventListener('touchstart', onTouchStart, { passive: true })
    el.addEventListener('touchmove', onTouchMove, { passive: false })
    el.addEventListener('touchend', onTouchEnd)
    el.addEventListener('touchcancel', reset)
    return () => {
      el.removeEventListener('touchstart', onTouchStart)
      el.removeEventListener('touchmove', onTouchMove)
      el.removeEventListener('touchend', onTouchEnd)
      el.removeEventListener('touchcancel', reset)
    }
  }, [])

  if (pull === 0 && !refreshing) return null

  const progress = Math.min(pull / THRESHOLD, 1)

  return (
    <div
      className="fixed left-0 right-0 top-0 z-50 flex items-end justify-center pointer-events-none overflow-hidden"
      style={{ height: pull, paddingTop: 'env(safe-area-inset-top)' }}
    >
      <div
        className="mb-2 h-9 w-9 rounded-full bg-white shadow-card border border-line/60 flex items-center justify-center"
        style={{ opacity: refreshing ? 1 : 0.25 + progress * 0.75, transform: `scale(${0.7 + progress * 0.3})` }}
      >
        <Spinner size={18} className="text-accent" />
      </div>
    </div>
  )
}
