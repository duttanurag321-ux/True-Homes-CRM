import { useState } from 'react'
import { getThemePref, setThemePref, getTextSize, setTextSize } from '../lib/appearance.js'
import { getQualityPref, setQualityPref, useGlassQuality, supportsBackdropRefraction } from '../lib/glass/quality.js'
import { LiquidGlassSegmentedControl } from './glass/LiquidGlass.jsx'

const THEMES = [['auto', 'Auto'], ['light', 'Light'], ['dark', 'Dark']]
const SIZES = [['standard', 'Standard'], ['large', 'Large'], ['xlarge', 'Extra large']]
const GLASS = [['auto', 'Auto'], ['high', 'High'], ['balanced', 'Balanced'], ['performance', 'Lite']]
const GLASS_NAMES = { high: 'High', balanced: 'Balanced', performance: 'Performance' }

export default function AppearanceSettings() {
  const [theme, setTheme] = useState(getThemePref())
  const [size, setSize] = useState(getTextSize())
  const [glass, setGlass] = useState(getQualityPref())
  const level = useGlassQuality()

  return (
    <div className="bg-white rounded-[1.75rem] border border-white/70 dark:border-white/10 shadow-card p-5">
      <p className="text-[1.0625rem] font-semibold tracking-tight">Appearance</p>

      <p className="text-sm text-muted mt-4 mb-2">Theme</p>
      <LiquidGlassSegmentedControl
        label="Theme"
        value={theme}
        options={THEMES}
        onChange={(v) => {
          setTheme(v)
          setThemePref(v)
        }}
      />
      <p className="text-xs text-muted mt-2">Auto follows your phone's light / dark setting.</p>

      <p className="text-sm text-muted mt-5 mb-2">Text size</p>
      <LiquidGlassSegmentedControl
        label="Text size"
        value={size}
        options={SIZES}
        onChange={(v) => {
          setSize(v)
          setTextSize(v)
        }}
      />
      <p className="text-xs text-muted mt-2">
        Makes everything in the app bigger. The app also follows your phone's own font-size setting.
      </p>

      <p className="text-sm text-muted mt-5 mb-2">Glass effects</p>
      <LiquidGlassSegmentedControl
        label="Glass effects quality"
        value={glass}
        options={GLASS}
        onChange={(v) => {
          setGlass(v)
          setQualityPref(v)
        }}
      />
      <p className="text-xs text-muted mt-2">
        Now using: {GLASS_NAMES[level]}.{' '}
        {level === 'performance'
          ? 'Solid, fast surfaces — best for battery and older phones.'
          : supportsBackdropRefraction
          ? 'The navigation bar bends the content behind it like real glass.'
          : 'This browser frosts the content behind the navigation bar; the selection lenses still bend light.'}{' '}
        Saved on this phone only.
      </p>
    </div>
  )
}
