// Liquid Glass design tokens: optics, springs and timings in one place.
// Visual tokens (tints, rims, shadows, radii, blur) live as CSS variables in
// src/styles/glass.css so light and dark mode can swap them.
//
// Optics per component, per quality level (see liquid-glass.js / references/optics.md):
//   refraction  max bend at the rim, px        bezel      width of the curved rim (0..1)
//   curvature   rim profile (2 round, 4 squircle) chroma  colour fringe at the rim
//   specular    rim highlight strength          lightAngle direction of the light (-120 = upper left)
export const LIGHT_ANGLE = -120

const base = { lightAngle: LIGHT_ANGLE, ior: 1.5 }

export const OPTICS = {
  // Floating navigation bar over scrolling content (backdrop pattern).
  navigation: {
    high: { ...base, refraction: 22, bezel: 0.55, curvature: 3, chroma: 0.14, specular: 0.75, specularWidth: 1.6, blur: 1.2 },
    balanced: { ...base, refraction: 18, bezel: 0.5, curvature: 3, chroma: 0, specular: 0.6, specularWidth: 1.5, blur: 1.2, mapScale: 1 },
  },
  // Morphing selection capsule inside the navigation bar (overlay-copy pattern).
  tabIndicator: {
    high: { ...base, refraction: 7, bezel: 0.45, curvature: 3.5, chroma: 0.2, specular: 0.7, specularWidth: 1.4 },
    balanced: { ...base, refraction: 6, bezel: 0.45, curvature: 3.5, chroma: 0, specular: 0.6, specularWidth: 1.4, mapScale: 1 },
  },
  segmented: {
    high: { ...base, refraction: 5, bezel: 0.35, curvature: 4, chroma: 0.2, specular: 0.6, specularWidth: 1.3 },
    balanced: { ...base, refraction: 5, bezel: 0.35, curvature: 4, chroma: 0, specular: 0.5, specularWidth: 1.3, mapScale: 1 },
  },
  switchThumb: {
    high: { ...base, refraction: 10, bezel: 0.9, curvature: 3, chroma: 0.2, specular: 0.7, specularWidth: 1.5 },
    balanced: { ...base, refraction: 9, bezel: 0.9, curvature: 3, chroma: 0, specular: 0.6, specularWidth: 1.5, mapScale: 1 },
  },
  // Small floating controls over content: header buttons, FAB, toasts (backdrop pattern).
  button: {
    high: { ...base, refraction: 12, bezel: 0.7, curvature: 3, chroma: 0.12, specular: 0.8, specularWidth: 1.4 },
  },
  toast: {
    high: { ...base, refraction: 7, bezel: 0.3, curvature: 4, chroma: 0.08, specular: 0.6, specularWidth: 1.5 },
  },
}

// Frosted fallback used where live backdrop refraction is not possible (WebKit, Gecko).
export const BACKDROP_FALLBACK = 'blur(18px) saturate(1.8)'

export const SPRINGS = {
  indicator: { stiffness: 420, damping: 32 }, // tab / segment travel, slight overshoot
  press: { stiffness: 620, damping: 34 }, // squish on press, quick recovery
  toggle: { stiffness: 420, damping: 30 },
  modal: { type: 'spring', stiffness: 380, damping: 34, mass: 0.9 }, // framer-motion
  pop: { type: 'spring', stiffness: 520, damping: 30 },
}

export const TIMING = {
  fast: 140,
  base: 240,
  slow: 380,
}

// How much a capsule stretches with speed and squishes on press.
export const SQUISH = {
  stretchPerVelocity: 0.00018, // extra width (share) per px/s of travel
  maxStretch: 0.22, // at most +22 % width while travelling
  pressGrow: 0.08, // pressed: 8 % wider…
  pressShrink: 0.06, // …and 6 % shorter
}
