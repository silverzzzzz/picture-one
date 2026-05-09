import { useVirtualizer } from '@tanstack/react-virtual'
import { useEffect, useMemo, useRef } from 'react'
import type { PhotoPair } from '../../../shared/types'
import { useSelectionStore } from '../store/selection'
import { useViewStore } from '../store/view'
import { formatBytes } from '../utils/format'
import { Thumbnail } from './Thumbnail'

interface PhotoGridProps {
  pairs: PhotoPair[]
  total: number
  onOpenSingle: (index: number) => void
  onLoadMore: () => void
}

export function PhotoGrid({
  pairs,
  total,
  onOpenSingle,
  onLoadMore
}: PhotoGridProps): React.JSX.Element {
  const parentRef = useRef<HTMLDivElement>(null)
  const columns = useViewStore((state) => state.gridColumns)
  const selected = useSelectionStore((state) => state.selectedJpgIds)
  const toggle = useSelectionStore((state) => state.toggle)
  const selectRange = useSelectionStore((state) => state.selectRange)
  const rowCount = Math.ceil(pairs.length / columns)
  const allIds = useMemo(() => pairs.map((pair) => pair.jpg.id), [pairs])
  const virtualizer = useVirtualizer({
    count: rowCount,
    getScrollElement: () => parentRef.current,
    estimateSize: () => 244,
    overscan: 4
  })
  const virtualItems = virtualizer.getVirtualItems()
  const lastVirtualIndex = virtualItems.at(-1)?.index ?? -1

  useEffect(() => {
    if (lastVirtualIndex >= 0 && pairs.length < total && lastVirtualIndex >= rowCount - 2)
      onLoadMore()
  }, [lastVirtualIndex, onLoadMore, pairs.length, rowCount, total])

  return (
    <div ref={parentRef} className="min-h-0 flex-1 overflow-auto px-6 py-5">
      <div className="relative" style={{ height: virtualizer.getTotalSize() }}>
        {virtualItems.map((row) => {
          const start = row.index * columns
          const rowPairs = pairs.slice(start, start + columns)
          return (
            <div
              key={row.key}
              className="absolute left-0 grid w-full gap-4"
              style={{
                transform: `translateY(${row.start}px)`,
                gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))`
              }}
            >
              {rowPairs.map((pair, index) => {
                const absoluteIndex = start + index
                const isSelected = selected.has(pair.jpg.id)
                return (
                  <article
                    key={pair.jpg.id}
                    className={`group cursor-pointer overflow-hidden rounded-xl bg-notion-paper shadow-sm transition ${
                      isSelected ? 'border-2 border-sky-400' : ''
                    }`}
                    onClick={(event) => {
                      if (event.shiftKey) selectRange(pair.jpg.id, allIds)
                      else toggle(pair.jpg.id)
                    }}
                    onDoubleClick={() => onOpenSingle(absoluteIndex)}
                  >
                    <div className="h-40 w-full bg-[#f0efec]">
                      <Thumbnail fileId={pair.jpg.id} alt={pair.jpg.filename} />
                    </div>
                    <div className="space-y-2 p-3">
                      <div className="truncate text-sm font-medium" title={pair.jpg.filename}>
                        {pair.jpg.filename}
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-notion-muted">
                        <span className="rounded-full bg-notion-hover px-2 py-0.5">
                          {formatBytes(pair.totalSize)}
                        </span>
                        <span className="rounded-full bg-notion-hover px-2 py-0.5">
                          RAW {pair.raws.length}
                        </span>
                        {isSelected ? (
                          <span className="rounded-full bg-notion-ink px-2 py-0.5 text-white">
                            選択中
                          </span>
                        ) : null}
                      </div>
                    </div>
                  </article>
                )
              })}
            </div>
          )
        })}
      </div>
      {pairs.length === 0 ? (
        <div className="flex h-full items-center justify-center text-sm text-notion-muted">
          スキャン済みJPGがありません。
        </div>
      ) : null}
    </div>
  )
}
