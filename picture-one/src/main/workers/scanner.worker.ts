import { parentPort, workerData } from 'worker_threads'
import { walkPhotoFiles } from '../lib/scanner'

if (parentPort) {
  walkPhotoFiles(workerData.rootDir, {
    onBatch(entries, currentDir) {
      parentPort?.postMessage({ type: 'batch', entries, currentDir })
    }
  })
    .then((total) => parentPort?.postMessage({ type: 'done', total }))
    .catch((error: unknown) =>
      parentPort?.postMessage({
        type: 'error',
        message: error instanceof Error ? error.message : String(error)
      })
    )
}
