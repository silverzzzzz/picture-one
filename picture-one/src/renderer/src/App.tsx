import { useCallback, useEffect, useState } from 'react'
import type { OpType, PhotoPair, Scan } from '../../shared/types'
import { Home } from './components/Home'
import { HistoryView } from './components/HistoryView'
import { Lightbox } from './components/Lightbox'
import { OperationBar } from './components/OperationBar'
import { OrphanRawView } from './components/OrphanRawView'
import { PhotoGrid } from './components/PhotoGrid'
import { SettingsView } from './components/SettingsView'
import { ShellLayout } from './components/ShellLayout'
import { TopBar } from './components/TopBar'
import { useOperationStore } from './store/operation'
import { useScanStore } from './store/scan'
import { useSelectionStore } from './store/selection'
import { useViewStore } from './store/view'

const PAGE_SIZE = 120

function App(): React.JSX.Element {
  const [pairs, setPairs] = useState<PhotoPair[]>([])
  const [total, setTotal] = useState(0)
  const [isLoadingPairs, setIsLoadingPairs] = useState(false)
  const [orphanRawRootDir, setOrphanRawRootDir] = useState<string | null>(null)
  const currentScan = useScanStore((state) => state.currentScan)
  const progress = useScanStore((state) => state.progress)
  const isScanning = useScanStore((state) => state.isScanning)
  const setScan = useScanStore((state) => state.setScan)
  const setProgress = useScanStore((state) => state.setProgress)
  const setIsScanning = useScanStore((state) => state.setIsScanning)
  const mode = useViewStore((state) => state.mode)
  const setMode = useViewStore((state) => state.setMode)
  const singleViewIndex = useViewStore((state) => state.singleViewIndex)
  const setSingleViewIndex = useViewStore((state) => state.setSingleViewIndex)
  const selectedJpgIds = useSelectionStore((state) => state.selectedJpgIds)
  const clearSelection = useSelectionStore((state) => state.clear)
  const setIsOperating = useOperationStore((state) => state.setIsOperating)

  const loadPairs = useCallback(
    async (scanId: number, offset = 0) => {
      if (isLoadingPairs) return
      setIsLoadingPairs(true)
      try {
        const response = await window.api.listPairs({
          scanId,
          offset,
          limit: PAGE_SIZE,
          sortBy: 'mtime',
          sortOrder: 'desc'
        })
        setTotal(response.total)
        setPairs((prev) => (offset === 0 ? response.pairs : [...prev, ...response.pairs]))
      } finally {
        setIsLoadingPairs(false)
      }
    },
    [isLoadingPairs]
  )

  const startPhotoScan = useCallback(async () => {
    const rootDir = await window.api.selectFolder()
    if (!rootDir) return
    setPairs([])
    setTotal(0)
    clearSelection()
    setIsScanning(true)
    setProgress(null)
    const { scanId } = await window.api.startScan(rootDir)
    setScan({
      id: scanId,
      rootDir,
      startedAt: Date.now(),
      finishedAt: null,
      totalFiles: 0,
      jpgCount: 0,
      rawCount: 0,
      status: 'running'
    })
    setMode('grid')
  }, [clearSelection, setIsScanning, setMode, setProgress, setScan])

  const startOrphanRawScan = useCallback(async () => {
    const rootDir = await window.api.selectFolder()
    if (!rootDir) return
    setOrphanRawRootDir(rootDir)
    setMode('orphanRaw')
  }, [setMode])

  const consumeOrphanRawRootDir = useCallback(() => {
    setOrphanRawRootDir(null)
  }, [])

  useEffect(() => {
    const offProgress = window.api.onScanProgress(setProgress)
    const offCompleted = window.api.onScanCompleted((scan: Scan) => {
      setScan(scan)
      setIsScanning(false)
      void loadPairs(scan.id, 0)
      setMode('grid')
    })
    const offOperation = window.api.onOperationProgress(useOperationStore.getState().setProgress)
    return () => {
      offProgress()
      offCompleted()
      offOperation()
    }
  }, [loadPairs, setIsScanning, setMode, setProgress, setScan])

  const executeOperation = useCallback(
    async (opType: OpType) => {
      if (!currentScan || selectedJpgIds.size === 0) return
      const confirmed = window.confirm(
        `${selectedJpgIds.size}件のJPGと対応RAWを処理します。続行しますか？`
      )
      if (!confirmed) return

      let destDir: string | null = null
      if (opType === 'copy_keep' || opType === 'move') {
        destDir = await window.api.selectDestDir()
        if (!destDir) return
      }

      setIsOperating(true)
      try {
        await window.api.executeOperation({
          scanId: currentScan.id,
          selectedJpgIds: [...selectedJpgIds],
          opType,
          destDir: destDir ?? undefined,
          includeRaws: true
        })
        clearSelection()
        await loadPairs(currentScan.id, 0)
      } finally {
        setIsOperating(false)
      }
    },
    [clearSelection, currentScan, loadPairs, selectedJpgIds, setIsOperating]
  )

  const content =
    mode === 'home' ? (
      <Home onPickPhotoFolder={startPhotoScan} onPickRawFolder={startOrphanRawScan} />
    ) : mode === 'history' ? (
      <HistoryView />
    ) : mode === 'orphanRaw' ? (
      <OrphanRawView
        initialRootDir={orphanRawRootDir}
        onInitialRootDirConsumed={consumeOrphanRawRootDir}
      />
    ) : mode === 'settings' ? (
      <SettingsView />
    ) : (
      <>
        <TopBar
          scan={currentScan}
          progress={progress}
          isScanning={isScanning}
          onNewScan={startPhotoScan}
          onCancelScan={() => currentScan && window.api.cancelScan(currentScan.id)}
        />
        <PhotoGrid
          pairs={pairs}
          total={total}
          onOpenSingle={(index) => {
            setSingleViewIndex(index)
          }}
          onLoadMore={() => currentScan && loadPairs(currentScan.id, pairs.length)}
        />
        <OperationBar onExecute={executeOperation} />
      </>
    )

  return (
    <ShellLayout mode={mode} onNavigate={setMode}>
      {content}
      {singleViewIndex !== null ? (
        <Lightbox
          pairs={pairs}
          index={singleViewIndex}
          onClose={() => setSingleViewIndex(null)}
          onMove={setSingleViewIndex}
        />
      ) : null}
    </ShellLayout>
  )
}

export default App
