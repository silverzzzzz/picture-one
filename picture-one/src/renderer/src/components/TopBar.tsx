import type { Scan, ScanProgress } from '../../../shared/types'

interface TopBarProps {
  scan: Scan | null
  progress: ScanProgress | null
  isScanning: boolean
  onNewScan: () => void
  onCancelScan: () => void
}

export function TopBar({
  scan,
  progress,
  isScanning,
  onNewScan,
  onCancelScan
}: TopBarProps): React.JSX.Element {
  return (
    <header className="flex h-16 items-center justify-between border-b border-notion-line bg-notion-paper px-6">
      <div className="min-w-0">
        <div className="truncate text-sm font-medium">{scan?.rootDir ?? 'フォルダ未選択'}</div>
        <div className="truncate text-xs text-notion-muted">
          {isScanning
            ? `スキャン中: ${progress?.scanned ?? 0} files`
            : scan
              ? `JPG ${scan.jpgCount} / RAW ${scan.rawCount}`
              : 'ホームからフォルダを選択してください'}
        </div>
      </div>
      <div className="flex items-center gap-2">
        {isScanning ? (
          <button
            className="rounded-md border border-notion-line px-3 py-1.5 text-sm"
            onClick={onCancelScan}
          >
            キャンセル
          </button>
        ) : null}
        <button
          className="rounded-md bg-notion-ink px-3 py-1.5 text-sm font-medium text-white hover:bg-[#2f2d29]"
          onClick={onNewScan}
        >
          フォルダを選択
        </button>
      </div>
    </header>
  )
}
