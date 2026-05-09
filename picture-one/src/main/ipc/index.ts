import type { BrowserWindow } from 'electron'
import { registerHistoryIpc } from './history'
import { registerOperationIpc } from './operation'
import { registerOrphanRawIpc } from './orphanRaw'
import { registerScanIpc } from './scan'
import { registerThumbIpc } from './thumb'

export function registerPhotoOrganizerIpc(window: BrowserWindow): void {
  registerScanIpc(window)
  registerThumbIpc()
  registerOperationIpc(window)
  registerOrphanRawIpc(window)
  registerHistoryIpc()
}
