import { BrowserWindow, ipcMain, shell } from 'electron'
import { access, unlink } from 'fs/promises'
import { dirname, join } from 'path'
import type {
  DeleteOrphanRawsRequest,
  OperationProgress,
  OrphanRawCandidate
} from '../../shared/types'
import { getDb } from '../db'
import { OperationRepository, type NewOperationItem } from '../db/repository/operations'
import { JPG_EXTENSIONS } from '../lib/extensions'
import { dirStemKey, normalizeStem } from '../lib/paths'
import { walkPhotoFiles } from '../lib/scanner'

async function jpgExistsFor(raw: OrphanRawCandidate): Promise<boolean> {
  for (const ext of JPG_EXTENSIONS) {
    try {
      await access(join(raw.dir, `${raw.stem}${ext}`))
      return true
    } catch {
      continue
    }
  }
  return false
}

export function registerOrphanRawIpc(window: BrowserWindow): void {
  ipcMain.handle('orphan:scan', async (_event, rootDir: string) => {
    const jpgKeys = new Set<string>()
    const raws: OrphanRawCandidate[] = []

    await walkPhotoFiles(rootDir, {
      async onBatch(entries) {
        for (const entry of entries) {
          if (entry.kind === 'jpg') {
            jpgKeys.add(dirStemKey(entry.dir, entry.stem))
          } else {
            raws.push({
              absPath: entry.abs_path,
              dir: entry.dir,
              filename: entry.filename,
              stem: entry.stem,
              ext: entry.ext,
              size: entry.size,
              mtime: entry.mtime
            })
          }
        }
      }
    })

    const candidates = raws.filter((raw) => !jpgKeys.has(dirStemKey(raw.dir, raw.stem)))
    return {
      rootDir,
      count: candidates.length,
      bytesTotal: candidates.reduce((sum, raw) => sum + raw.size, 0),
      raws: candidates
    }
  })

  ipcMain.handle('orphan:delete', async (_event, req: DeleteOrphanRawsRequest) => {
    const operations = new OperationRepository(getDb())
    const operationId = operations.create({
      scan_id: null,
      op_type: 'delete_orphan_raw',
      source_root: req.rootDir,
      dest_dir: null
    })

    const items: NewOperationItem[] = []
    let processed = 0

    for (const raw of req.candidates) {
      const row: NewOperationItem = {
        operation_id: operationId,
        src_path: raw.absPath,
        dest_path: null,
        kind: 'raw',
        stem: raw.stem || normalizeStem(raw.filename),
        size: raw.size,
        status: 'success',
        error_msg: null
      }

      try {
        const candidate = { ...raw, dir: raw.dir || dirname(raw.absPath) }
        if (await jpgExistsFor(candidate)) {
          row.status = 'skipped'
          row.error_msg = '同名JPGが見つかったためスキップしました'
        } else if (req.useTrash) {
          await shell.trashItem(raw.absPath)
        } else {
          await unlink(raw.absPath)
        }
      } catch (error) {
        row.status = 'failed'
        row.error_msg = error instanceof Error ? error.message : String(error)
      }

      items.push(row)
      processed += 1
      const progress: OperationProgress = {
        operationId,
        processed,
        total: req.candidates.length,
        currentPath: raw.absPath
      }
      window.webContents.send('operation:progress', progress)
    }

    operations.insertItemsBulk(items)
    const failed = items.filter((item) => item.status === 'failed').length
    const success = items.filter((item) => item.status === 'success')
    const status = failed === 0 ? 'completed' : failed === items.length ? 'failed' : 'partial'
    operations.finalize(
      operationId,
      status,
      {
        jpg: 0,
        raw: success.length,
        bytes: success.reduce((sum, item) => sum + item.size, 0)
      },
      failed ? `${failed} RAW file(s) failed` : null
    )

    return {
      operationId,
      status,
      jpgProcessed: 0,
      rawProcessed: success.length,
      failed
    }
  })
}
