import { useEffect, useState } from 'react'
import { useViewStore } from '../store/view'

export function SettingsView(): React.JSX.Element {
  const gridColumns = useViewStore((state) => state.gridColumns)
  const setGridColumns = useViewStore((state) => state.setGridColumns)
  const [defaultOp, setDefaultOp] = useState('delete_trash')

  useEffect(() => {
    window.api.getSetting<number>('grid_columns').then((value) => {
      if (value) setGridColumns(value)
    })
    window.api.getSetting<string>('default_op_type').then((value) => {
      if (value) setDefaultOp(value)
    })
  }, [setGridColumns])

  async function save(): Promise<void> {
    await window.api.setSetting('grid_columns', gridColumns)
    await window.api.setSetting('default_op_type', defaultOp)
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <header className="border-b border-notion-line bg-notion-paper px-6 py-4">
        <h1 className="text-xl font-semibold">設定</h1>
        <p className="text-sm text-notion-muted">表示と既定操作を保存します。</p>
      </header>
      <div className="max-w-2xl space-y-5 p-6">
        <label className="block rounded-xl border border-notion-line bg-notion-paper p-5">
          <span className="text-sm font-medium">グリッド列数</span>
          <input
            className="mt-3 w-full accent-notion-ink"
            type="range"
            min={4}
            max={10}
            value={gridColumns}
            onChange={(event) => setGridColumns(Number(event.target.value))}
          />
          <span className="text-sm text-notion-muted">{gridColumns}列</span>
        </label>
        <label className="block rounded-xl border border-notion-line bg-notion-paper p-5">
          <span className="text-sm font-medium">既定操作</span>
          <select
            className="mt-3 w-full rounded-md border border-notion-line bg-white px-3 py-2 text-sm"
            value={defaultOp}
            onChange={(event) => setDefaultOp(event.target.value)}
          >
            <option value="delete_trash">ゴミ箱へ削除</option>
            <option value="copy_keep">コピー</option>
            <option value="move">移動</option>
          </select>
        </label>
        <button
          className="rounded-md bg-notion-ink px-4 py-2 text-sm font-medium text-white"
          onClick={save}
        >
          保存
        </button>
      </div>
    </div>
  )
}
