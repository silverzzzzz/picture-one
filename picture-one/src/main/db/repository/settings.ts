import type { Database } from 'better-sqlite3'

export class SettingsRepository {
  constructor(private readonly db: Database) {}

  get<T = unknown>(key: string): T | null {
    const row = this.db.prepare('SELECT value FROM app_settings WHERE key = ?').get(key) as
      | { value: string }
      | undefined
    if (!row) return null

    try {
      return JSON.parse(row.value) as T
    } catch {
      return null
    }
  }

  set(key: string, value: unknown): void {
    this.db
      .prepare(
        `
        INSERT INTO app_settings (key, value)
        VALUES (?, ?)
        ON CONFLICT(key) DO UPDATE SET value = excluded.value
      `
      )
      .run(key, JSON.stringify(value))
  }
}
