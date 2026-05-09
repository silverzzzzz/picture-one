import type { Database } from 'better-sqlite3'

export const MIGRATIONS: { version: number; up: string }[] = [
  {
    version: 1,
    up: `
      CREATE TABLE IF NOT EXISTS schema_version (
        version INTEGER PRIMARY KEY,
        applied_at INTEGER NOT NULL
      );

      CREATE TABLE IF NOT EXISTS scans (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        root_dir TEXT NOT NULL,
        started_at INTEGER NOT NULL,
        finished_at INTEGER,
        total_files INTEGER NOT NULL DEFAULT 0,
        jpg_count INTEGER NOT NULL DEFAULT 0,
        raw_count INTEGER NOT NULL DEFAULT 0,
        status TEXT NOT NULL DEFAULT 'running'
          CHECK (status IN ('running','completed','failed','cancelled'))
      );

      CREATE INDEX IF NOT EXISTS idx_scans_started ON scans(started_at DESC);

      CREATE TABLE IF NOT EXISTS files (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        scan_id INTEGER NOT NULL,
        abs_path TEXT NOT NULL,
        dir TEXT NOT NULL,
        filename TEXT NOT NULL,
        stem TEXT NOT NULL,
        ext TEXT NOT NULL,
        kind TEXT NOT NULL CHECK (kind IN ('jpg','raw')),
        size INTEGER NOT NULL,
        mtime INTEGER NOT NULL,
        thumb_path TEXT,
        thumb_w INTEGER,
        thumb_h INTEGER,
        created_at INTEGER NOT NULL,
        FOREIGN KEY (scan_id) REFERENCES scans(id) ON DELETE CASCADE
      );

      CREATE INDEX IF NOT EXISTS idx_files_scan_stem ON files(scan_id, stem);
      CREATE INDEX IF NOT EXISTS idx_files_scan_kind ON files(scan_id, kind);
      CREATE INDEX IF NOT EXISTS idx_files_scan_dir ON files(scan_id, dir);
      CREATE UNIQUE INDEX IF NOT EXISTS uq_files_path ON files(abs_path);

      CREATE TABLE IF NOT EXISTS operations (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        scan_id INTEGER,
        op_type TEXT NOT NULL CHECK (op_type IN (
          'delete_trash','delete_permanent','delete_orphan_raw','copy_keep','move'
        )),
        performed_at INTEGER NOT NULL,
        source_root TEXT NOT NULL,
        dest_dir TEXT,
        jpg_count INTEGER NOT NULL DEFAULT 0,
        raw_count INTEGER NOT NULL DEFAULT 0,
        bytes_total INTEGER NOT NULL DEFAULT 0,
        status TEXT NOT NULL DEFAULT 'running'
          CHECK (status IN ('running','completed','partial','failed')),
        error_summary TEXT,
        FOREIGN KEY (scan_id) REFERENCES scans(id) ON DELETE SET NULL
      );

      CREATE INDEX IF NOT EXISTS idx_operations_performed ON operations(performed_at DESC);

      CREATE TABLE IF NOT EXISTS operation_items (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        operation_id INTEGER NOT NULL,
        src_path TEXT NOT NULL,
        dest_path TEXT,
        kind TEXT NOT NULL CHECK (kind IN ('jpg','raw')),
        stem TEXT NOT NULL,
        size INTEGER NOT NULL,
        status TEXT NOT NULL CHECK (status IN ('success','failed','skipped')),
        error_msg TEXT,
        FOREIGN KEY (operation_id) REFERENCES operations(id) ON DELETE CASCADE
      );

      CREATE INDEX IF NOT EXISTS idx_opitems_op ON operation_items(operation_id);
      CREATE INDEX IF NOT EXISTS idx_opitems_stem ON operation_items(stem);

      CREATE TABLE IF NOT EXISTS app_settings (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL
      );
    `
  }
]

export function migrate(db: Database): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS schema_version (
      version INTEGER PRIMARY KEY,
      applied_at INTEGER NOT NULL
    );
  `)

  const current = db.prepare('SELECT MAX(version) AS v FROM schema_version').get() as {
    v: number | null
  }
  const from = current.v ?? 0

  for (const migration of MIGRATIONS) {
    if (migration.version <= from) continue

    db.exec('BEGIN')
    try {
      db.exec(migration.up)
      db.prepare('INSERT INTO schema_version (version, applied_at) VALUES (?, ?)').run(
        migration.version,
        Date.now()
      )
      db.exec('COMMIT')
    } catch (error) {
      db.exec('ROLLBACK')
      throw error
    }
  }
}
