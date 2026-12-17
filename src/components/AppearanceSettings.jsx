import { useState } from 'react'
import { getThemePref, setThemePref, getTextSize, setTextSize } from '../lib/appearance.js'

const THEMES = [['auto', 'Auto'], ['light', 'Light'], ['dark', 'Dark']]
const SIZES = [['standard', 'Standard'], ['large', 'Large'], ['xlarge', 'Extra large']]

function Segmented({ value, options, onChange, label }) {
  return (
    <div role="radiogroup" aria-label={label} className="flex rounded-full bg-base/70 p-1 gap-1">
      {options.map(([k, l]) => (
        <button
          key={k}
          role="radio"
          aria-checked={value === k}
          onClick={() => onChange(k)}
          className={`press flex-1 rounded-full px-2 py-2 text-sm transition-colors ${
            value === k ? 'bg-ink text-white shadow-pop' : 'text-muted'
          }`}
        >
          {l}
        </button>
      ))}
    </div>
  )
}

export default function AppearanceSettings() {
  const [theme, setTheme] = useState(getThemePref())
  const [size, setSize] = useState(getTextSize())

  return (
    <div className="bg-white rounded-[2rem] border border-white/70 dark:border-white/10 shadow-card p-5">
      <p className="text-[1rem] font-medium">Appearance</p>

      <p className="text-sm text-muted mt-3 mb-2">Theme</p>
      <Segmented
        label="Theme"
        value={theme}
        options={THEMES}
        onChange={(v) => {
          setTheme(v)
          setThemePref(v)
        }}
      />
      <p className="text-xs text-muted mt-2">Auto follows your phone's light / dark setting.</p>

      <p className="text-sm text-muted mt-4 mb-2">Text size</p>
      <Segmented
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
    </div>
  )
}
