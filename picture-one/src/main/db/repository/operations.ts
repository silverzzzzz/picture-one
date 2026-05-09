import type { Database } from 'better-sqlite3'
import type { OperationItemRow, OperationRow, OperationStatus, OpType } from '../../../shared/types'

export interface CreateOperationInput {
  scan_id: number | null
  op_type: OpType
  source_root: string
  dest_dir: string | null
}

export type NewOperationItem = Omit<OperationItemRow, 'id'>

export class OperationRepository {
  constructor(private readonly db: Database) {}

  create(input: CreateOperationInput): number {
    const result = this.db
      .prepare(
        `
        INSERT INTO operations (scan_id, op_type, performed_at, source_root, dest_dir, status)
        VALUES (@scan_id, @op_type, @performed_at, @source_root, @dest_dir, 'running')
      `
      )
      .run({ ...input, performed_at: Date.now() })
    return Number(result.lastInsertRowid)
  }

  finalize(
    id: number,
    status: OperationStatus,
    counts: { jpg: number; raw: number; bytes: number },
    errorSummary: string | null = null
  ): void {
    this.db
      .prepare(
        `
        UPDATE operations
        SET status = ?, jpg_count = ?, raw_count = ?, bytes_total = ?, error_summary = ?
        WHERE id = ?
      `
      )
      .run(status, counts.jpg, counts.raw, counts.bytes, errorSummary, id)
  }

  insertItem(row: NewOperationItem): void {
    this.db
      .prepare(
        `
        INSERT INTO operation_items (
          operation_id, src_path, dest_path, kind, stem, size, status, error_msg
        ) VALUES (
          @operation_id, @src_path, @dest_path, @kind, @stem, @size, @status, @error_msg
        )
      `
      )
      .run(row)
  }

  insertItemsBulk(rows: NewOperationItem[]): void {
    if (rows.length === 0) return
    const insert = this.db.prepare(
      `
      INSERT INTO operation_items (
        operation_id, src_path, dest_path, kind, stem, size, status, error_msg
      ) VALUES (
        @operation_id, @src_path, @dest_path, @kind, @stem, @size, @status, @error_msg
      )
    `
    )
    this.db.transaction((items: NewOperationItem[]) => {
      for (const row of items) insert.run(row)
    })(rows)
  }

  listRecent(limit: number, offset: number): OperationRow[] {
    return this.db
      .prepare('SELECT * FROM operations ORDER BY performed_at DESC LIMIT ? OFFSET ?')
      .all(limit, offset) as OperationRow[]
  }

  findById(id: number): OperationRow | undefined {
    return this.db.prepare('SELECT * FROM operations WHERE id = ?').get(id) as
      | OperationRow
      | undefined
  }

  listItems(operationId: number): OperationItemRow[] {
    return this.db
      .prepare('SELECT * FROM operation_items WHERE operation_id = ? ORDER BY id ASC')
      .all(operationId) as OperationItemRow[]
  }
}
