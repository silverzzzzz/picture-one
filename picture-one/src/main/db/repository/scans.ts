import type { Database } from 'better-sqlite3'
import type { ScanRow, ScanStatus } from '../../../shared/types'

export class ScanRepository {
  constructor(private readonly db: Database) {}

  create(rootDir: string): number {
    const result = this.db
      .prepare('INSERT INTO scans (root_dir, started_at, status) VALUES (?, ?, ?)')
      .run(rootDir, Date.now(), 'running')
    return Number(result.lastInsertRowid)
  }

  updateStatus(id: number, status: ScanStatus, finishedAt: number | null = null): void {
    this.db
      .prepare('UPDATE scans SET status = ?, finished_at = COALESCE(?, finished_at) WHERE id = ?')
      .run(status, finishedAt, id)
  }

  updateCounts(id: number, total: number, jpg: number, raw: number): void {
    this.db
      .prepare('UPDATE scans SET total_files = ?, jpg_count = ?, raw_count = ? WHERE id = ?')
      .run(total, jpg, raw, id)
  }

  completeFromFiles(id: number): ScanRow | undefined {
    this.db
      .prepare(
        `
        UPDATE scans SET
          total_files = (SELECT COUNT(*) FROM files WHERE scan_id = @id),
          jpg_count = (SELECT COUNT(*) FROM files WHERE scan_id = @id AND kind = 'jpg'),
          raw_count = (SELECT COUNT(*) FROM files WHERE scan_id = @id AND kind = 'raw'),
          status = 'completed',
          finished_at = @finishedAt
        WHERE id = @id
      `
      )
      .run({ id, finishedAt: Date.now() })
    return this.findById(id)
  }

  findById(id: number): ScanRow | undefined {
    return this.db.prepare('SELECT * FROM scans WHERE id = ?').get(id) as ScanRow | undefined
  }

  listRecent(limit: number): ScanRow[] {
    return this.db
      .prepare('SELECT * FROM scans ORDER BY started_at DESC LIMIT ?')
      .all(limit) as ScanRow[]
  }
}
