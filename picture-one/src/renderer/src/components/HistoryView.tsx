import { useEffect, useState } from 'react'
import type { Operation, OperationItem } from '../../../shared/types'
import { formatBytes, formatDate } from '../utils/format'

function opLabel(opType: Operation['opType']): string {
  return {
    delete_trash: 'ゴミ箱へ削除',
    delete_permanent: '完全削除',
    delete_orphan_raw: 'JPG無しRAW削除',
    copy_keep: 'コピー',
    move: '移動'
  }[opType]
}

export function HistoryView(): React.JSX.Element {
  const [operations, setOperations] = useState<Operation[]>([])
  const [items, setItems] = useState<OperationItem[]>([])
  const [activeId, setActiveId] = useState<number | null>(null)

  useEffect(() => {
    window.api.listOperations(50, 0).then(setOperations)
  }, [])

  useEffect(() => {
    if (!activeId) return
    window.api.getOperationDetails(activeId).then((detail) => setItems(detail.items))
  }, [activeId])

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <header className="border-b border-notion-line bg-notion-paper px-6 py-4">
        <h1 className="text-xl font-semibold">履歴</h1>
        <p className="text-sm text-notion-muted">
          削除、コピー、移動、RAW掃除の結果を確認できます。
        </p>
      </header>
      <div className="grid min-h-0 flex-1 grid-cols-[360px_1fr]">
        <div className="overflow-auto border-r border-notion-line bg-[#fbfbfa] p-3">
          {operations.map((op) => (
            <button
              key={op.id}
              className={`mb-2 w-full rounded-lg border p-3 text-left text-sm ${
                activeId === op.id
                  ? 'border-notion-ink bg-white'
                  : 'border-notion-line bg-notion-paper hover:bg-white'
              }`}
              onClick={() => setActiveId(op.id)}
            >
              <div className="font-medium">{opLabel(op.opType)}</div>
              <div className="text-xs text-notion-muted">{formatDate(op.performedAt)}</div>
              <div className="mt-2 text-xs text-notion-muted">
                JPG {op.jpgCount} / RAW {op.rawCount} / {formatBytes(op.bytesTotal)}
              </div>
            </button>
          ))}
        </div>
        <div className="overflow-auto p-5">
          {items.length === 0 ? (
            <div className="rounded-xl border border-notion-line bg-notion-paper p-8 text-sm text-notion-muted">
              左の履歴を選択すると詳細が表示されます。
            </div>
          ) : (
            <div className="overflow-hidden rounded-xl border border-notion-line bg-notion-paper">
              {items.map((item) => (
                <div
                  key={item.id}
                  className="grid grid-cols-[90px_1fr_90px] gap-3 border-b border-notion-line px-4 py-3 text-sm last:border-b-0"
                >
                  <span className="text-notion-muted">{item.status}</span>
                  <span className="truncate" title={item.srcPath}>
                    {item.srcPath}
                  </span>
                  <span className="text-right text-notion-muted">{formatBytes(item.size)}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
