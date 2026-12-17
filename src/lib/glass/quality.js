// Liquid Glass rendering quality: Auto / High / Balanced / Performance.
// Stored on this device only (localStorage). No network use.
//
//   high        real SVG refraction on the navigation bar, header buttons and toasts (Chromium),
//               overlay-lens refraction on tab indicators / segmented controls / switches
//               (every engine), chromatic fringe, springs with squish.
//   balanced    refraction only where it matters most (navigation bar + selection lenses),
//               lower-resolution maps, no chromatic fringe, lighter blur.
//   performance no SVG filters at all: solid tinted materials, simple transitions.
import { useEffect, useState } from 'react'
import { engine } from './liquid-glass.js'

const KEY = 'th_glass_quality'
export const QUALITY_OPTIONS = ['auto', 'high', 'balanced', 'performance']

const mq = (q) => (typeof matchMedia === 'function' ? matchMedia(q) : { matches: false, addEventListener() {} })
const reducedTransparency = mq('(prefers-reduced-transparency: reduce)')
const moreContrast = mq('(prefers-contrast: more)')

export function getQualityPref() {
  try {
    const v = localStorage.getItem(KEY)
    return QUALITY_OPTIONS.includes(v) ? v : 'auto'
  } catch {
    return 'auto'
  }
}

// Picks a level from what the device says about itself. Deliberately conservative on phones:
// backdrop refraction costs GPU time on every scroll frame.
function autoLevel() {
  if (reducedTransparency.matches || moreContrast.matches) return 'performance'
  const nav = typeof navigator !== 'undefined' ? navigator : {}
  if (nav.connection?.saveData) return 'performance'
  const mem = nav.deviceMemory || 4 // Chromium only; others report nothing
  const cores = nav.hardwareConcurrency || 4
  if (mem <= 2 || cores <= 2) return 'performance'
  const touch = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches
  if (!touch && mem >= 4 && cores >= 4) return 'high'
  if (engine === 'blink' && mem >= 6 && cores >= 8) return 'high'
  return 'balanced'
}

export function resolveQuality(pref = getQualityPref()) {
  // Accessibility preferences always win over a chosen level.
  if (reducedTransparency.matches || moreContrast.matches) return 'performance'
  return pref === 'auto' ? autoLevel() : pref
}

const listeners = new Set()
let current = typeof window === 'undefined' ? 'performance' : resolveQuality()

function apply() {
  current = resolveQuality()
  if (typeof document !== 'undefined') document.documentElement.dataset.glass = current
  listeners.forEach((fn) => fn(current))
}

export function setQualityPref(v) {
  try {
    localStorage.setItem(KEY, v)
  } catch {
    /* private mode */
  }
  apply()
}

export function initGlassQuality() {
  apply()
  reducedTransparency.addEventListener?.('change', apply)
  moreContrast.addEventListener?.('change', apply)
}

export function getQuality() {
  return current
}

export function useGlassQuality() {
  const [q, setQ] = useState(current)
  useEffect(() => {
    listeners.add(setQ)
    setQ(current)
    return () => listeners.delete(setQ)
  }, [])
  return q
}

// What the current browser can really do, for honest labelling in Settings.
export const supportsBackdropRefraction = engine === 'blink'
export const renderingEngine = engine
