import type {
  FileRow,
  Operation,
  OperationItem,
  OperationItemRow,
  OperationRow,
  PhotoFile,
  Scan,
  ScanRow
} from '../../shared/types'

export function mapScan(row: ScanRow): Scan {
  return {
    id: row.id,
    rootDir: row.root_dir,
    startedAt: row.started_at,
    finishedAt: row.finished_at,
    totalFiles: row.total_files,
    jpgCount: row.jpg_count,
    rawCount: row.raw_count,
    status: row.status
  }
}

export function mapFile(row: FileRow): PhotoFile {
  return {
    id: row.id,
    scanId: row.scan_id,
    absPath: row.abs_path,
    dir: row.dir,
    filename: row.filename,
    stem: row.stem,
    ext: row.ext,
    kind: row.kind,
    size: row.size,
    mtime: row.mtime,
    thumbPath: row.thumb_path,
    thumbW: row.thumb_w,
    thumbH: row.thumb_h
  }
}

export function mapOperation(row: OperationRow): Operation {
  return {
    id: row.id,
    scanId: row.scan_id,
    opType: row.op_type,
    performedAt: row.performed_at,
    sourceRoot: row.source_root,
    destDir: row.dest_dir,
    jpgCount: row.jpg_count,
    rawCount: row.raw_count,
    bytesTotal: row.bytes_total,
    status: row.status,
    errorSummary: row.error_summary
  }
}

export function mapOperationItem(row: OperationItemRow): OperationItem {
  return {
    id: row.id,
    operationId: row.operation_id,
    srcPath: row.src_path,
    destPath: row.dest_path,
    kind: row.kind,
    stem: row.stem,
    size: row.size,
    status: row.status,
    errorMsg: row.error_msg
  }
}
