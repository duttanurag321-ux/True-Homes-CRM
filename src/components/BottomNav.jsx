import { NavLink, useLocation } from 'react-router-dom'
import { IconToday, IconWorkQueue, IconPipeline, IconLeads, IconReports, IconMore } from './Icons.jsx'

const tabs = [
  { to: '/', label: 'Home', icon: IconToday, end: true },
  { to: '/work', label: 'Work', icon: IconWorkQueue },
  { to: '/pipeline', label: 'Pipeline', icon: IconPipeline },
  { to: '/leads', label: 'Leads', icon: IconLeads },
  { to: '/reports/daily', label: 'Reports', icon: IconReports },
  { to: '/settings', label: 'More', icon: IconMore }
]

// A single lead (and its edit form) has its own bottom actions, so the main
// nav steps aside there. It also hides while any bottom sheet is open (see
// Sheet.jsx / .main-nav in index.css) and comes back on return.
const LEAD_SCREEN = /^\/leads\/(?!new$|upload$|pool$)[^/]+(\/edit)?$/

// Floating pill. Every tab shows its name under the icon; the current tab is
// the dark pill.
export default function BottomNav() {
  const { pathname } = useLocation()
  const hidden = LEAD_SCREEN.test(pathname)
  return (
    <nav
      className={`main-nav fixed bottom-0 left-0 right-0 z-40 pointer-events-none ${hidden ? 'main-nav--hidden' : ''}`}
      aria-label="Main"
      aria-hidden={hidden || undefined}
    >
      <div className="mx-auto max-w-md px-3" style={{ paddingBottom: 'max(0.75rem, env(safe-area-inset-bottom))' }}>
        <div className="glass pointer-events-auto mx-auto w-fit max-w-full rounded-full border border-white/60 dark:border-white/10 shadow-card flex items-center gap-0.5 p-1.5">
          {tabs.map((t) => (
            <NavLink
              key={t.to}
              to={t.to}
              end={t.end}
              tabIndex={hidden ? -1 : undefined}
              className={({ isActive }) =>
                `press h-[3.25rem] w-[3.25rem] flex-shrink-0 rounded-full flex flex-col items-center justify-center gap-0.5 transition-colors duration-200 ${
                  isActive ? 'bg-ink text-white shadow-pop' : 'text-muted'
                }`
              }
            >
              <t.icon size={21} />
              <span className="text-[0.625rem] font-medium leading-none">{t.label}</span>
            </NavLink>
          ))}
        </div>
      </div>
    </nav>
  )
}
