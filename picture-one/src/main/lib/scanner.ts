import { opendir, stat } from 'fs/promises'
import { basename, dirname, join } from 'path'
import type { FileKind } from '../../shared/types'
import { classifyExt } from './extensions'
import { normalizeExt, normalizeStem } from './paths'

export interface ScannedEntry {
  abs_path: string
  dir: string
  filename: string
  stem: string
  ext: string
  kind: FileKind
  size: number
  mtime: number
}

export interface ScanWalkOptions {
  signal?: AbortSignal
  onBatch?: (entries: ScannedEntry[], currentDir: string) => Promise<void> | void
  batchSize?: number
}

export async function walkPhotoFiles(
  rootDir: string,
  options: ScanWalkOptions = {}
): Promise<number> {
  const batchSize = options.batchSize ?? 100
  const batch: ScannedEntry[] = []
  let total = 0

  async function flush(currentDir: string): Promise<void> {
    if (batch.length === 0) return
    const rows = batch.splice(0, batch.length)
    await options.onBatch?.(rows, currentDir)
  }

  async function walk(dir: string): Promise<void> {
    if (options.signal?.aborted) throw new Error('Scan cancelled')

    let handle
    try {
      handle = await opendir(dir)
    } catch {
      return
    }

    for await (const entry of handle) {
      if (options.signal?.aborted) throw new Error('Scan cancelled')
      const absPath = join(dir, entry.name)

      if (entry.isSymbolicLink()) continue
      if (entry.isDirectory()) {
        await walk(absPath)
        continue
      }
      if (!entry.isFile()) continue

      const ext = normalizeExt(entry.name)
      const kind = classifyExt(ext)
      if (!kind) continue

      try {
        const meta = await stat(absPath)
        batch.push({
          abs_path: absPath,
          dir: dirname(absPath),
          filename: basename(absPath),
          stem: normalizeStem(entry.name),
          ext,
          kind,
          size: meta.size,
          mtime: meta.mtimeMs
        })
        total += 1
      } catch {
        continue
      }

      if (batch.length >= batchSize) await flush(dir)
    }
  }

  await walk(rootDir)
  await flush(rootDir)
  return total
}
