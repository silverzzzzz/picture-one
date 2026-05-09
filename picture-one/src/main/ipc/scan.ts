import { BrowserWindow, dialog, ipcMain } from 'electron'
import { FileRepository } from '../db/repository/files'
import { ScanRepository } from '../db/repository/scans'
import { getDb } from '../db'
import { mapScan } from '../db/mapper'
import { buildPairs, collectStems } from '../lib/pairing'
import { walkPhotoFiles } from '../lib/scanner'
import type { ListPairsRequest, ScanProgress } from '../../shared/types'

const controllers = new Map<number, AbortController>()

export function registerScanIpc(window: BrowserWindow): void {
  ipcMain.handle('dialog:select-folder', async () => {
    const result = await dialog.showOpenDialog(window, {
      properties: ['openDirectory'],
      title: '写真フォルダを選択'
    })
    return result.canceled ? null : result.filePaths[0]
  })

  ipcMain.handle('dialog:select-dest-dir', async () => {
    const result = await dialog.showOpenDialog(window, {
      properties: ['openDirectory', 'createDirectory'],
      title: '出力先フォルダを選択'
    })
    return result.canceled ? null : result.filePaths[0]
  })

  ipcMain.handle('scan:start', async (_event, rootDir: string) => {
    const db = getDb()
    const scans = new ScanRepository(db)
    const files = new FileRepository(db)
    const scanId = scans.create(rootDir)
    const controller = new AbortController()
    controllers.set(scanId, controller)
    const totals = { scanned: 0, jpg: 0, raw: 0 }

    void walkPhotoFiles(rootDir, {
      signal: controller.signal,
      async onBatch(entries, currentDir) {
        files.insertMany(entries.map((entry) => ({ ...entry, scan_id: scanId })))
        totals.scanned += entries.length
        totals.jpg += entries.filter((entry) => entry.kind === 'jpg').length
        totals.raw += entries.filter((entry) => entry.kind === 'raw').length
        const progress: ScanProgress = {
          scanId,
          scanned: totals.scanned,
          jpgCount: totals.jpg,
          rawCount: totals.raw,
          currentDir
        }
        window.webContents.send('scan:progress', progress)
      }
    })
      .then(() => {
        const scan = scans.completeFromFiles(scanId)
        if (scan) window.webContents.send('scan:completed', mapScan(scan))
      })
      .catch((error: unknown) => {
        const status = controller.signal.aborted ? 'cancelled' : 'failed'
        scans.updateStatus(scanId, status, Date.now())
        window.webContents.send('scan:error', {
          scanId,
          message: error instanceof Error ? error.message : String(error)
        })
      })
      .finally(() => controllers.delete(scanId))

    return { scanId }
  })

  ipcMain.handle('scan:cancel', async (_event, scanId: number) => {
    controllers.get(scanId)?.abort()
  })

  ipcMain.handle('files:list-pairs', async (_event, req: ListPairsRequest) => {
    const files = new FileRepository(getDb())
    const { total, rows } = files.listJpgPaged(req.scanId, req)
    const raws = files.findRawsByStem(req.scanId, collectStems(rows))
    return { total, pairs: buildPairs(rows, raws) }
  })
}
