/** @type {import('tailwindcss').Config} */
// Colours come from CSS variables (see src/styles/index.css) so the whole app
// switches between light and dark mode without touching any page.
const c = (name) => `rgb(var(--${name}) / <alpha-value>)`

// bg-white = the glass "surface" colour: slightly see-through in light mode.
const surface = ({ opacityValue }) =>
  opacityValue === undefined
    ? 'rgb(var(--surface) / var(--surface-a))'
    : `rgb(var(--surface) / calc(var(--surface-a) * ${opacityValue}))`

export default {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['-apple-system', 'BlinkMacSystemFont', '"SF Pro Text"', '"SF Pro Display"', 'system-ui', '"Segoe UI Variable Text"', '"Segoe UI"', 'Roboto', '"Helvetica Neue"', 'Arial', 'sans-serif'],
        rounded: ['ui-rounded', '"SF Pro Rounded"', '-apple-system', 'system-ui', 'sans-serif']
      },
      colors: {
        base: c('base'),
        card: c('surface'),
        ink: c('ink'),
        muted: c('muted'),
        line: c('line'),
        accent: { DEFAULT: c('accent-text'), dark: c('accent-text') },
        success: c('success'),
        danger: c('danger'),
        warning: c('warning'),
        purple: '#5E5CE6',
        teal: '#30B0C7',
        peach: c('peach'),
        periwinkle: c('periwinkle')
      },
      // Solid "dark pill" fills (primary buttons, active chips, active tab).
      // Black in light mode, soft indigo in dark mode; text on them stays white.
      backgroundColor: {
        white: surface,
        sheet: c('surface-solid'),
        ink: c('solid'),
        accent: { DEFAULT: c('solid'), dark: c('solid') }
      },
      borderColor: { ink: c('solid'), accent: c('accent-text') },
      boxShadow: {
        card: 'var(--shadow-card)',
        pop: 'var(--shadow-pop)'
      },
      borderRadius: {
        xl: '1.25rem',
        '2xl': '1.75rem',
        '3xl': '2rem',
        xl2: '1.75rem'
      }
    }
  },
  plugins: []
}
