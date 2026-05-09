export type FileKind = 'jpg' | 'raw'

export type OpType =
  | 'delete_trash'
  | 'delete_permanent'
  | 'delete_orphan_raw'
  | 'copy_keep'
  | 'move'

export type ScanStatus = 'running' | 'completed' | 'failed' | 'cancelled'
export type OperationStatus = 'running' | 'completed' | 'partial' | 'failed'
export type ItemStatus = 'success' | 'failed' | 'skipped'

export interface ScanRow {
  id: number
  root_dir: string
  started_at: number
  finished_at: number | null
  total_files: number
  jpg_count: number
  raw_count: number
  status: ScanStatus
}

export interface FileRow {
  id: number
  scan_id: number
  abs_path: string
  dir: string
  filename: string
  stem: string
  ext: string
  kind: FileKind
  size: number
  mtime: number
  thumb_path: string | null
  thumb_w: number | null
  thumb_h: number | null
  created_at: number
}

export interface OperationRow {
  id: number
  scan_id: number | null
  op_type: OpType
  performed_at: number
  source_root: string
  dest_dir: string | null
  jpg_count: number
  raw_count: number
  bytes_total: number
  status: OperationStatus
  error_summary: string | null
}

export interface OperationItemRow {
  id: number
  operation_id: number
  src_path: string
  dest_path: string | null
  kind: FileKind
  stem: string
  size: number
  status: ItemStatus
  error_msg: string | null
}

export interface Scan {
  id: number
  rootDir: string
  startedAt: number
  finishedAt: number | null
  totalFiles: number
  jpgCount: number
  rawCount: number
  status: ScanStatus
}

export interface PhotoFile {
  id: number
  scanId: number
  absPath: string
  dir: string
  filename: string
  stem: string
  ext: string
  kind: FileKind
  size: number
  mtime: number
  thumbPath: string | null
  thumbW: number | null
  thumbH: number | null
}

export interface PhotoPair {
  stem: string
  jpg: PhotoFile
  raws: PhotoFile[]
  totalSize: number
}

export interface OrphanRawCandidate {
  absPath: string
  dir: string
  filename: string
  stem: string
  ext: string
  size: number
  mtime: number
}

export interface OrphanRawScanResult {
  rootDir: string
  count: number
  bytesTotal: number
  raws: OrphanRawCandidate[]
}

export interface Operation {
  id: number
  scanId: number | null
  opType: OpType
  performedAt: number
  sourceRoot: string
  destDir: string | null
  jpgCount: number
  rawCount: number
  bytesTotal: number
  status: OperationStatus
  errorSummary: string | null
}

export interface OperationItem {
  id: number
  operationId: number
  srcPath: string
  destPath: string | null
  kind: FileKind
  stem: string
  size: number
  status: ItemStatus
  errorMsg: string | null
}

export interface ScanProgress {
  scanId: number
  scanned: number
  jpgCount: number
  rawCount: number
  currentDir: string
}

export interface OperationProgress {
  operationId: number
  processed: number
  total: number
  currentPath: string
}

export interface ExecuteOperationRequest {
  scanId: number
  selectedJpgIds: number[]
  opType: OpType
  destDir?: string
  includeRaws: boolean
}

export interface ExecuteOperationResult {
  operationId: number
  status: OperationStatus
  jpgProcessed: number
  rawProcessed: number
  failed: number
}

export interface DeleteOrphanRawsRequest {
  rootDir: string
  candidates: OrphanRawCandidate[]
  useTrash: boolean
}

export interface ListPairsRequest {
  scanId: number
  offset: number
  limit: number
  sortBy?: 'mtime' | 'filename' | 'size'
  sortOrder?: 'asc' | 'desc'
  dirFilter?: string
}

export interface ListPairsResponse {
  total: number
  pairs: PhotoPair[]
}

export interface PhotoOrganizerAPI {
  selectFolder(): Promise<string | null>
  selectDestDir(): Promise<string | null>
  startScan(rootDir: string): Promise<{ scanId: number }>
  cancelScan(scanId: number): Promise<void>
  onScanProgress(cb: (p: ScanProgress) => void): () => void
  onScanCompleted(cb: (s: Scan) => void): () => void
  listPairs(req: ListPairsRequest): Promise<ListPairsResponse>
  ensureThumb(fileId: number): Promise<string>
  getOriginalUrl(fileId: number): Promise<string>
  executeOperation(req: ExecuteOperationRequest): Promise<ExecuteOperationResult>
  scanOrphanRaws(rootDir: string): Promise<OrphanRawScanResult>
  deleteOrphanRaws(req: DeleteOrphanRawsRequest): Promise<ExecuteOperationResult>
  onOperationProgress(cb: (p: OperationProgress) => void): () => void
  listOperations(limit: number, offset: number): Promise<Operation[]>
  getOperationDetails(id: number): Promise<{ op: Operation; items: OperationItem[] }>
  getSetting<T = unknown>(key: string): Promise<T | null>
  setSetting(key: string, value: unknown): Promise<void>
}
