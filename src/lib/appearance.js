// Theme (light / dark / follow phone) and text size. Stored on this device.
const THEME_KEY = 'th_theme'
const SIZE_KEY = 'th_text_size'
const SIZES = { standard: '100%', large: '112.5%', xlarge: '125%' }

const read = (k, d) => {
  try { return localStorage.getItem(k) || d } catch { return d }
}
const write = (k, v) => {
  try { localStorage.setItem(k, v) } catch { /* private mode */ }
}

export const getThemePref = () => read(THEME_KEY, 'auto') // auto | light | dark
export const getTextSize = () => (SIZES[read(SIZE_KEY, 'standard')] ? read(SIZE_KEY, 'standard') : 'standard')

function systemDark() {
  return !!window.matchMedia?.('(prefers-color-scheme: dark)').matches
}

export function applyTheme() {
  const pref = getThemePref()
  const dark = pref === 'dark' || (pref === 'auto' && systemDark())
  const root = document.documentElement
  root.classList.toggle('dark', dark)
  const meta = document.querySelector('meta[name="theme-color"]')
  if (meta) meta.setAttribute('content', dark ? '#0D0F17' : '#EEF1F9')
}

export function applyTextSize() {
  document.documentElement.style.setProperty('--app-font-size', SIZES[getTextSize()])
}

export function setThemePref(v) {
  write(THEME_KEY, v)
  applyTheme()
}
export function setTextSize(v) {
  write(SIZE_KEY, v)
  applyTextSize()
}

// Call once at start-up. Also follows the phone when it switches (e.g. at sunset).
export function initAppearance() {
  applyTheme()
  applyTextSize()
  try {
    window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => {
      if (getThemePref() === 'auto') applyTheme()
    })
  } catch { /* old browsers */ }
}
