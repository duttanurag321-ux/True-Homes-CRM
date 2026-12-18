import { useEffect, useRef, useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { IconClose } from './Icons.jsx'

// How many sheets are open — the main nav hides while this is above zero.
let openSheets = 0
function markSheet(delta) {
  openSheets = Math.max(0, openSheets + delta)
  document.documentElement.classList.toggle('sheet-open', openSheets > 0)
}

export default function Sheet({ open, onClose, title, children }) {
  const [vv, setVv] = useState(null) // visible area when the keyboard is up
  const panel = useRef(null)

  useEffect(() => {
    if (!open) return undefined
    markSheet(1)
    return () => markSheet(-1)
  }, [open])

  // Keep the sheet (and the field being typed in) above the on-screen
  // keyboard: size the overlay to the visible area, then scroll the focused
  // field into view.
  useEffect(() => {
    if (!open || !window.visualViewport) return undefined
    const v = window.visualViewport
    const update = () => {
      const keyboard = window.innerHeight - v.height > 120
      setVv(keyboard ? { h: v.height, top: v.offsetTop } : null)
    }
    const onFocus = (e) => {
      const el = e.target
      if (!panel.current?.contains(el) || !/INPUT|TEXTAREA|SELECT/.test(el.tagName)) return
      setTimeout(() => el.scrollIntoView({ block: 'center', behavior: 'smooth' }), 300)
    }
    v.addEventListener('resize', update)
    v.addEventListener('scroll', update)
    document.addEventListener('focusin', onFocus)
    update()
    return () => {
      v.removeEventListener('resize', update)
      v.removeEventListener('scroll', update)
      document.removeEventListener('focusin', onFocus)
      setVv(null)
    }
  }, [open])

  // Without this, the page underneath keeps its own scroll/touch handling
  // active while the sheet is open. On mobile that causes exactly the
  // "lags, scrolls sideways, the content behind it moves instead" glitch —
  // the sheet's swipe gets fought over by (or leaks through to) the page
  // scrolling behind it. Locking the body while a sheet is open, and
  // letting only the sheet's own content contain its scroll, fixes it.
  useEffect(() => {
    if (!open) return
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = prevOverflow
    }
  }, [open])

  return (
    <AnimatePresence>
      {open && (
        <div
          data-no-ptr
          className="fixed inset-0 z-50 flex items-end justify-center overscroll-contain"
          style={vv ? { top: vv.top, height: vv.h, bottom: 'auto' } : undefined}
        >
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="absolute inset-0 bg-black/45"
            onClick={onClose}
          />
          <motion.div
            ref={panel}
            initial={{ y: '100%' }}
            animate={{ y: 0 }}
            exit={{ y: '100%' }}
            transition={{ type: 'spring', damping: 32, stiffness: 320 }}
            className="relative w-full max-w-md bg-sheet rounded-t-[2rem] shadow-card max-h-[88dvh] overflow-y-auto overscroll-contain safe-bottom"
            style={{ touchAction: 'pan-y', WebkitOverflowScrolling: 'touch', ...(vv ? { maxHeight: vv.h - 8 } : {}) }}
          >
            <div className="sticky top-0 bg-sheet/95 backdrop-blur-xl px-5 pt-3 pb-3 border-b border-line flex items-center justify-between rounded-t-[2rem]">
              <div className="w-9 h-1.5 rounded-full bg-line absolute left-1/2 -translate-x-1/2 top-2" />
              <h2 className="text-lg font-semibold mt-2">{title}</h2>
              <button onClick={onClose} aria-label="Close" className="press mt-2 h-9 w-9 flex items-center justify-center rounded-full bg-base text-muted">
                <IconClose size={16} />
              </button>
            </div>
            <div className="p-5">{children}</div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  )
}
