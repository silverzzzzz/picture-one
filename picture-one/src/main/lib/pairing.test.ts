import { describe, expect, it } from 'vitest'
import type { FileRow } from '../../shared/types'
import { buildPairs } from './pairing'

function file(partial: Partial<FileRow>): FileRow {
  return {
    id: partial.id ?? 1,
    scan_id: 1,
    abs_path: partial.abs_path ?? 'C:\\photos\\a.jpg',
    dir: partial.dir ?? 'C:\\photos',
    filename: partial.filename ?? 'a.jpg',
    stem: partial.stem ?? 'a',
    ext: partial.ext ?? '.jpg',
    kind: partial.kind ?? 'jpg',
    size: partial.size ?? 10,
    mtime: partial.mtime ?? 1,
    thumb_path: null,
    thumb_w: null,
    thumb_h: null,
    created_at: 1
  }
}

describe('buildPairs', () => {
  it('uses jpg rows as the base and attaches matching raws', () => {
    const pairs = buildPairs(
      [file({ id: 1, stem: 'a', kind: 'jpg', size: 10 })],
      [file({ id: 2, stem: 'a', kind: 'raw', ext: '.cr3', size: 90 })]
    )

    expect(pairs).toHaveLength(1)
    expect(pairs[0].raws).toHaveLength(1)
    expect(pairs[0].totalSize).toBe(100)
  })

  it('does not emit raw-only files', () => {
    expect(buildPairs([], [file({ id: 2, stem: 'a', kind: 'raw' })])).toEqual([])
  })
})
