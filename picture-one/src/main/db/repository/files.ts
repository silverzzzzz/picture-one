import type { Database } from 'better-sqlite3'
import type { FileRow, ListPairsRequest } from '../../../shared/types'

export type NewFileRow = Omit<FileRow, 'id' | 'created_at' | 'thumb_path' | 'thumb_w' | 'thumb_h'>

function placeholders(values: readonly unknown[]): string {
  return values.map(() => '?').join(',')
}

export class FileRepository {
  constructor(private readonly db: Database) {}

  insertMany(rows: NewFileRow[]): void {
    if (rows.length === 0) return

    const insert = this.db.prepare(
      `
      INSERT INTO files (
        scan_id, abs_path, dir, filename, stem, ext, kind, size, mtime, created_at
      ) VALUES (
        @scan_id, @abs_path, @dir, @filename, @stem, @ext, @kind, @size, @mtime, @created_at
      )
      ON CONFLICT(abs_path) DO UPDATE SET
        scan_id = excluded.scan_id,
        dir = excluded.dir,
        filename = excluded.filename,
        stem = excluded.stem,
        ext = excluded.ext,
        kind = excluded.kind,
        size = excluded.size,
        mtime = excluded.mtime
    `
    )
    const tx = this.db.transaction((items: NewFileRow[]) => {
      const created_at = Date.now()
      for (const row of items) insert.run({ ...row, created_at })
    })
    tx(rows)
  }

  findById(id: number): FileRow | undefined {
    return this.db.prepare('SELECT * FROM files WHERE id = ?').get(id) as FileRow | undefined
  }

  findByIds(ids: number[]): FileRow[] {
    if (ids.length === 0) return []
    return this.db
      .prepare(`SELECT * FROM files WHERE id IN (${placeholders(ids)})`)
      .all(...ids) as FileRow[]
  }

  findRawsByStem(scanId: number, stems: string[]): FileRow[] {
    const unique = [...new Set(stems)]
    if (unique.length === 0) return []
    return this.db
      .prepare(
        `SELECT * FROM files WHERE scan_id = ? AND kind = 'raw' AND stem IN (${placeholders(unique)})`
      )
      .all(scanId, ...unique) as FileRow[]
  }

  listJpgPaged(scanId: number, opts: ListPairsRequest): { total: number; rows: FileRow[] } {
    const sortBy = opts.sortBy ?? 'mtime'
    const sortOrder = opts.sortOrder ?? 'desc'
    const column = sortBy === 'filename' ? 'filename' : sortBy === 'size' ? 'size' : 'mtime'
    const order = sortOrder === 'asc' ? 'ASC' : 'DESC'
    const params: Record<string, unknown> = {
      scanId,
      limit: opts.limit,
      offset: opts.offset
    }
    const where = ['scan_id = @scanId', "kind = 'jpg'"]
    if (opts.dirFilter) {
      where.push('dir = @dirFilter')
      params.dirFilter = opts.dirFilter
    }

    const whereSql = where.join(' AND ')
    const total = this.db
      .prepare(`SELECT COUNT(*) AS count FROM files WHERE ${whereSql}`)
      .get(params) as { count: number }
    const rows = this.db
      .prepare(
        `SELECT * FROM files WHERE ${whereSql} ORDER BY ${column} ${order}, id ASC LIMIT @limit OFFSET @offset`
      )
      .all(params) as FileRow[]

    return { total: total.count, rows }
  }

  updateThumb(id: number, thumbPath: string, w: number, h: number): void {
    this.db
      .prepare('UPDATE files SET thumb_path = ?, thumb_w = ?, thumb_h = ? WHERE id = ?')
      .run(thumbPath, w, h, id)
  }

  deleteByIds(ids: number[]): void {
    if (ids.length === 0) return
    this.db.prepare(`DELETE FROM files WHERE id IN (${placeholders(ids)})`).run(...ids)
  }
}
