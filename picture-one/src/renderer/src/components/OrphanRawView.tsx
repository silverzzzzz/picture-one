import { useCallback, useEffect, useRef, useState } from 'react'
import type { OrphanRawCandidate, OrphanRawScanResult } from '../../../shared/types'
import { formatBytes } from '../utils/format'

interface OrphanRawViewProps {
  initialRootDir?: string | null
  onInitialRootDirConsumed?: () => void
}

export function OrphanRawView({
  initialRootDir,
  onInitialRootDirConsumed
}: OrphanRawViewProps): React.JSX.Element {
  const [result, setResult] = useState<OrphanRawScanResult | null>(null)
  const [isBusy, setIsBusy] = useState(false)
  const consumedInitialRootDir = useRef<string | null>(null)

  const scanRoot = useCallback(async (rootDir: string): Promise<void> => {
    setIsBusy(true)
    try {
      setResult(await window.api.scanOrphanRaws(rootDir))
    } finally {
      setIsBusy(false)
    }
  }, [])

  useEffect(() => {
    if (!initialRootDir) return
    if (consumedInitialRootDir.current === initialRootDir) return
    consumedInitialRootDir.current = initialRootDir
    onInitialRootDirConsumed?.()
    void scanRoot(initialRootDir)
  }, [initialRootDir, onInitialRootDirConsumed, scanRoot])

  async function scan(): Promise<void> {
    const rootDir = await window.api.selectFolder()
    if (!rootDir) return
    await scanRoot(rootDir)
  }

  async function remove(candidates: OrphanRawCandidate[]): Promise<void> {
    if (!result || candidates.length === 0) return
    const confirmed = window.confirm(
      `${candidates.length}件のRAWをゴミ箱へ移動します。続行しますか？`
    )
    if (!confirmed) return
    setIsBusy(true)
    try {
      await window.api.deleteOrphanRaws({
        rootDir: result.rootDir,
        candidates,
        useTrash: true
      })
      setResult({ ...result, count: 0, bytesTotal: 0, raws: [] })
    } finally {
      setIsBusy(false)
    }
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <header className="flex items-center justify-between border-b border-notion-line bg-notion-paper px-6 py-4">
        <div>
          <h1 className="text-xl font-semibold">JPG無しRAW削除</h1>
          <p className="text-sm text-notion-muted">
            同じフォルダに同名JPGがないRAWだけを抽出します。
          </p>
        </div>
        <button
          className="rounded-md bg-notion-ink px-3 py-1.5 text-sm font-medium text-white"
          onClick={scan}
        >
          フォルダを選択
        </button>
      </header>
      <div className="min-h-0 flex-1 overflow-auto p-6">
        {isBusy ? <div className="text-sm text-notion-muted">処理中...</div> : null}
        {result ? (
          <div className="space-y-4">
            <div className="rounded-xl border border-notion-line bg-notion-paper p-5 shadow-sm">
              <div className="text-sm text-notion-muted">{result.rootDir}</div>
              <div className="mt-2 text-2xl font-semibold">
                {result.count} files / {formatBytes(result.bytesTotal)}
              </div>
              <button
                className="mt-4 rounded-md bg-[#b42318] px-3 py-1.5 text-sm font-medium text-white disabled:opacity-40"
                disabled={result.count === 0 || isBusy}
                onClick={() => remove(result.raws)}
              >
                対象RAWをゴミ箱へ
              </button>
            </div>
            <div className="overflow-hidden rounded-xl border border-notion-line bg-notion-paper">
              {result.raws.slice(0, 1000).map((raw) => (
                <div
                  key={raw.absPath}
                  className="grid grid-cols-[1fr_100px] gap-4 border-b border-notion-line px-4 py-3 text-sm last:border-b-0"
                >
                  <span className="truncate" title={raw.absPath}>
                    {raw.absPath}
                  </span>
                  <span className="text-right text-notion-muted">{formatBytes(raw.size)}</span>
                </div>
              ))}
            </div>
          </div>
        ) : (
          <div className="rounded-xl border border-dashed border-notion-line bg-notion-paper p-8 text-sm text-notion-muted">
            フォルダを選択して、JPGが消された後に残ったRAWを探します。
          </div>
        )}
      </div>
    </div>
  )
}
