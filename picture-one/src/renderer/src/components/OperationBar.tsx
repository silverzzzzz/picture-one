import type { OpType } from '../../../shared/types'
import { useOperationStore } from '../store/operation'
import { useSelectionStore } from '../store/selection'

interface OperationBarProps {
  onExecute: (type: OpType) => void
}

export function OperationBar({ onExecute }: OperationBarProps): React.JSX.Element {
  const count = useSelectionStore((state) => state.selectedJpgIds.size)
  const clear = useSelectionStore((state) => state.clear)
  const progress = useOperationStore((state) => state.progress)
  const isOperating = useOperationStore((state) => state.isOperating)

  if (count === 0) {
    return (
      <div className="border-t border-notion-line bg-notion-paper px-6 py-3 text-sm text-notion-muted">
        {isOperating && progress
          ? `処理中: ${progress.processed} / ${progress.total}`
          : '写真をクリックして選択します。Shiftで範囲選択、Ctrlで個別追加。'}
      </div>
    )
  }

  return (
    <div className="flex items-center justify-between border-t border-notion-line bg-notion-paper px-6 py-3">
      <div className="text-sm">
        <span className="font-semibold">{count}</span>{' '}
        JPGを選択中。RAWがある場合は同名RAWも対象になります。
      </div>
      <div className="flex items-center gap-2">
        <button
          className="rounded-md border border-notion-line px-3 py-1.5 text-sm"
          disabled={isOperating}
          onClick={clear}
        >
          解除
        </button>
        <button
          className="rounded-md border border-notion-line px-3 py-1.5 text-sm"
          disabled={isOperating}
          onClick={() => onExecute('copy_keep')}
        >
          コピー
        </button>
        <button
          className="rounded-md border border-notion-line px-3 py-1.5 text-sm"
          disabled={isOperating}
          onClick={() => onExecute('move')}
        >
          移動
        </button>
        <button
          className="rounded-md bg-[#b42318] px-3 py-1.5 text-sm font-medium text-white disabled:opacity-50"
          disabled={isOperating}
          onClick={() => onExecute('delete_trash')}
        >
          ゴミ箱へ
        </button>
      </div>
    </div>
  )
}
