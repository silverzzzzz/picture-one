import type { ReactNode } from 'react'
import type { ViewMode } from '../store/view'

interface ShellLayoutProps {
  children: ReactNode
  mode: ViewMode
  onNavigate: (mode: ViewMode) => void
}

const navItems: { mode: ViewMode; label: string }[] = [
  { mode: 'home', label: 'ホーム' },
  { mode: 'grid', label: '写真選択' },
  { mode: 'orphanRaw', label: 'RAW掃除' },
  { mode: 'history', label: '履歴' },
  { mode: 'settings', label: '設定' }
]

export function ShellLayout({ children, mode, onNavigate }: ShellLayoutProps): React.JSX.Element {
  return (
    <div className="flex h-screen bg-notion-canvas text-notion-ink">
      <aside className="w-60 shrink-0 border-r border-notion-line bg-[#fbfbfa] px-3 py-4">
        <div className="mb-6 px-2">
          <div className="text-sm font-semibold">pcture-one</div>
          <div className="text-xs text-notion-muted">Photo Organizer</div>
        </div>
        <nav className="space-y-1">
          {navItems.map((item) => (
            <button
              key={item.mode}
              className={`w-full rounded-md px-3 py-2 text-left text-sm transition ${
                mode === item.mode
                  ? 'bg-notion-hover font-medium'
                  : 'text-notion-muted hover:bg-notion-hover'
              }`}
              onClick={() => onNavigate(item.mode)}
            >
              {item.label}
            </button>
          ))}
        </nav>
      </aside>
      <main className="flex min-w-0 flex-1 flex-col">{children}</main>
    </div>
  )
}
