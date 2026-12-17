import { NavLink } from 'react-router-dom'
import { IconToday, IconWorkQueue, IconPipeline, IconLeads, IconReports, IconMore } from './Icons.jsx'

const tabs = [
  { to: '/', label: 'Home', icon: IconToday, end: true },
  { to: '/work', label: 'Work', icon: IconWorkQueue },
  { to: '/pipeline', label: 'Pipeline', icon: IconPipeline },
  { to: '/leads', label: 'Leads', icon: IconLeads },
  { to: '/reports/daily', label: 'Reports', icon: IconReports },
  { to: '/settings', label: 'More', icon: IconMore }
]

// Floating pill. The current tab is a dark pill with its name; the others are
// plain icons (their names stay available to screen readers and tooltips).
export default function BottomNav() {
  return (
    <nav className="fixed bottom-0 left-0 right-0 z-40 pointer-events-none" aria-label="Main">
      <div className="mx-auto max-w-md px-4" style={{ paddingBottom: 'max(0.75rem, env(safe-area-inset-bottom))' }}>
        <div className="glass pointer-events-auto mx-auto w-fit max-w-full rounded-full border border-white/60 dark:border-white/10 shadow-card flex items-center gap-0.5 p-1.5">
          {tabs.map((t) => (
            <NavLink
              key={t.to}
              to={t.to}
              end={t.end}
              aria-label={t.label}
              title={t.label}
              className={({ isActive }) =>
                `press h-12 rounded-full flex items-center justify-center gap-1.5 min-w-0 transition-all duration-200 ${
                  isActive ? 'bg-ink text-white shadow-pop pl-3.5 pr-4' : 'text-muted w-11 flex-shrink-0'
                }`
              }
            >
              {({ isActive }) => (
                <>
                  <t.icon size={22} />
                  {isActive && <span className="text-[0.8125rem] font-medium leading-none truncate">{t.label}</span>}
                </>
              )}
            </NavLink>
          ))}
        </div>
      </div>
    </nav>
  )
}
