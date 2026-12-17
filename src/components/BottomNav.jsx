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

// Floating pill. The current tab is a dark circle; the others are plain
// icons. Every tab keeps its name for screen readers and long-press tooltips.
export default function BottomNav() {
  return (
    <nav className="fixed bottom-0 left-0 right-0 z-40 pointer-events-none" aria-label="Main">
      <div className="mx-auto max-w-md px-4" style={{ paddingBottom: 'max(0.75rem, env(safe-area-inset-bottom))' }}>
        <div className="glass pointer-events-auto mx-auto w-fit max-w-full rounded-full border border-white/60 dark:border-white/10 shadow-card flex items-center gap-1 p-1.5">
          {tabs.map((t) => (
            <NavLink
              key={t.to}
              to={t.to}
              end={t.end}
              aria-label={t.label}
              title={t.label}
              className={({ isActive }) =>
                `press h-12 w-12 rounded-full flex items-center justify-center transition-colors ${
                  isActive ? 'bg-ink text-white shadow-pop' : 'text-muted'
                }`
              }
            >
              <t.icon size={22} />
            </NavLink>
          ))}
        </div>
      </div>
    </nav>
  )
}
