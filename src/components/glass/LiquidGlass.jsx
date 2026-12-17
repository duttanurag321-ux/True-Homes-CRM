// Liquid Glass design system: the reusable building blocks used across the CRM.
// Optics: src/lib/glass/tokens.js. Materials: src/styles/glass.css.
//
// What really refracts where:
//   - Navigation bar, header glass buttons, toasts: backdrop refraction of the live page in
//     Chromium (Android Chrome, installed Android PWA, desktop Chrome/Edge). Safari/iOS and
//     Firefox get a frosted fallback with the same rim and tint (they cannot refract live DOM).
//   - Tab indicator, segmented controls, switches: overlay-copy lenses that refract in every engine.
import { forwardRef, useEffect, useRef, useState, useCallback } from 'react'
import { Link } from 'react-router-dom'
import { motion, AnimatePresence } from 'framer-motion'
import { createGlass, createSpring } from '../../lib/glass/liquid-glass.js'
import { useBackdropGlass, useLensIndicator } from '../../lib/glass/useGlass.js'
import { useGlassQuality } from '../../lib/glass/quality.js'
import { OPTICS, SPRINGS } from '../../lib/glass/tokens.js'
import { IconSearch, IconClose } from '../Icons.jsx'

const cx = (...a) => a.filter(Boolean).join(' ')

function mergeRefs(...refs) {
  return (el) => refs.forEach((r) => (typeof r === 'function' ? r(el) : r && (r.current = el)))
}

/* -------------------------------------------------------------------------------------------- */
/* Surface                                                                                        */
/* -------------------------------------------------------------------------------------------- */
// A glass shell. `refract` = which optics preset to use for live backdrop refraction (Chromium);
// leave it out for a static frosted material.
export const LiquidGlassSurface = forwardRef(function LiquidGlassSurface(
  { as: Tag = 'div', refract, radius, levels, strong, className, children, ...rest },
  outer
) {
  const ref = useRef(null)
  useBackdropGlass(ref, refract, { radius, levels })
  return (
    <Tag ref={mergeRefs(ref, outer)} className={cx('lg-surface', !refract && 'lg-material', strong && 'lg-strong', className)} {...rest}>
      {children}
    </Tag>
  )
})

/* -------------------------------------------------------------------------------------------- */
/* Buttons                                                                                        */
/* -------------------------------------------------------------------------------------------- */
// Glass button. Pass `to` for navigation (react-router Link), otherwise it's a <button>.
export const LiquidGlassButton = forwardRef(function LiquidGlassButton({ to, className, children, ...rest }, ref) {
  const inner = useRef(null)
  useBackdropGlass(inner, 'button', { levels: ['high'] })
  const cls = cx('lg-surface lg-press lg-icon-btn', className)
  if (to) {
    return (
      <Link ref={mergeRefs(inner, ref)} to={to} className={cls} {...rest}>
        {children}
      </Link>
    )
  }
  return (
    <button ref={mergeRefs(inner, ref)} type="button" className={cls} {...rest}>
      {children}
    </button>
  )
})

// Round icon-only glass button. `label` is required for screen readers.
export const LiquidGlassIconButton = forwardRef(function LiquidGlassIconButton({ label, className, children, ...rest }, ref) {
  return (
    <LiquidGlassButton ref={ref} aria-label={label} title={label} className={cx('lg-round', className)} {...rest}>
      {children}
    </LiquidGlassButton>
  )
})

// Primary floating action button: a solid capsule of the brand colour with a curved
// specular sheen, press squish and spring recovery.
export const LiquidGlassFloatingActionButton = forwardRef(function LiquidGlassFloatingActionButton(
  { to, label, className, children, ...rest },
  ref
) {
  const cls = cx('lg-surface lg-press lg-icon-btn lg-round lg-fab', className)
  if (to) {
    return (
      <Link ref={ref} to={to} aria-label={label} title={label} className={cls} {...rest}>
        <span className="relative z-[1] flex">{children}</span>
      </Link>
    )
  }
  return (
    <button ref={ref} type="button" aria-label={label} title={label} className={cls} {...rest}>
      <span className="relative z-[1] flex">{children}</span>
    </button>
  )
})

/* -------------------------------------------------------------------------------------------- */
/* Tab indicator + navigation                                                                     */
/* -------------------------------------------------------------------------------------------- */
// The morphing lens. Renders the copy layer (selected styling) and its shadow; the parent
// renders the real items twice: once interactive in `row`, once decorative via `renderCopy`.
export function LiquidGlassTabIndicator({ rowRef, getActive, deps, opticsKey = 'tabIndicator', bleed = 14, copyClassName, children, pressRef }) {
  const copyRef = useRef(null)
  const shadowRef = useRef(null)
  const lens = useLensIndicator({ rowRef, copyRef, shadowRef, getActive, opticsKey, bleed, deps })
  if (pressRef) pressRef.current = lens
  return (
    <>
      <span ref={shadowRef} className="lg-lens-shadow" aria-hidden="true" />
      <div
        ref={copyRef}
        className={cx('lg-lens-copy', copyClassName)}
        style={{ inset: -bleed, padding: bleed }}
        aria-hidden="true"
      >
        {children}
      </div>
    </>
  )
}

// Floating capsule navigation bar. `items` = [{ key, label, icon: Component, active, ...linkProps }]
// `renderItem(item, { copy })` must return identical layout for both layers.
export function LiquidGlassNavigation({ items, renderItem, activeKey, label = 'Main' }) {
  const rowRef = useRef(null)
  const pressRef = useRef(null)
  return (
    <LiquidGlassSurface as="div" refract="navigation" className="lg-nav pointer-events-auto p-1.5">
      <nav aria-label={label} className="lg-lens-host">
        <div
          ref={rowRef}
          className="lg-nav-row"
          onPointerDown={() => pressRef.current?.pressIn()}
          onPointerUp={() => pressRef.current?.pressOut()}
          onPointerCancel={() => pressRef.current?.pressOut()}
          onPointerLeave={() => pressRef.current?.pressOut()}
        >
          {items.map((it) => renderItem(it, { copy: false }))}
        </div>
        <LiquidGlassTabIndicator
          rowRef={rowRef}
          pressRef={pressRef}
          deps={[activeKey]}
          getActive={() => rowRef.current?.querySelector('[data-active="true"]')}
          copyClassName="lg-nav-copy"
        >
          <div className="lg-nav-row">{items.map((it) => renderItem(it, { copy: true }))}</div>
        </LiquidGlassTabIndicator>
      </nav>
    </LiquidGlassSurface>
  )
}

/* -------------------------------------------------------------------------------------------- */
/* Segmented control                                                                              */
/* -------------------------------------------------------------------------------------------- */
// options = [[value, label], ...]  or  [{ value, label, className }]
export function LiquidGlassSegmentedControl({ value, options, onChange, label, className, itemClassName }) {
  const rowRef = useRef(null)
  const pressRef = useRef(null)
  const opts = options.map((o) => (Array.isArray(o) ? { value: o[0], label: o[1] } : o))
  const index = Math.max(0, opts.findIndex((o) => o.value === value))

  function onKey(e) {
    if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) return
    e.preventDefault()
    const dir = e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 1
    const next = opts[(index + dir + opts.length) % opts.length]
    onChange(next.value)
    requestAnimationFrame(() => rowRef.current?.querySelector('[aria-checked="true"]')?.focus())
  }

  return (
    <div className={cx('lg-seg', className)}>
     <div className="lg-lens-host">
      <div
        ref={rowRef}
        role="radiogroup"
        aria-label={label}
        className="lg-seg-row"
        onKeyDown={onKey}
        onPointerDown={() => pressRef.current?.pressIn()}
        onPointerUp={() => pressRef.current?.pressOut()}
        onPointerCancel={() => pressRef.current?.pressOut()}
        onPointerLeave={() => pressRef.current?.pressOut()}
      >
        {opts.map((o, i) => (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={i === index}
            tabIndex={i === index ? 0 : -1}
            data-active={i === index}
            onClick={() => onChange(o.value)}
            className={cx('lg-seg-item', itemClassName, o.className)}
          >
            {o.label}
          </button>
        ))}
      </div>
      <LiquidGlassTabIndicator
        rowRef={rowRef}
        pressRef={pressRef}
        opticsKey="segmented"
        bleed={10}
        deps={[index, opts.length, ...opts.map((o) => String(o.label))]}
        getActive={() => rowRef.current?.querySelector('[data-active="true"]')}
        copyClassName="lg-seg-copy"
      >
        <div className="lg-seg-row" style={{ padding: 0 }}>
          {opts.map((o) => (
            <span key={o.value} className={cx('lg-seg-item flex items-center justify-center', itemClassName)}>
              {o.label}
            </span>
          ))}
        </div>
      </LiquidGlassTabIndicator>
     </div>
    </div>
  )
}

/* -------------------------------------------------------------------------------------------- */
/* Switch                                                                                         */
/* -------------------------------------------------------------------------------------------- */
// iOS-style switch: solid white thumb at rest, turns into refracting glass while pressed,
// stretches with speed and springs into place. The real control is a <button role="switch">.
export function LiquidGlassSwitch({ checked, onChange, disabled, label }) {
  const rootRef = useRef(null)
  const refractRef = useRef(null)
  const thumbRef = useRef(null)
  const shadowRef = useRef(null)
  const quality = useGlassQuality()
  const s = useRef({ x: checked ? 1 : 0, v: 0, p: 0 })
  const glass = useRef(null)
  const springs = useRef(null)
  const BLEED = 16
  const lerp = (a, b, t) => a + (b - a) * t

  const render = useCallback(() => {
    const root = rootRef.current
    if (!root) return
    const { x, v, p } = s.current
    const stretch = Math.min(10, Math.abs(v) * 1.6)
    const w = lerp(36, 54, p) + stretch
    const h = lerp(24, 36, p) - stretch * 0.2
    const left = 20 + 24 * x - w / 2
    const top = 14 - h / 2
    root.style.setProperty('--p', x.toFixed(3))
    if (glass.current) {
      glass.current.update({ x: left + BLEED, y: top + BLEED, width: w, height: h, radius: h / 2, hidden: p < 0.02 })
    } else if (refractRef.current) {
      refractRef.current.style.clipPath = 'inset(50%)'
    }
    for (const el of [thumbRef.current, shadowRef.current]) {
      if (!el) continue
      Object.assign(el.style, { width: `${w}px`, height: `${h}px`, borderRadius: `${h / 2}px`, transform: `translate(${left}px, ${top}px)` })
    }
    // solid white at rest; glass while pressed (only where refraction is on)
    const glassy = glass.current ? p : 0
    if (thumbRef.current) thumbRef.current.style.opacity = String(1 - glassy)
    if (shadowRef.current) shadowRef.current.style.opacity = String(glassy)
  }, [])

  if (!springs.current) {
    springs.current = {
      x: createSpring(s.current.x, (val, vel) => { s.current.x = val; s.current.v = vel; render() }, SPRINGS.toggle),
      p: createSpring(0, (val) => { s.current.p = val; render() }, SPRINGS.press),
    }
  }

  useEffect(() => {
    const optics = OPTICS.switchThumb[quality]
    if (!refractRef.current || !optics || quality === 'performance') return undefined
    glass.current = createGlass(refractRef.current, { clip: true, hidden: true, ...optics })
    render()
    return () => {
      glass.current?.destroy()
      glass.current = null
      render()
    }
  }, [quality, render])

  useEffect(() => {
    springs.current.x.set(checked ? 1 : 0)
  }, [checked])

  useEffect(() => {
    render()
    return () => Object.values(springs.current).forEach((sp) => sp.stop())
  }, [render])

  const down = () => !disabled && springs.current.p.set(1)
  const up = () => springs.current.p.set(0)

  return (
    <span ref={rootRef} className="lg-switch" data-disabled={disabled ? 'true' : 'false'}>
      <button
        type="button"
        role="switch"
        aria-checked={!!checked}
        aria-label={label}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        onPointerDown={down}
        onPointerUp={up}
        onPointerCancel={up}
        onPointerLeave={up}
      />
      <span className="lg-switch-track" aria-hidden="true" />
      <span ref={refractRef} className="lg-refract" aria-hidden="true">
        <span className="lg-switch-fill" />
      </span>
      <span ref={shadowRef} className="lg-switch-shadow" aria-hidden="true" />
      <span ref={thumbRef} className="lg-switch-thumb" aria-hidden="true" />
    </span>
  )
}

/* -------------------------------------------------------------------------------------------- */
/* Search                                                                                         */
/* -------------------------------------------------------------------------------------------- */
export function LiquidGlassSearch({ value, onChange, placeholder = 'Search', label = 'Search', className }) {
  return (
    <LiquidGlassSurface className={cx('lg-search', className)}>
      <IconSearch size={17} className="text-muted flex-shrink-0" />
      <input
        type="search"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        aria-label={label}
        enterKeyHint="search"
      />
      {value && (
        <button type="button" onClick={() => onChange('')} aria-label="Clear search" className="lg-press h-8 w-8 flex-shrink-0 rounded-full flex items-center justify-center text-muted bg-[rgb(var(--ink)/0.07)]">
          <IconClose size={14} />
        </button>
      )}
    </LiquidGlassSurface>
  )
}

/* -------------------------------------------------------------------------------------------- */
/* Dropdown                                                                                       */
/* -------------------------------------------------------------------------------------------- */
// Native <select> (keeps the phone's own picker, forms and validation) in a glass shell.
export const LiquidGlassDropdown = forwardRef(function LiquidGlassDropdown({ className, children, ...rest }, ref) {
  return (
    <select ref={ref} className={cx('w-full rounded-full border border-line px-4 py-3 text-sm', className)} {...rest}>
      {children}
    </select>
  )
})

/* -------------------------------------------------------------------------------------------- */
/* Modal                                                                                          */
/* -------------------------------------------------------------------------------------------- */
// Bottom sheet with a liquid spring: rises, overshoots a touch and settles; scales from the
// bottom edge so it reads as a drop of glass rather than a sliding panel.
export function LiquidGlassModal({ open, onClose, title, children, closeLabel = 'Close' }) {
  useEffect(() => {
    if (!open) return undefined
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const onKey = (e) => e.key === 'Escape' && onClose?.()
    window.addEventListener('keydown', onKey)
    return () => {
      document.body.style.overflow = prev
      window.removeEventListener('keydown', onKey)
    }
  }, [open, onClose])

  return (
    <AnimatePresence>
      {open && (
        <div data-no-ptr className="fixed inset-0 z-50 flex items-end justify-center overscroll-contain">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="absolute inset-0 bg-black/40"
            onClick={onClose}
          />
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label={typeof title === 'string' ? title : undefined}
            initial={{ y: '100%', scaleX: 0.94 }}
            animate={{ y: 0, scaleX: 1 }}
            exit={{ y: '100%', scaleX: 0.96 }}
            transition={SPRINGS.modal}
            style={{ transformOrigin: '50% 100%', touchAction: 'pan-y', WebkitOverflowScrolling: 'touch' }}
            className="lg-sheet relative w-full max-w-md rounded-t-[2rem] max-h-[88dvh] overflow-y-auto overscroll-contain safe-bottom"
          >
            <div className="sticky top-0 z-10 px-5 pt-3 pb-3 flex items-center justify-between rounded-t-[2rem] bg-[var(--glass-tint-strong)] border-b border-line/70">
              <div className="w-9 h-1.5 rounded-full bg-line absolute left-1/2 -translate-x-1/2 top-2" />
              <h2 className="text-lg font-semibold mt-2 tracking-tight">{title}</h2>
              <button onClick={onClose} aria-label={closeLabel} className="lg-press mt-2 h-9 w-9 flex items-center justify-center rounded-full bg-[rgb(var(--ink)/0.07)] text-muted">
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

/* -------------------------------------------------------------------------------------------- */
/* Toast                                                                                          */
/* -------------------------------------------------------------------------------------------- */
// Floating glass notice at the top. `show` toggles it; content is up to the caller.
export function LiquidGlassToast({ show, children, className, as = 'div', ...rest }) {
  return (
    <AnimatePresence>
      {show && (
        <motion.div
          className="fixed left-3 right-3 top-0 z-[70] mx-auto max-w-md pointer-events-none"
          style={{ paddingTop: 'max(0.6rem, env(safe-area-inset-top))' }}
          initial={{ y: -90, scaleX: 0.92, opacity: 0 }}
          animate={{ y: 0, scaleX: 1, opacity: 1 }}
          exit={{ y: -90, scaleX: 0.94, opacity: 0 }}
          transition={SPRINGS.pop}
        >
          <LiquidGlassSurface as={as} refract="toast" radius={24} levels={['high']} className={cx('lg-toast pointer-events-auto', className)} {...rest}>
            {children}
          </LiquidGlassSurface>
        </motion.div>
      )}
    </AnimatePresence>
  )
}

/* -------------------------------------------------------------------------------------------- */
/* Popover                                                                                        */
/* -------------------------------------------------------------------------------------------- */
// Anchored glass menu. `trigger` renders the button: ({ open, toggle, ref }) => element.
export function LiquidGlassPopover({ trigger, children, align = 'right', label = 'Menu' }) {
  const [open, setOpen] = useState(false)
  const wrap = useRef(null)
  useEffect(() => {
    if (!open) return undefined
    const close = (e) => {
      if (e.type === 'keydown' ? e.key === 'Escape' : !wrap.current?.contains(e.target)) setOpen(false)
    }
    document.addEventListener('pointerdown', close)
    document.addEventListener('keydown', close)
    return () => {
      document.removeEventListener('pointerdown', close)
      document.removeEventListener('keydown', close)
    }
  }, [open])
  return (
    <div ref={wrap} className="relative">
      {trigger({ open, toggle: () => setOpen((o) => !o) })}
      <AnimatePresence>
        {open && (
          <motion.div
            role="menu"
            aria-label={label}
            initial={{ opacity: 0, scale: 0.85, y: -6 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.9, y: -4 }}
            transition={SPRINGS.pop}
            style={{ transformOrigin: align === 'right' ? '100% 0%' : '0% 0%' }}
            className={cx('absolute top-full mt-2 z-50', align === 'right' ? 'right-0' : 'left-0')}
            onClick={() => setOpen(false)}
          >
            <LiquidGlassSurface strong className="lg-popover">
              {children}
            </LiquidGlassSurface>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
