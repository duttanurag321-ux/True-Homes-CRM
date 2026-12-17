import { LiquidGlassModal } from './glass/LiquidGlass.jsx'

// Every bottom sheet in the app (filters, call logging, ...) uses the Liquid Glass modal.
// Same props as before, so no caller changes.
export default function Sheet({ open, onClose, title, children }) {
  return (
    <LiquidGlassModal open={open} onClose={onClose} title={title}>
      {children}
    </LiquidGlassModal>
  )
}
