import { useEffect, useRef, useState } from 'react'
import { useRefreshTrigger } from '../lib/RefreshContext.jsx'

const THRESHOLD = 64 // how far (px, after resistance) you must pull before letting go refreshes
const HOLD = 52 // where the page rests while it refreshes
const MAX_PULL = 120
const MIN_SPIN_MS = 700 // keep the spinner visible long enough to be seen

// Instagram-style pull to refresh. Pull down at the top of any screen: the
// whole page follows your finger with a little resistance, a ring fills as you
// pull, and when you let go past the line the page settles, the ring spins and
// the screen's own load() runs again (each screen registers it through
// useRegisterRefresh). The page then springs back.
//
// iOS notes: Safari rubber-bands at the top (scrollTop can go negative, so we
// test <= 0); touchmove must be non-passive so preventDefault() can stop
// Safari's own bounce; touchcancel is handled because iOS fires it.
export default function PullToRefresh() {
  const trigger = useRefreshTrigger()
  const triggerRef = useRef(trigger)
  triggerRef.current = trigger

  const [pull, setPull] = useState(0)
  const [refreshing, setRefreshing] = useState(false)
  const [snapping, setSnapping] = useState(false)
  const pullRef = useRef(0)
  const busy = useRef(false)
  const startY = useRef(null)
  const active = useRef(false)

  useEffect(() => {
    const el = document.getElementById('root')
    if (!el) return undefined
    const shell = () => document.getElementById('page-shell')

    function move(px, animate) {
      const s = shell()
      if (s) {
        s.style.transition = animate ? 'transform 0.32s cubic-bezier(.2,.8,.2,1)' : 'none'
        s.style.transform = px ? `translateY(${px}px)` : ''
      }
      document.documentElement.classList.toggle('ptr', px > 0)
      pullRef.current = px
      setSnapping(animate)
      setPull(px)
    }

    function onTouchStart(e) {
      if (busy.current || el.scrollTop > 0) return
      if (e.target.closest && e.target.closest('[data-no-ptr]')) return
      startY.current = e.touches[0].clientY
      active.current = true
    }

    function onTouchMove(e) {
      if (!active.current || startY.current == null) return
      const dy = e.touches[0].clientY - startY.current
      if (dy > 0 && el.scrollTop <= 0) {
        if (e.cancelable) e.preventDefault()
        // rubber-band: the further you pull, the harder it gets
        const eased = MAX_PULL * (1 - Math.exp(-dy / 170))
        move(eased, false)
      } else if (pullRef.current > 0) {
        move(0, true)
        active.current = false
      } else {
        active.current = false
      }
    }

    async function release() {
      if (!active.current) return
      active.current = false
      startY.current = null
      if (pullRef.current >= THRESHOLD && triggerRef.current) {
        busy.current = true
        setRefreshing(true)
        move(HOLD, true)
        const started = Date.now()
        try {
          await triggerRef.current()
        } catch {
          /* the screen shows its own error */
        }
        const wait = Math.max(0, MIN_SPIN_MS - (Date.now() - started))
        setTimeout(() => {
          setRefreshing(false)
          move(0, true)
          busy.current = false
        }, wait)
      } else {
        move(0, true)
      }
    }

    el.addEventListener('touchstart', onTouchStart, { passive: true })
    el.addEventListener('touchmove', onTouchMove, { passive: false })
    el.addEventListener('touchend', release)
    el.addEventListener('touchcancel', release)
    return () => {
      el.removeEventListener('touchstart', onTouchStart)
      el.removeEventListener('touchmove', onTouchMove)
      el.removeEventListener('touchend', release)
      el.removeEventListener('touchcancel', release)
      document.documentElement.classList.remove('ptr')
      const s = shell()
      if (s) {
        s.style.transform = ''
        s.style.transition = ''
      }
    }
  }, [])

  if (pull < 1 && !refreshing) return null

  const progress = Math.min(pull / THRESHOLD, 1)
  const size = 30
  const r = 11
  const c = 2 * Math.PI * r
  return (
    <div
      className="fixed left-0 right-0 top-0 z-[45] flex justify-center pointer-events-none"
      style={{ paddingTop: 'env(safe-area-inset-top)' }}
      aria-hidden="true"
    >
      <div
        className="rounded-full bg-sheet shadow-card border border-line/60 flex items-center justify-center"
        style={{
          width: 38,
          height: 38,
          marginTop: Math.max(pull / 2 - 19, -19),
          opacity: refreshing ? 1 : Math.min(1, progress * 1.4),
          transform: `scale(${0.6 + progress * 0.4}) rotate(${refreshing ? 0 : progress * 220}deg)`,
          transition: snapping ? 'margin-top 0.32s cubic-bezier(.2,.8,.2,1), opacity 0.2s' : 'none'
        }}
      >
        <svg width={size} height={size} viewBox="0 0 30 30" className={refreshing ? 'ptr-spin' : ''}>
          <circle cx="15" cy="15" r={r} fill="none" stroke="rgb(var(--line))" strokeWidth="2.5" />
          <circle
            cx="15"
            cy="15"
            r={r}
            fill="none"
            stroke="rgb(var(--accent-text))"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeDasharray={c}
            strokeDashoffset={refreshing ? c * 0.72 : c * (1 - progress * 0.85)}
            transform="rotate(-90 15 15)"
          />
        </svg>
      </div>
    </div>
  )
}
