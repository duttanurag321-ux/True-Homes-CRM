import { Link, useLocation } from 'react-router-dom'
import { IconToday, IconWorkQueue, IconPipeline, IconLeads, IconReports, IconMore } from './Icons.jsx'
import { LiquidGlassNavigation } from './glass/LiquidGlass.jsx'

const tabs = [
  { to: '/', label: 'Home', icon: IconToday, end: true },
  { to: '/work', label: 'Work', icon: IconWorkQueue },
  { to: '/pipeline', label: 'Pipeline', icon: IconPipeline },
  { to: '/leads', label: 'Leads', icon: IconLeads },
  { to: '/reports/daily', label: 'Reports', icon: IconReports },
  { to: '/settings', label: 'More', icon: IconMore }
]

// Same matching rule NavLink used before: exact for Home, prefix for the rest.
function isActive(tab, path) {
  if (tab.end) return path === tab.to
  return path === tab.to || path.startsWith(tab.to + '/')
}

// Floating Liquid Glass capsule. Content scrolls underneath and is refracted at the rim
// (Chromium); the selected tab is a glass lens that springs and stretches between tabs.
export default function BottomNav() {
  const { pathname } = useLocation()
  const active = tabs.find((t) => isActive(t, pathname))

  function renderItem(t, { copy }) {
    const on = active?.to === t.to
    const inner = (
      <>
        <t.icon size={22} className="lg-nav-icon" />
        {on && <span className="lg-nav-label">{t.label}</span>}
      </>
    )
    if (copy) {
      return (
        <span key={t.to} className="lg-nav-item">
          {inner}
        </span>
      )
    }
    return (
      <Link
        key={t.to}
        to={t.to}
        aria-label={t.label}
        title={t.label}
        aria-current={on ? 'page' : undefined}
        data-active={on ? 'true' : 'false'}
        className="lg-nav-item"
      >
        {inner}
      </Link>
    )
  }

  return (
    <div className="fixed bottom-0 left-0 right-0 z-40 pointer-events-none">
      <div className="mx-auto max-w-md px-3 flex justify-center" style={{ paddingBottom: 'max(0.75rem, env(safe-area-inset-bottom))' }}>
        <LiquidGlassNavigation items={tabs} renderItem={renderItem} activeKey={active?.to || ''} />
      </div>
    </div>
  )
}
