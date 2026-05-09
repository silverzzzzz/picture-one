import { contextBridge, ipcRenderer } from 'electron'
import { electronAPI } from '@electron-toolkit/preload'
import type {
  DeleteOrphanRawsRequest,
  ExecuteOperationRequest,
  ListPairsRequest,
  OperationProgress,
  PhotoOrganizerAPI,
  Scan,
  ScanProgress
} from '../shared/types'

// Custom APIs for renderer
const api: PhotoOrganizerAPI = {
  selectFolder: () => ipcRenderer.invoke('dialog:select-folder'),
  selectDestDir: () => ipcRenderer.invoke('dialog:select-dest-dir'),
  startScan: (rootDir) => ipcRenderer.invoke('scan:start', rootDir),
  cancelScan: (scanId) => ipcRenderer.invoke('scan:cancel', scanId),
  onScanProgress: (cb: (p: ScanProgress) => void) => {
    const listener = (_event: Electron.IpcRendererEvent, payload: ScanProgress): void => cb(payload)
    ipcRenderer.on('scan:progress', listener)
    return () => ipcRenderer.removeListener('scan:progress', listener)
  },
  onScanCompleted: (cb: (s: Scan) => void) => {
    const listener = (_event: Electron.IpcRendererEvent, payload: Scan): void => cb(payload)
    ipcRenderer.on('scan:completed', listener)
    return () => ipcRenderer.removeListener('scan:completed', listener)
  },
  listPairs: (req: ListPairsRequest) => ipcRenderer.invoke('files:list-pairs', req),
  ensureThumb: (fileId) => ipcRenderer.invoke('thumb:ensure', fileId),
  getOriginalUrl: (fileId) => ipcRenderer.invoke('thumb:original-url', fileId),
  executeOperation: (req: ExecuteOperationRequest) => ipcRenderer.invoke('operation:execute', req),
  scanOrphanRaws: (rootDir) => ipcRenderer.invoke('orphan:scan', rootDir),
  deleteOrphanRaws: (req: DeleteOrphanRawsRequest) => ipcRenderer.invoke('orphan:delete', req),
  onOperationProgress: (cb: (p: OperationProgress) => void) => {
    const listener = (_event: Electron.IpcRendererEvent, payload: OperationProgress): void =>
      cb(payload)
    ipcRenderer.on('operation:progress', listener)
    return () => ipcRenderer.removeListener('operation:progress', listener)
  },
  listOperations: (limit, offset) => ipcRenderer.invoke('history:list-operations', limit, offset),
  getOperationDetails: (id) => ipcRenderer.invoke('history:get-operation-details', id),
  getSetting: (key) => ipcRenderer.invoke('settings:get', key),
  setSetting: (key, value) => ipcRenderer.invoke('settings:set', key, value)
}

// Use `contextBridge` APIs to expose Electron APIs to
// renderer only if context isolation is enabled, otherwise
// just add to the DOM global.
if (process.contextIsolated) {
  try {
    contextBridge.exposeInMainWorld('electron', electronAPI)
    contextBridge.exposeInMainWorld('api', api)
  } catch (error) {
    console.error(error)
  }
} else {
  // @ts-ignore (define in dts)
  window.electron = electronAPI
  // @ts-ignore (define in dts)
  window.api = api
}
