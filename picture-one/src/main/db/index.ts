import { app } from 'electron'
import Database from 'better-sqlite3'
import { mkdirSync } from 'fs'
import { join } from 'path'
import { migrate } from './migrations'

let db: Database.Database | null = null

function getDatabasePath(): string {
  const dir = join(app.getPath('userData'), 'db')
  mkdirSync(dir, { recursive: true })
  return join(dir, 'app.sqlite3')
}

export function getDb(): Database.Database {
  if (db) return db

  db = new Database(getDatabasePath())
  db.pragma('journal_mode = WAL')
  db.pragma('synchronous = NORMAL')
  db.pragma('foreign_keys = ON')
  db.pragma('temp_store = MEMORY')
  db.pragma('cache_size = -64000')
  db.pragma('mmap_size = 268435456')

  const integrity = db.prepare('PRAGMA integrity_check').get() as { integrity_check: string }
  if (integrity.integrity_check !== 'ok') {
    throw new Error(`SQLite integrity check failed: ${integrity.integrity_check}`)
  }

  migrate(db)
  return db
}

export function closeDb(): void {
  db?.close()
  db = null
}

export function getThumbRoot(): string {
  const dir = join(app.getPath('userData'), 'thumbs')
  mkdirSync(dir, { recursive: true })
  return dir
}
