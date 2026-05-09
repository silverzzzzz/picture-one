import { ipcMain } from 'electron'
import { createHash } from 'crypto'
import { existsSync } from 'fs'
import { mkdir } from 'fs/promises'
import { dirname, join } from 'path'
import sharp from 'sharp'
import { getDb, getThumbRoot } from '../db'
import { FileRepository } from '../db/repository/files'
import { toFileUrl } from '../lib/paths'

const queue: Promise<unknown>[] = []
const maxConcurrency = 4

async function withThumbSlot<T>(task: () => Promise<T>): Promise<T> {
  while (queue.length >= maxConcurrency) await Promise.race(queue).catch(() => undefined)
  const promise = task()
  queue.push(promise)
  try {
    return await promise
  } finally {
    const index = queue.indexOf(promise)
    if (index >= 0) queue.splice(index, 1)
  }
}

export function registerThumbIpc(): void {
  ipcMain.handle('thumb:ensure', async (_event, fileId: number) => {
    return withThumbSlot(async () => {
      const files = new FileRepository(getDb())
      const file = files.findById(fileId)
      if (!file) throw new Error('File not found')
      if (file.kind !== 'jpg') throw new Error('Thumbnails can only be generated for JPG files')
      if (file.thumb_path && existsSync(file.thumb_path)) return toFileUrl(file.thumb_path)

      const hash = createHash('sha1')
        .update(`${file.abs_path}:${file.mtime}:${file.size}`)
        .digest('hex')
      const thumbPath = join(getThumbRoot(), hash.slice(0, 2), `${hash}.webp`)
      await mkdir(dirname(thumbPath), { recursive: true })

      const meta = await sharp(file.abs_path)
        .rotate()
        .resize(256, 256, { fit: 'inside', withoutEnlargement: true })
        .webp({ quality: 70 })
        .toFile(thumbPath)

      files.updateThumb(file.id, thumbPath, meta.width ?? 0, meta.height ?? 0)
      return toFileUrl(thumbPath)
    })
  })

  ipcMain.handle('thumb:original-url', async (_event, fileId: number) => {
    const file = new FileRepository(getDb()).findById(fileId)
    if (!file) throw new Error('File not found')
    return toFileUrl(file.abs_path)
  })
}
