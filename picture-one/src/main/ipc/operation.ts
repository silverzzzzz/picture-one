import { BrowserWindow, ipcMain, shell } from 'electron'
import { copyFile, unlink } from 'fs/promises'
import type { ExecuteOperationRequest, FileRow, OperationProgress } from '../../shared/types'
import { getDb } from '../db'
import { FileRepository } from '../db/repository/files'
import { OperationRepository, type NewOperationItem } from '../db/repository/operations'
import { ScanRepository } from '../db/repository/scans'
import { ensureParentDir, relativeDestPath, uniquePath } from '../lib/paths'

export function registerOperationIpc(window: BrowserWindow): void {
  ipcMain.handle('operation:execute', async (_event, req: ExecuteOperationRequest) => {
    const db = getDb()
    const files = new FileRepository(db)
    const scans = new ScanRepository(db)
    const operations = new OperationRepository(db)
    const scan = scans.findById(req.scanId)
    if (!scan) throw new Error('Scan not found')
    if ((req.opType === 'copy_keep' || req.opType === 'move') && !req.destDir) {
      throw new Error('Destination directory is required')
    }
    const destDir = req.destDir ?? ''

    const jpgs = files.findByIds(req.selectedJpgIds).filter((file) => file.kind === 'jpg')
    const raws = req.includeRaws
      ? files.findRawsByStem(
          req.scanId,
          jpgs.map((jpg) => jpg.stem)
        )
      : []
    const rawByStem = new Map<string, FileRow[]>()
    for (const raw of raws) rawByStem.set(raw.stem, [...(rawByStem.get(raw.stem) ?? []), raw])
    const targets = jpgs.flatMap((jpg) => [jpg, ...(rawByStem.get(jpg.stem) ?? [])])
    const operationId = operations.create({
      scan_id: req.scanId,
      op_type: req.opType,
      source_root: scan.root_dir,
      dest_dir: req.destDir ?? null
    })

    const items: NewOperationItem[] = []
    const processedIds: number[] = []
    let processed = 0

    for (const target of targets) {
      const result: NewOperationItem = {
        operation_id: operationId,
        src_path: target.abs_path,
        dest_path: null,
        kind: target.kind,
        stem: target.stem,
        size: target.size,
        status: 'success',
        error_msg: null
      }

      try {
        if (req.opType === 'delete_trash') {
          await shell.trashItem(target.abs_path)
          processedIds.push(target.id)
        } else if (req.opType === 'delete_permanent') {
          await unlink(target.abs_path)
          processedIds.push(target.id)
        } else {
          const baseDest = relativeDestPath(scan.root_dir, destDir, target.abs_path)
          const destPath = uniquePath(baseDest)
          await ensureParentDir(destPath)
          await copyFile(target.abs_path, destPath)
          result.dest_path = destPath
          if (req.opType === 'move') {
            await unlink(target.abs_path)
            processedIds.push(target.id)
          }
        }
      } catch (error) {
        result.status = 'failed'
        result.error_msg = error instanceof Error ? error.message : String(error)
      }

      items.push(result)
      processed += 1
      const progress: OperationProgress = {
        operationId,
        processed,
        total: targets.length,
        currentPath: target.abs_path
      }
      window.webContents.send('operation:progress', progress)
    }

    operations.insertItemsBulk(items)
    if (processedIds.length > 0) files.deleteByIds(processedIds)

    const failed = items.filter((item) => item.status === 'failed').length
    const status = failed === 0 ? 'completed' : failed === items.length ? 'failed' : 'partial'
    const successful = items.filter((item) => item.status === 'success')
    operations.finalize(
      operationId,
      status,
      {
        jpg: successful.filter((item) => item.kind === 'jpg').length,
        raw: successful.filter((item) => item.kind === 'raw').length,
        bytes: successful.reduce((sum, item) => sum + item.size, 0)
      },
      failed ? `${failed} file(s) failed` : null
    )

    return {
      operationId,
      status,
      jpgProcessed: successful.filter((item) => item.kind === 'jpg').length,
      rawProcessed: successful.filter((item) => item.kind === 'raw').length,
      failed
    }
  })
}
