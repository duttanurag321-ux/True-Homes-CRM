import { useEffect, useRef, useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { IconClose } from './Icons.jsx'

// How many sheets are open — the main nav hides while this is above zero.
let openSheets = 0
function markSheet(delta) {
  openSheets = Math.max(0, openSheets + delta)
  document.documentElement.classList.toggle('sheet-open', openSheets > 0)
}

export default function Sheet({ open, onClose, title, children, footer }) {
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
            className="relative w-full max-w-md bg-sheet rounded-t-[2rem] shadow-card max-h-[88dvh] flex flex-col overflow-hidden"
            style={vv ? { maxHeight: vv.h - 8 } : undefined}
          >
            {/* Title bar: solid and outside the scrolling area, so nothing slides under it. */}
            <div className="relative flex-none bg-sheet px-5 pt-5 pb-3 border-b border-line flex items-center justify-between gap-3">
              <div className="w-9 h-1.5 rounded-full bg-line absolute left-1/2 -translate-x-1/2 top-2" />
              <h2 className="text-[1.0625rem] font-semibold leading-tight truncate min-w-0">{title}</h2>
              <button onClick={onClose} aria-label="Close" className="press flex-none h-9 w-9 flex items-center justify-center rounded-full bg-base text-muted">
                <IconClose size={16} />
              </button>
            </div>
            <div
              className={`flex-1 min-h-0 overflow-y-auto overscroll-contain px-5 pt-4 ${footer ? 'pb-5' : 'pb-5 safe-bottom'}`}
              style={{ touchAction: 'pan-y', WebkitOverflowScrolling: 'touch' }}
            >
              {children}
            </div>
            {/* Action bar: always visible, content never shows below it. */}
            {footer && (
              <div
                className="flex-none bg-sheet border-t border-line px-5 pt-3"
                style={{ paddingBottom: vv ? '0.75rem' : 'max(0.75rem, env(safe-area-inset-bottom))' }}
              >
                {footer}
              </div>
            )}
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  )
}
