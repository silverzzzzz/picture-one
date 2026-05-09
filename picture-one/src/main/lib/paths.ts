import { existsSync } from 'fs'
import { mkdir } from 'fs/promises'
import { basename, dirname, extname, join, relative } from 'path'

export const localFileProtocol = 'picture-one-file'

export function normalizeStem(filename: string): string {
  const ext = extname(filename)
  return basename(filename, ext).toLowerCase()
}

export function normalizeExt(filename: string): string {
  return extname(filename).toLowerCase()
}

export function dirStemKey(dir: string, stem: string): string {
  return `${dir.toLowerCase()}::${stem.toLowerCase()}`
}

export function toFileUrl(absPath: string): string {
  const encodedPath = Buffer.from(absPath, 'utf8').toString('base64url')
  return `${localFileProtocol}://file/${encodedPath}`
}

export function fromFileUrl(url: string): string {
  const parsed = new URL(url)
  if (parsed.protocol !== `${localFileProtocol}:`) throw new Error('Unsupported file protocol')

  const encodedPath = parsed.pathname.slice(1)
  if (!encodedPath) throw new Error('Missing file path')

  return Buffer.from(encodedPath, 'base64url').toString('utf8')
}

export function relativeDestPath(sourceRoot: string, destRoot: string, sourcePath: string): string {
  const rel = relative(sourceRoot, sourcePath)
  return join(destRoot, rel.startsWith('..') ? basename(sourcePath) : rel)
}

export async function ensureParentDir(filePath: string): Promise<void> {
  await mkdir(dirname(filePath), { recursive: true })
}

export function uniquePath(targetPath: string): string {
  if (!existsSync(targetPath)) return targetPath

  const dir = dirname(targetPath)
  const ext = extname(targetPath)
  const base = basename(targetPath, ext)
  let index = 1

  while (true) {
    const candidate = join(dir, `${base} (${index})${ext}`)
    if (!existsSync(candidate)) return candidate
    index += 1
  }
}
