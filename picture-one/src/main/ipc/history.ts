import { ipcMain } from 'electron'
import { getDb } from '../db'
import { mapOperation, mapOperationItem } from '../db/mapper'
import { OperationRepository } from '../db/repository/operations'
import { SettingsRepository } from '../db/repository/settings'

export function registerHistoryIpc(): void {
  ipcMain.handle('history:list-operations', async (_event, limit: number, offset: number) => {
    return new OperationRepository(getDb()).listRecent(limit, offset).map(mapOperation)
  })

  ipcMain.handle('history:get-operation-details', async (_event, id: number) => {
    const repo = new OperationRepository(getDb())
    const op = repo.findById(id)
    if (!op) throw new Error('Operation not found')
    return {
      op: mapOperation(op),
      items: repo.listItems(id).map(mapOperationItem)
    }
  })

  ipcMain.handle('settings:get', async (_event, key: string) => {
    return new SettingsRepository(getDb()).get(key)
  })

  ipcMain.handle('settings:set', async (_event, key: string, value: unknown) => {
    new SettingsRepository(getDb()).set(key, value)
  })
}
