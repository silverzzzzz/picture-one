import { useEffect, useState } from 'react'
import type { PhotoPair } from '../../../shared/types'
import { formatBytes } from '../utils/format'

interface SingleViewProps {
  pairs: PhotoPair[]
  index: number
  onClose: () => void
  onMove: (index: number) => void
}

export function SingleView({ pairs, index, onClose, onMove }: SingleViewProps): React.JSX.Element {
  const pair = pairs[index]
  const [src, setSrc] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    if (!pair) return
    window.api.getOriginalUrl(pair.jpg.id).then((url) => {
      if (!cancelled) setSrc(url)
    })
    return () => {
      cancelled = true
    }
  }, [pair])

  if (!pair) {
    return (
      <div className="flex flex-1 items-center justify-center text-sm text-notion-muted">
        表示できる写真がありません。
      </div>
    )
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col bg-[#111] text-white">
      <div className="flex items-center justify-between border-b border-white/10 px-5 py-3">
        <div className="min-w-0">
          <div className="truncate text-sm font-medium">{pair.jpg.filename}</div>
          <div className="text-xs text-white/50">
            {formatBytes(pair.totalSize)} / RAW {pair.raws.length}
          </div>
        </div>
        <div className="flex gap-2">
          <button
            className="rounded-md bg-white/10 px-3 py-1.5 text-sm"
            onClick={() => onMove(Math.max(0, index - 1))}
          >
            前へ
          </button>
          <button
            className="rounded-md bg-white/10 px-3 py-1.5 text-sm"
            onClick={() => onMove(Math.min(pairs.length - 1, index + 1))}
          >
            次へ
          </button>
          <button
            className="rounded-md bg-white px-3 py-1.5 text-sm text-notion-ink"
            onClick={onClose}
          >
            閉じる
          </button>
        </div>
      </div>
      <div className="flex min-h-0 flex-1 items-center justify-center p-4">
        {src ? (
          <img className="max-h-full max-w-full object-contain" src={src} alt={pair.jpg.filename} />
        ) : null}
      </div>
    </div>
  )
}
