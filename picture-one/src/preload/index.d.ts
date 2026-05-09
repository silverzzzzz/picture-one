import { ElectronAPI } from '@electron-toolkit/preload'
import type { PhotoOrganizerAPI } from '../shared/types'

declare global {
  interface Window {
    electron: ElectronAPI
    api: PhotoOrganizerAPI
  }
}
