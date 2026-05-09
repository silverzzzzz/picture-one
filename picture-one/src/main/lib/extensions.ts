import type { FileKind } from '../../shared/types'

export const JPG_EXTENSIONS = ['.jpg', '.jpeg', '.jpe', '.jfif'] as const

export const RAW_EXTENSIONS = [
  '.cr2',
  '.cr3',
  '.crw',
  '.nef',
  '.nrw',
  '.arw',
  '.srf',
  '.sr2',
  '.raf',
  '.rw2',
  '.orf',
  '.pef',
  '.ptx',
  '.rwl',
  '.iiq',
  '.x3f',
  '.3fr',
  '.fff',
  '.dng',
  '.raw'
] as const

export function classifyExt(ext: string): FileKind | null {
  const normalized = ext.toLowerCase()
  if ((JPG_EXTENSIONS as readonly string[]).includes(normalized)) return 'jpg'
  if ((RAW_EXTENSIONS as readonly string[]).includes(normalized)) return 'raw'
  return null
}

export function isJpgExt(ext: string): boolean {
  return classifyExt(ext) === 'jpg'
}
