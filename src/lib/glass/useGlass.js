// React wiring for the Liquid Glass engine.
// Rules from the skill: create after mount, destroy on unmount, drive per-frame
// motion through glass.update() directly (never through React state).
import { useEffect, useLayoutEffect, useRef } from 'react'
import { createGlass, createSpring } from './liquid-glass.js'
import { useGlassQuality } from './quality.js'
import { OPTICS, BACKDROP_FALLBACK, SPRINGS, SQUISH } from './tokens.js'

// Glass over whatever scrolls behind the element (pattern D).
// Chromium: real refraction of the live page via backdrop-filter: url(#map).
// WebKit / Gecko: the engine applies BACKDROP_FALLBACK (frosted) instead.
// `levels` lists the quality levels that may use it; elsewhere the CSS material is used.
export function useBackdropGlass(ref, opticsKey, { radius, levels = ['high', 'balanced'] } = {}) {
  const quality = useGlassQuality()
  useEffect(() => {
    const el = ref.current
    const optics = OPTICS[opticsKey]?.[quality]
    if (!el || !levels.includes(quality) || !optics) return undefined
    const r = radius ?? el.offsetHeight / 2
    const glass = createGlass(el, { mode: 'backdrop', fit: true, radius: r, fallback: BACKDROP_FALLBACK, ...optics })
    return () => glass.destroy()
  }, [quality, opticsKey, radius]) // eslint-disable-line react-hooks/exhaustive-deps
  return quality
}

// A capsule lens that travels between items (pattern B: overlay copy).
//  rowRef      the real, interactive row of items
//  copyRef     the aria-hidden copy (selected styling), positioned at -bleed
//  shadowRef   optional decorative shadow under the lens
//  getActive   () => the active item element in the real row, or null
//  deps        values that change which item is active / the layout
export function useLensIndicator({ rowRef, copyRef, shadowRef, getActive, opticsKey, bleed, deps }) {
  const quality = useGlassQuality()
  const state = useRef({ x: 0, w: 0, y: 0, h: 0, v: 0, press: 0, ready: false })
  const glassRef = useRef(null)
  const springs = useRef(null)

  function render() {
    const s = state.current
    const copy = copyRef.current
    if (!copy || !s.ready) return
    const stretch = Math.min(SQUISH.maxStretch, Math.abs(s.v) * SQUISH.stretchPerVelocity)
    const w = s.w * (1 + stretch + SQUISH.pressGrow * s.press)
    const h = s.h * (1 - SQUISH.pressShrink * s.press - stretch * 0.25)
    const x = bleed + s.x + (s.w - w) / 2
    const y = bleed + s.y + (s.h - h) / 2
    const r = h / 2
    if (glassRef.current) {
      glassRef.current.update({ x, y, width: w, height: h, radius: r, hidden: false })
    } else {
      const W = copy.offsetWidth
      const H = copy.offsetHeight
      copy.style.clipPath = `inset(${y}px ${W - x - w}px ${H - y - h}px ${x}px round ${r}px)`
    }
    const sh = shadowRef?.current
    if (sh) {
      Object.assign(sh.style, {
        width: `${w}px`,
        height: `${h}px`,
        transform: `translate(${x - bleed}px, ${y - bleed}px)`,
      })
    }
  }

  // springs live for the component's lifetime
  if (!springs.current) {
    springs.current = {
      x: createSpring(0, (val, vel) => { state.current.x = val; state.current.v = vel; render() }, SPRINGS.indicator),
      w: createSpring(0, (val) => { state.current.w = val; render() }, SPRINGS.indicator),
      press: createSpring(0, (val) => { state.current.press = val; render() }, SPRINGS.press),
    }
  }

  // engine instance per quality level
  useEffect(() => {
    const copy = copyRef.current
    const optics = OPTICS[opticsKey]?.[quality]
    if (!copy || !optics || quality === 'performance') return undefined
    const glass = createGlass(copy, { clip: true, ...optics, width: 1, height: 1 })
    glassRef.current = glass
    render()
    return () => {
      glassRef.current = null
      glass.destroy()
      render() // fall back to the CSS clip until the next instance exists
    }
  }, [quality, opticsKey]) // eslint-disable-line react-hooks/exhaustive-deps

  // measure the active item and spring towards it
  function measure(immediate) {
    const el = getActive()
    const s = state.current
    if (!el) {
      // nothing selected (e.g. a screen that isn't a tab): no lens
      s.ready = false
      if (glassRef.current) glassRef.current.update({ hidden: true })
      else if (copyRef.current) copyRef.current.style.clipPath = 'inset(50%)'
      if (shadowRef?.current) shadowRef.current.style.width = '0px'
      return
    }
    const first = !s.ready
    s.y = el.offsetTop
    s.h = el.offsetHeight
    s.ready = true
    springs.current.x.set(el.offsetLeft, { immediate: immediate || first })
    springs.current.w.set(el.offsetWidth, { immediate: immediate || first })
    if (first) render()
  }

  useLayoutEffect(() => {
    measure(false)
  }, deps) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const row = rowRef.current
    if (!row) return undefined
    const ro = new ResizeObserver(() => measure(true))
    ro.observe(row)
    return () => {
      ro.disconnect()
      Object.values(springs.current).forEach((sp) => sp.stop())
    }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  return {
    pressIn: () => springs.current.press.set(1),
    pressOut: () => springs.current.press.set(0),
  }
}
