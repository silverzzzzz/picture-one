import { useEffect, useState } from 'react'
import type { PhotoPair } from '../../../shared/types'
import { formatBytes } from '../utils/format'

interface LightboxProps {
  pairs: PhotoPair[]
  index: number
  onClose: () => void
  onMove: (index: number) => void
}

export function Lightbox({ pairs, index, onClose, onMove }: LightboxProps): React.JSX.Element {
  const pair = pairs[index]
  const [src, setSrc] = useState<string | null>(null)
  const [failed, setFailed] = useState(false)
  const canMovePrev = index > 0
  const canMoveNext = index < pairs.length - 1

  useEffect(() => {
    let cancelled = false
    setSrc(null)
    setFailed(false)
    if (!pair) return

    window.api
      .getOriginalUrl(pair.jpg.id)
      .then((url) => {
        if (!cancelled) setSrc(url)
      })
      .catch(() => {
        if (!cancelled) setFailed(true)
      })

    return () => {
      cancelled = true
    }
  }, [pair])

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') onClose()
      else if (event.key === 'ArrowLeft' && canMovePrev) onMove(index - 1)
      else if (event.key === 'ArrowRight' && canMoveNext) onMove(index + 1)
    }

    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [canMoveNext, canMovePrev, index, onClose, onMove])

  if (!pair) {
    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/90 text-white">
        <div className="text-sm">表示できる写真がありません。</div>
      </div>
    )
  }

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col bg-black/90 text-white"
      role="dialog"
      aria-modal="true"
      aria-label={pair.jpg.filename}
      onClick={onClose}
    >
      <div className="flex items-center justify-between gap-4 border-b border-white/10 px-5 py-3">
        <div className="min-w-0">
          <div className="truncate text-sm font-medium">{pair.jpg.filename}</div>
          <div className="text-xs text-white/50">
            {formatBytes(pair.totalSize)} / RAW {pair.raws.length} / {index + 1} of {pairs.length}
          </div>
        </div>
        <button
          className="rounded-md bg-white px-3 py-1.5 text-sm text-notion-ink"
          onClick={onClose}
        >
          閉じる
        </button>
      </div>

      <div className="relative flex min-h-0 flex-1 items-center justify-center p-4">
        <button
          className="absolute left-4 rounded-full bg-white/10 px-4 py-3 text-2xl disabled:cursor-default disabled:opacity-30"
          disabled={!canMovePrev}
          onClick={(event) => {
            event.stopPropagation()
            onMove(index - 1)
          }}
          aria-label="前の写真"
        >
          {'<'}
        </button>

        <div className="flex h-full w-full items-center justify-center" onClick={(e) => e.stopPropagation()}>
          {failed ? (
            <div className="rounded-lg bg-white/10 px-4 py-3 text-sm text-white/70">
              画像を表示できません。
            </div>
          ) : src ? (
            <img
              className="max-h-full max-w-full object-contain"
              src={src}
              alt={pair.jpg.filename}
              draggable={false}
              onError={() => setFailed(true)}
            />
          ) : (
            <div className="text-sm text-white/60">読み込み中...</div>
          )}
        </div>

        <button
          className="absolute right-4 rounded-full bg-white/10 px-4 py-3 text-2xl disabled:cursor-default disabled:opacity-30"
          disabled={!canMoveNext}
          onClick={(event) => {
            event.stopPropagation()
            onMove(index + 1)
          }}
          aria-label="次の写真"
        >
          {'>'}
        </button>
      </div>
    </div>
  )
}
