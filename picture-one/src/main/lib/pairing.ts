import type { FileRow, PhotoPair } from '../../shared/types'
import { mapFile } from '../db/mapper'

export function buildPairs(jpgRows: FileRow[], rawRows: FileRow[]): PhotoPair[] {
  const rawsByStem = new Map<string, FileRow[]>()
  for (const raw of rawRows) {
    const list = rawsByStem.get(raw.stem) ?? []
    list.push(raw)
    rawsByStem.set(raw.stem, list)
  }

  return jpgRows.map((jpg) => {
    const raws = rawsByStem.get(jpg.stem) ?? []
    return {
      stem: jpg.stem,
      jpg: mapFile(jpg),
      raws: raws.map(mapFile),
      totalSize: jpg.size + raws.reduce((sum, raw) => sum + raw.size, 0)
    }
  })
}

export function collectStems(rows: FileRow[]): string[] {
  return [...new Set(rows.map((row) => row.stem))]
}
