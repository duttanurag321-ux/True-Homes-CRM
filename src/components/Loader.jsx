// Apple-style (iOS UIActivityIndicatorView) 12-blade spinner — built purely
// from CSS transforms/animation so it needs no image assets.
export function Spinner({ size = 22, className = '', color }) {
  const blades = Array.from({ length: 12 })
  return (
    <div
      className={`ios-spinner ${className}`}
      style={{ width: size, height: size, color: color || 'currentColor' }}
      role="status"
      aria-label="Loading"
    >
      {blades.map((_, i) => (
        <div
          key={i}
          className="ios-spinner-blade"
          style={{
            transform: `rotate(${i * 30}deg)`,
            animationDelay: `${(i * (1 / 12) - 1).toFixed(3)}s`
          }}
        />
      ))}
    </div>
  )
}

// Drop-in replacement for the old plain-text "Loading…" rows — same
// footprint, but reads as a deliberate loading state instead of a
// half-rendered page.
export function PageLoader({ label = 'Loading…', compact = false }) {
  return (
    <div className={`flex flex-col items-center justify-center gap-3 ${compact ? 'py-10' : 'py-16'}`}>
      <Spinner size={26} className="text-muted" />
      {label && <p className="text-sm text-muted">{label}</p>}
    </div>
  )
}

// Full-screen splash — used while auth/session is resolving.
export function SplashLoader() {
  return (
    <div className="h-screen w-screen flex flex-col items-center justify-center gap-5">
      <img src={`${import.meta.env.BASE_URL}icon-192.png`} alt="True Homes" className="h-20 w-20 rounded-full shadow-card" />
      <Spinner size={26} className="text-muted" />
    </div>
  )
}

const card = 'bg-white rounded-2xl border border-line/60 shadow-card'

// Skeleton shaped like a LeadCard (project, name, phone, round buttons, pills).
export function ListSkeleton({ rows = 4 }) {
  return (
    <div className="space-y-3" aria-busy="true" aria-label="Loading">
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className={`${card} p-4`}>
          <div className="flex items-start justify-between gap-3">
            <div className="flex-1">
              <div className="sk h-2.5 w-1/4 mb-2" />
              <div className="sk h-4 w-2/5 mb-2" />
              <div className="sk h-3 w-1/3" />
            </div>
            <div className="flex gap-1.5">
              <div className="sk h-10 w-10" />
              <div className="sk h-10 w-10" />
            </div>
          </div>
          <div className="flex gap-2 mt-4">
            <div className="sk h-5 w-20" />
            <div className="sk h-5 w-14" />
            <div className="sk h-5 w-12" />
          </div>
        </div>
      ))}
    </div>
  )
}

// Home screen: progress ring card + a couple of summary cards.
export function HomeSkeleton() {
  return (
    <div className="px-4 mt-2 space-y-3" aria-busy="true" aria-label="Loading">
      <div className={`${card} p-5 flex items-center gap-5`}>
        <div className="sk h-28 w-28 flex-shrink-0" />
        <div className="flex-1 space-y-3">
          <div className="sk h-3 w-1/2" />
          <div className="sk h-6 w-2/3" />
          <div className="sk h-3 w-3/4" />
        </div>
      </div>
      <div className="grid grid-cols-2 gap-3">
        {[0, 1].map((i) => (
          <div key={i} className={`${card} p-4`}>
            <div className="sk h-3 w-1/2 mb-3" />
            <div className="sk h-7 w-1/3" />
          </div>
        ))}
      </div>
      <ListSkeleton rows={2} />
    </div>
  )
}

// Lead detail page: Call/WhatsApp buttons + details card + activity.
export function DetailSkeleton() {
  return (
    <div className="px-4 space-y-4" aria-busy="true" aria-label="Loading">
      <div className="flex gap-2">
        <div className="sk sk-box h-12 flex-1" />
        <div className="sk sk-box h-12 flex-1" />
      </div>
      <div className={`${card} p-4 space-y-4`}>
        <div className="flex gap-2">
          <div className="sk h-6 w-24" />
          <div className="sk h-6 w-20" />
        </div>
        {[0, 1, 2, 3, 4].map((i) => (
          <div key={i} className="flex justify-between gap-6">
            <div className="sk h-3 w-1/4" />
            <div className="sk h-3 w-1/3" />
          </div>
        ))}
      </div>
      <div className={`${card} p-4 space-y-3`}>
        <div className="sk h-4 w-1/3" />
        <div className="sk h-3 w-full" />
        <div className="sk h-3 w-4/5" />
      </div>
    </div>
  )
}

// Report pages: a grid of stat tiles.
export function StatsSkeleton({ tiles = 4 }) {
  return (
    <div className="grid grid-cols-2 gap-3" aria-busy="true" aria-label="Loading">
      {Array.from({ length: tiles }).map((_, i) => (
        <div key={i} className={`${card} p-4`}>
          <div className="sk h-3 w-1/2 mb-3" />
          <div className="sk h-7 w-2/5" />
        </div>
      ))}
    </div>
  )
}

// Simple rows (activity feed, team list, day-by-day lists).
export function RowsSkeleton({ rows = 6 }) {
  return (
    <div className={`${card} divide-y divide-line overflow-hidden`} aria-busy="true" aria-label="Loading">
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="flex items-center gap-3 p-4">
          <div className="sk h-9 w-9 flex-shrink-0" />
          <div className="flex-1 space-y-2">
            <div className="sk h-3.5 w-2/5" />
            <div className="sk h-3 w-3/5" />
          </div>
          <div className="sk h-4 w-10" />
        </div>
      ))}
    </div>
  )
}
