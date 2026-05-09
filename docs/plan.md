# Photo Organizer — DBスキーマ & 型定義仕様書

写真整理デスクトップアプリ（Electron / Windows）の設計仕様。
本ドキュメントは **DBスキーマ・型定義・データフロー** に焦点を当てた実装ガイドです。

---

## 1. プロジェクト概要

### 1.1 目的
撮影後のJPG/RAWペアから不要カットを高速に間引くためのデスクトップアプリ。
RAWファイル本体は読み込まず、JPGのプレビューだけで判定 → 選択 → 一括処理する。

### 1.2 主要要件
- 対象フォルダをサブフォルダ含めて再帰スキャン
- JPGをグリッド/シングルビューでプレビュー、複数選択
- 選択JPGと **同名（大文字小文字無視）のRAWファイル** を一緒に処理
- 処理アクションは2択：
  - **A. 現在のフォルダから削除**（ゴミ箱 or 完全削除）
  - **B. 新しいフォルダにコピー/移動**
- SQLiteで履歴を残し、後から確認可能
- Windows ターゲット（macOS/Linux も理論上動く構成）

### 1.3 非機能要件
- 1万ファイル規模でも実用速度（スキャン < 10秒、グリッド表示即時）
- RAWファイルは **絶対に全展開しない**（メタデータのみ参照）
- DOM爆発を避けるため仮想スクロール必須
- 削除操作は履歴とロールバック余地を確保（ゴミ箱優先）

---

## 2. 技術スタック

| 領域 | 採用技術 | バージョン目安 |
|------|----------|---------------|
| ランタイム | Electron | ^32 |
| ビルド | electron-vite + electron-builder | latest |
| 言語 | TypeScript | ^5.5 |
| UI | React | ^18 |
| 状態管理 | Zustand | ^4 |
| 仮想スクロール | @tanstack/react-virtual | ^3 |
| DB | better-sqlite3 | ^11 |
| 画像処理 | sharp (libvips) | ^0.33 |
| パッケージ管理 | pnpm | ^9 |

`electron-vite` を採用し、Main / Preload / Renderer のビルド境界を明確に分ける。Vite設定は `electron.vite.config.ts` に集約する。

**ネイティブモジュール注意**: `better-sqlite3` と `sharp` は electron-builder の `asarUnpack` に追加。Windows向け prebuilt が公開されているのでビルド時の native compile は基本不要。

---

## 3. ディレクトリ構成

```
photo-organizer/
├── electron.vite.config.ts
├── src/
│   ├── main/
│   │   ├── index.ts             # Electronエントリ
│   │   ├── ipc/
│   │   │   ├── scan.ts          # フォルダ走査
│   │   │   ├── thumb.ts         # サムネ生成
│   │   │   ├── operation.ts     # 削除/コピー実行
│   │   │   ├── orphanRaw.ts     # JPG無しRAW検出/削除
│   │   │   └── history.ts       # 履歴取得
│   │   ├── workers/
│   │   │   └── scanner.worker.ts # 再帰walk
│   │   ├── db/
│   │   │   ├── index.ts         # better-sqlite3 init
│   │   │   ├── migrations.ts    # スキーマDDL
│   │   │   └── repository/
│   │   │       ├── files.ts
│   │   │       ├── scans.ts
│   │   │       └── operations.ts
│   │   └── lib/
│   │       ├── pairing.ts       # JPG↔RAW突合
│   │       ├── extensions.ts    # 拡張子定義
│   │       └── paths.ts         # パス正規化
│   ├── preload/
│   │   └── index.ts             # contextBridge公開
│   └── renderer/                # Renderer (React)
│       ├── components/
│       ├── store/
│       ├── hooks/
│       └── App.tsx
├── shared/
│   └── types.ts                 # IPCで共有する型
└── package.json
```

---

## 4. 拡張子定義

```ts
// src/main/lib/extensions.ts

export const JPG_EXTENSIONS = [
  '.jpg', '.jpeg', '.jpe', '.jfif',
] as const;

export const RAW_EXTENSIONS = [
  // Canon
  '.cr2', '.cr3', '.crw',
  // Nikon
  '.nef', '.nrw',
  // Sony
  '.arw', '.srf', '.sr2',
  // Fujifilm
  '.raf',
  // Panasonic
  '.rw2',
  // Olympus
  '.orf',
  // Pentax
  '.pef', '.ptx',
  // Leica
  '.rwl',
  // Phase One
  '.iiq',
  // Sigma
  '.x3f',
  // Hasselblad
  '.3fr', '.fff',
  // Adobe / Generic
  '.dng', '.raw',
] as const;

export type FileKind = 'jpg' | 'raw';

export function classifyExt(ext: string): FileKind | null {
  const e = ext.toLowerCase();
  if ((JPG_EXTENSIONS as readonly string[]).includes(e)) return 'jpg';
  if ((RAW_EXTENSIONS as readonly string[]).includes(e)) return 'raw';
  return null;
}
```

**重要**: 比較は必ず小文字化。Windows のファイルシステムは大小区別しないが、文字列としては保存値そのまま入ってくる。

---

## 5. SQLite スキーマ（完全版）

### 5.1 PRAGMA設定（DB初期化時に必ず実行）

```sql
PRAGMA journal_mode = WAL;       -- 並行読み取り性能↑
PRAGMA synchronous = NORMAL;     -- WAL前提で実用上十分
PRAGMA foreign_keys = ON;        -- FK制約有効化
PRAGMA temp_store = MEMORY;
PRAGMA cache_size = -64000;      -- 64MB
PRAGMA mmap_size = 268435456;    -- 256MB（任意）
```

### 5.2 テーブル定義

#### `schema_version`（マイグレーション管理）

```sql
CREATE TABLE IF NOT EXISTS schema_version (
  version     INTEGER PRIMARY KEY,
  applied_at  INTEGER NOT NULL
);
```

#### `scans`（スキャンセッション）

```sql
CREATE TABLE IF NOT EXISTS scans (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  root_dir      TEXT    NOT NULL,
  started_at    INTEGER NOT NULL,        -- unixtime ms
  finished_at   INTEGER,                 -- 完了時に更新
  total_files   INTEGER NOT NULL DEFAULT 0,
  jpg_count     INTEGER NOT NULL DEFAULT 0,
  raw_count     INTEGER NOT NULL DEFAULT 0,
  status        TEXT    NOT NULL DEFAULT 'running'
                CHECK (status IN ('running','completed','failed','cancelled'))
);

CREATE INDEX IF NOT EXISTS idx_scans_started ON scans(started_at DESC);
```

#### `files`（スキャン結果）

```sql
CREATE TABLE IF NOT EXISTS files (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  scan_id      INTEGER NOT NULL,
  abs_path     TEXT    NOT NULL,         -- フルパス
  dir          TEXT    NOT NULL,         -- 親ディレクトリ
  filename     TEXT    NOT NULL,         -- ファイル名（拡張子含む、原文字列）
  stem         TEXT    NOT NULL,         -- 拡張子なし・小文字（突合キー）
  ext          TEXT    NOT NULL,         -- 拡張子・小文字（'.jpg' 等）
  kind         TEXT    NOT NULL          -- 'jpg' | 'raw'
               CHECK (kind IN ('jpg','raw')),
  size         INTEGER NOT NULL,         -- bytes
  mtime        INTEGER NOT NULL,         -- unixtime ms
  thumb_path   TEXT,                     -- サムネキャッシュパス（NULL=未生成）
  thumb_w      INTEGER,
  thumb_h      INTEGER,
  created_at   INTEGER NOT NULL,
  FOREIGN KEY (scan_id) REFERENCES scans(id) ON DELETE CASCADE
);

-- 突合・検索用
CREATE INDEX IF NOT EXISTS idx_files_scan_stem  ON files(scan_id, stem);
CREATE INDEX IF NOT EXISTS idx_files_scan_kind  ON files(scan_id, kind);
CREATE INDEX IF NOT EXISTS idx_files_scan_dir   ON files(scan_id, dir);
CREATE UNIQUE INDEX IF NOT EXISTS uq_files_path ON files(abs_path);
```

**設計ポイント**:
- `stem` を小文字化して保存しておくのが核。`(scan_id, stem)` のインデックスで JPG↔RAW突合がO(log n)。
- `abs_path` にユニーク制約。同一パスの再登録は `INSERT OR REPLACE` または `ON CONFLICT` で扱う。
- `thumb_path` が NULL の行だけサムネ生成キューに入れる。

#### `operations`（削除/コピーの履歴ヘッダ）

```sql
CREATE TABLE IF NOT EXISTS operations (
  id              INTEGER PRIMARY KEY AUTOINCREMENT,
  scan_id         INTEGER,                  -- どのスキャンに対する操作か（任意）
  op_type         TEXT    NOT NULL
                  CHECK (op_type IN (
                    'delete_trash',         -- ゴミ箱へ
                    'delete_permanent',     -- 完全削除
                    'delete_orphan_raw',    -- JPGが無いRAWのみ削除
                    'copy_keep',            -- コピーのみ（元残す）
                    'move'                  -- コピー＋元削除
                  )),
  performed_at    INTEGER NOT NULL,
  source_root     TEXT    NOT NULL,         -- 操作対象スキャンのrootDir
  dest_dir        TEXT,                     -- copy/move時の出力先
  jpg_count       INTEGER NOT NULL DEFAULT 0,
  raw_count       INTEGER NOT NULL DEFAULT 0,
  bytes_total     INTEGER NOT NULL DEFAULT 0,
  status          TEXT    NOT NULL DEFAULT 'running'
                  CHECK (status IN ('running','completed','partial','failed')),
  error_summary   TEXT,
  FOREIGN KEY (scan_id) REFERENCES scans(id) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS idx_operations_performed ON operations(performed_at DESC);
```

#### `operation_items`（履歴ディテール）

```sql
CREATE TABLE IF NOT EXISTS operation_items (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  operation_id  INTEGER NOT NULL,
  src_path      TEXT    NOT NULL,
  dest_path     TEXT,                       -- copy/move時のみ
  kind          TEXT    NOT NULL CHECK (kind IN ('jpg','raw')),
  stem          TEXT    NOT NULL,
  size          INTEGER NOT NULL,
  status        TEXT    NOT NULL
                CHECK (status IN ('success','failed','skipped')),
  error_msg     TEXT,
  FOREIGN KEY (operation_id) REFERENCES operations(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_opitems_op   ON operation_items(operation_id);
CREATE INDEX IF NOT EXISTS idx_opitems_stem ON operation_items(stem);
```

#### `app_settings`（KV）

```sql
CREATE TABLE IF NOT EXISTS app_settings (
  key   TEXT PRIMARY KEY,
  value TEXT NOT NULL
);
```

利用例: `recent_dirs`（JSON配列）、`thumb_size`、`default_op_type`、`grid_columns` 等。

### 5.3 マイグレーション

```ts
// src/main/db/migrations.ts
export const MIGRATIONS: { version: number; up: string }[] = [
  {
    version: 1,
    up: `
      -- 上記すべてのCREATE TABLE文を順に記述
    `,
  },
  // version 2 以降は追加変更のみ
];

export function migrate(db: Database) {
  db.exec(`CREATE TABLE IF NOT EXISTS schema_version (
    version INTEGER PRIMARY KEY, applied_at INTEGER NOT NULL
  )`);
  const current = db.prepare('SELECT MAX(version) AS v FROM schema_version').get() as { v: number | null };
  const from = current.v ?? 0;
  for (const m of MIGRATIONS) {
    if (m.version <= from) continue;
    db.exec('BEGIN');
    try {
      db.exec(m.up);
      db.prepare('INSERT INTO schema_version (version, applied_at) VALUES (?, ?)').run(m.version, Date.now());
      db.exec('COMMIT');
    } catch (e) {
      db.exec('ROLLBACK');
      throw e;
    }
  }
}
```

### 5.4 DB配置場所

`app.getPath('userData')` 配下:
- DB: `%APPDATA%/photo-organizer/db/app.sqlite3`
- サムネ: `%APPDATA%/photo-organizer/thumbs/<sha1prefix>/<sha1>.webp`

---

## 6. TypeScript 型定義

### 6.1 共通ドメイン型 (`shared/types.ts`)

```ts
// ファイル種別
export type FileKind = 'jpg' | 'raw';

// 操作タイプ
export type OpType =
  | 'delete_trash'
  | 'delete_permanent'
  | 'delete_orphan_raw'
  | 'copy_keep'
  | 'move';

// スキャンステータス
export type ScanStatus = 'running' | 'completed' | 'failed' | 'cancelled';

// 操作ステータス
export type OperationStatus = 'running' | 'completed' | 'partial' | 'failed';

// アイテムステータス
export type ItemStatus = 'success' | 'failed' | 'skipped';
```

### 6.2 DB行型（snake_case、SQLそのまま）

```ts
export interface ScanRow {
  id: number;
  root_dir: string;
  started_at: number;
  finished_at: number | null;
  total_files: number;
  jpg_count: number;
  raw_count: number;
  status: ScanStatus;
}

export interface FileRow {
  id: number;
  scan_id: number;
  abs_path: string;
  dir: string;
  filename: string;
  stem: string;
  ext: string;
  kind: FileKind;
  size: number;
  mtime: number;
  thumb_path: string | null;
  thumb_w: number | null;
  thumb_h: number | null;
  created_at: number;
}

export interface OperationRow {
  id: number;
  scan_id: number | null;
  op_type: OpType;
  performed_at: number;
  source_root: string;
  dest_dir: string | null;
  jpg_count: number;
  raw_count: number;
  bytes_total: number;
  status: OperationStatus;
  error_summary: string | null;
}

export interface OperationItemRow {
  id: number;
  operation_id: number;
  src_path: string;
  dest_path: string | null;
  kind: FileKind;
  stem: string;
  size: number;
  status: ItemStatus;
  error_msg: string | null;
}
```

### 6.3 ドメインモデル（camelCase、Renderer側で扱う）

```ts
export interface Scan {
  id: number;
  rootDir: string;
  startedAt: number;
  finishedAt: number | null;
  totalFiles: number;
  jpgCount: number;
  rawCount: number;
  status: ScanStatus;
}

export interface PhotoFile {
  id: number;
  scanId: number;
  absPath: string;
  dir: string;
  filename: string;
  stem: string;
  ext: string;
  kind: FileKind;
  size: number;
  mtime: number;
  thumbPath: string | null;
  thumbW: number | null;
  thumbH: number | null;
}

// グリッド表示用：JPG+対応RAWをまとめたビューモデル
export interface PhotoPair {
  stem: string;            // 突合キー
  jpg: PhotoFile;          // 必ず存在（グリッドはJPG基準）
  raws: PhotoFile[];       // 同stemのRAW（0個以上、複数フォーマット併存もあり得る）
  totalSize: number;       // jpg.size + raws[].size
}

// JPGが存在しないRAW削除モード用。プレビューは不要なのでRAWのメタデータだけ保持する。
export interface OrphanRawCandidate {
  absPath: string;
  dir: string;
  filename: string;
  stem: string;
  ext: string;
  size: number;
  mtime: number;
}

export interface OrphanRawScanResult {
  rootDir: string;
  count: number;
  bytesTotal: number;
  raws: OrphanRawCandidate[];
}

export interface Operation {
  id: number;
  scanId: number | null;
  opType: OpType;
  performedAt: number;
  sourceRoot: string;
  destDir: string | null;
  jpgCount: number;
  rawCount: number;
  bytesTotal: number;
  status: OperationStatus;
  errorSummary: string | null;
}

export interface OperationItem {
  id: number;
  operationId: number;
  srcPath: string;
  destPath: string | null;
  kind: FileKind;
  stem: string;
  size: number;
  status: ItemStatus;
  errorMsg: string | null;
}
```

DB行 → ドメインモデル変換は専用の `mapper.ts` を1枚用意する。

### 6.4 IPC契約型

```ts
// 進捗通知ペイロード
export interface ScanProgress {
  scanId: number;
  scanned: number;
  jpgCount: number;
  rawCount: number;
  currentDir: string;
}

export interface OperationProgress {
  operationId: number;
  processed: number;
  total: number;
  currentPath: string;
}

// 操作実行のリクエスト
export interface ExecuteOperationRequest {
  scanId: number;
  selectedJpgIds: number[];      // RendererはJPGのIDだけ送る
  opType: OpType;
  destDir?: string;              // copy/move時必須
  includeRaws: boolean;          // ペアRAWを巻き込むか（基本true）
}

export interface ExecuteOperationResult {
  operationId: number;
  status: OperationStatus;
  jpgProcessed: number;
  rawProcessed: number;
  failed: number;
}

// JPGが存在しないRAW削除のリクエスト
export interface DeleteOrphanRawsRequest {
  rootDir: string;
  candidates: OrphanRawCandidate[];
  useTrash: boolean;                // 基本true。falseの場合のみ完全削除。
}

// グリッド表示クエリ
export interface ListPairsRequest {
  scanId: number;
  offset: number;
  limit: number;
  sortBy?: 'mtime' | 'filename' | 'size';
  sortOrder?: 'asc' | 'desc';
  dirFilter?: string;
}

export interface ListPairsResponse {
  total: number;
  pairs: PhotoPair[];
}
```

### 6.5 Preload で公開するAPI型

```ts
// shared/types.ts
export interface PhotoOrganizerAPI {
  // フォルダ選択ダイアログ
  selectFolder(): Promise<string | null>;
  selectDestDir(): Promise<string | null>;

  // スキャン
  startScan(rootDir: string): Promise<{ scanId: number }>;
  cancelScan(scanId: number): Promise<void>;
  onScanProgress(cb: (p: ScanProgress) => void): () => void;
  onScanCompleted(cb: (s: Scan) => void): () => void;

  // ファイル一覧
  listPairs(req: ListPairsRequest): Promise<ListPairsResponse>;

  // サムネ
  ensureThumb(fileId: number): Promise<string>;  // file:// URL を返す
  getOriginalUrl(fileId: number): Promise<string>;

  // 操作実行
  executeOperation(req: ExecuteOperationRequest): Promise<ExecuteOperationResult>;
  scanOrphanRaws(rootDir: string): Promise<OrphanRawScanResult>;
  deleteOrphanRaws(req: DeleteOrphanRawsRequest): Promise<ExecuteOperationResult>;
  onOperationProgress(cb: (p: OperationProgress) => void): () => void;

  // 履歴
  listOperations(limit: number, offset: number): Promise<Operation[]>;
  getOperationDetails(id: number): Promise<{ op: Operation; items: OperationItem[] }>;

  // 設定
  getSetting<T = unknown>(key: string): Promise<T | null>;
  setSetting(key: string, value: unknown): Promise<void>;
}

declare global {
  interface Window {
    api: PhotoOrganizerAPI;
  }
}
```

### 6.6 ストア型（Zustand）

```ts
// src/store/selection.ts
export interface SelectionState {
  selectedJpgIds: Set<number>;
  lastClickedId: number | null;     // Shift範囲選択用

  toggle(id: number): void;
  selectRange(toId: number, allIds: number[]): void;
  selectAll(allIds: number[]): void;
  clear(): void;
  has(id: number): boolean;
  count(): number;
}

// src/store/scan.ts
export interface ScanState {
  currentScan: Scan | null;
  progress: ScanProgress | null;
  isScanning: boolean;

  setScan(s: Scan | null): void;
  setProgress(p: ScanProgress | null): void;
}

// src/store/view.ts
export type ViewMode = 'home' | 'grid' | 'single' | 'orphanRaw' | 'history';

export interface ViewState {
  mode: ViewMode;
  singleViewIndex: number | null;
  gridColumns: number;             // 4-10程度

  setMode(m: ViewMode): void;
  setSingleViewIndex(i: number | null): void;
  setGridColumns(n: number): void;
}
```

---

## 7. データフロー詳細

### 7.0 初期画面

起動直後は作業モードを選ぶランチャー画面を表示する。

1. **フォルダを選んで写真を選択**
   - 従来のJPGプレビュー中心フロー。
   - フォルダ選択後にスキャンし、JPGをグリッド/シングルビューで確認して、選択JPGと同名RAWをまとめて削除・コピー・移動する。
2. **フォルダを選んでRAWを削除（JPG削除済みの場合）**
   - JPGを別ツールや手作業で削除済みのフォルダを掃除するフロー。
   - フォルダ選択後、RAW拡張子のファイルをすべてスキャンし、同名JPGが存在しないRAWだけをピックアップする。
   - RAWプレビューは不要。対象RAWのファイル名一覧、件数、合計容量を表示し、「削除しますか？」の確認後に削除する。

### 7.1 スキャンフロー

```
[Renderer] selectFolder() → ダイアログ
   ↓ rootDir
[Main] startScan(rootDir)
   ↓
   1. scans に行を作成 (status='running') → scanId取得
   2. Worker Thread に rootDir + scanId を渡してwalk開始
   ↓
[Worker] fs.opendir で再帰walk
   - シンボリックリンクスキップ（loop防止）
   - 1ディレクトリごとに classifyExt で振り分け
   - 100件単位でMainにpostMessage
   ↓
[Main]
   - 受け取り次第 INSERT（トランザクションで100件まとめ）
   - ScanProgress を Renderer へ webContents.send
   ↓ 完了
   - scans を status='completed', finished_at, *_count 更新
   - 'scan-completed' 通知
```

**Worker → Main のメッセージ型**:
```ts
type ScannerMessage =
  | { type: 'batch'; entries: ScannedEntry[]; currentDir: string }
  | { type: 'done'; total: number }
  | { type: 'error'; message: string };

interface ScannedEntry {
  absPath: string;
  dir: string;
  filename: string;
  stem: string;
  ext: string;
  kind: FileKind;
  size: number;
  mtime: number;
}
```

### 7.2 ペアリング（JPG↔RAW突合）

スキャン完了後、Renderer向けにペアを返すクエリ：

```sql
-- listPairs の中核。JPGを基準にLEFT JOINでRAWを集約
SELECT
  j.id            AS jpg_id,
  j.abs_path      AS jpg_abs_path,
  j.filename      AS jpg_filename,
  j.stem          AS stem,
  j.size          AS jpg_size,
  j.mtime         AS jpg_mtime,
  j.thumb_path    AS jpg_thumb,
  j.dir           AS dir
FROM files j
WHERE j.scan_id = ? AND j.kind = 'jpg'
ORDER BY j.mtime DESC
LIMIT ? OFFSET ?;

-- 取得したJPG群の stem に対応するRAWを別クエリで一括取得
SELECT id, abs_path, filename, stem, ext, size, mtime
FROM files
WHERE scan_id = ?
  AND kind = 'raw'
  AND stem IN (?, ?, ...);  -- placeholder展開
```

**注意**: JPGを基準にする。RAWしか無い写真はグリッドに出さない（プレビュー手段が無いため）。
オプションで「RAWのみのファイルも一覧表示する」モードを後付けで追加可能。

### 7.3 サムネ生成フロー

```
[Renderer] グリッドの各セルが viewport に入る
   ↓ IntersectionObserver
   ensureThumb(fileId)
   ↓
[Main]
   1. files.thumb_path を確認 → あればそのパスを返す
   2. 無ければ:
      a. sharp(absPath).rotate().resize(256,256,{fit:'inside'}).webp({quality:70}).toFile(...)
      b. files.thumb_path / thumb_w / thumb_h をUPDATE
      c. file:// URL を返す
```

**並列度制御**: サムネ生成は `p-queue` などで concurrency=4〜8 に制限。CPU飽和を防ぐ。

### 7.4 操作実行フロー

```
[Renderer]
   選択中の jpgIds と opType を確定
   ↓ executeOperation()
[Main]
   1. operations に行作成 (status='running')
   2. 選択JPG ID → files テーブルから情報取得
   3. 各JPGの stem で同scan_idのRAWを取得（INクエリ）
   4. 全対象ファイルの配列を構築
   5. 並列度1〜2で順次処理:
      - delete_trash:    shell.trashItem(absPath)
      - delete_permanent: fs.promises.unlink(absPath)
      - copy_keep:       fs.promises.copyFile(src, dest)
      - move:            copyFile → unlink
   6. 各処理ごとに operation_items にINSERT
   7. OperationProgress を逐次送信
   8. 完了後 operations を status更新（全成功=completed/一部失敗=partial/全失敗=failed）
   9. files テーブルから処理済み行を削除（または論理削除フラグ運用）
```

**`shell.trashItem` は Electron 標準** で、Windowsではゴミ箱送りになる。完全削除は `fs.unlink` 直接。

**衝突時の出力先処理（copy/move）**:
- `dest_dir/<元のサブパス>/filename` を基本とする
- 既存ファイルがある場合は `filename (1).jpg` のように連番を付与
- ディレクトリは `fs.mkdir(..., {recursive: true})`

### 7.5 JPG無しRAW削除フロー

```
[Renderer]
   初期画面で「フォルダを選んでRAWを削除」を選択
   ↓ selectFolder()
[Main] scanOrphanRaws(rootDir)
   1. fs.opendir で対象フォルダを再帰walk
   2. classifyExt で JPG / RAW のみ収集
   3. JPGは dir + stem の Set に格納（小文字化、拡張子除去）
   4. RAWは OrphanRawCandidate として保持
   5. raw.dir + raw.stem が jpgKeySet に存在しないRAWだけを抽出
   ↓
[Renderer]
   対象RAWのファイル名一覧、件数、合計容量を表示
   「削除しますか？」確認ダイアログ
   ↓ OK
[Main] deleteOrphanRaws()
   1. 念のため削除直前に各RAWと同名JPGの不存在を再確認
   2. operations に op_type='delete_orphan_raw' で行作成
   3. RAWのみを shell.trashItem(absPath) で削除（既定）
   4. operation_items にRAW単位で結果を記録
   5. OperationProgress を逐次送信
   6. 完了後 operations を status更新
```

**同名JPG判定**:
- 同じディレクトリ内の `stem` 一致を基本とする。サブフォルダを再帰スキャンする場合も、別ディレクトリの同名JPGでは一致扱いにしない。
- 拡張子は `JPG_EXTENSIONS` に含まれるものをJPG扱いする。
- 比較キーは `dir.toLowerCase()` + `stem.toLowerCase()`。拡張子は `ext.toLowerCase()` で分類する。

**安全策**:
- 削除は既定でゴミ箱送り。完全削除は設定で明示的に有効化した場合のみ。
- 確認画面には `filename` だけでなく相対パスも表示し、サブフォルダ配下の同名ファイルを識別できるようにする。
- スキャン結果表示後にJPGが復元/追加される可能性があるため、削除直前に再チェックする。

---

## 8. リポジトリ層インターフェース

```ts
// src/main/db/repository/files.ts
export interface FileRepository {
  insertMany(rows: Omit<FileRow, 'id'|'created_at'>[]): void;
  findById(id: number): FileRow | undefined;
  findByIds(ids: number[]): FileRow[];
  findRawsByStem(scanId: number, stems: string[]): FileRow[];
  listJpgPaged(scanId: number, opts: ListPairsRequest): { total: number; rows: FileRow[] };
  updateThumb(id: number, thumbPath: string, w: number, h: number): void;
  deleteByIds(ids: number[]): void;
}

// src/main/db/repository/scans.ts
export interface ScanRepository {
  create(rootDir: string): number;
  updateStatus(id: number, status: ScanStatus, finishedAt?: number): void;
  updateCounts(id: number, total: number, jpg: number, raw: number): void;
  findById(id: number): ScanRow | undefined;
  listRecent(limit: number): ScanRow[];
}

// src/main/db/repository/operations.ts
export interface OperationRepository {
  create(input: Omit<OperationRow, 'id'|'jpg_count'|'raw_count'|'bytes_total'|'status'|'error_summary'>): number;
  finalize(id: number, status: OperationStatus, counts: { jpg: number; raw: number; bytes: number }, errorSummary?: string): void;
  insertItem(row: Omit<OperationItemRow, 'id'>): void;
  insertItemsBulk(rows: Omit<OperationItemRow, 'id'>[]): void;
  listRecent(limit: number, offset: number): OperationRow[];
  findById(id: number): OperationRow | undefined;
  listItems(operationId: number): OperationItemRow[];
}
```

すべてのバルクINSERTは `db.transaction(...)` でラップする。
better-sqlite3 で1万件INSERTでも数百ms。

---

## 9. パフォーマンス設計

### 9.1 走査
- Worker Thread で blocking I/O を分離
- 100件バッチで Main に送信
- Main 側はバッチ単位でトランザクションINSERT

### 9.2 表示
- `@tanstack/react-virtual` で可視範囲のみレンダリング
- グリッドは1列あたり画像 = 4〜10枚で可変
- 1セル = `<img loading="lazy">` + ensureThumb の遅延呼び出し

### 9.3 サムネ
- 256px WebP・quality 70（1枚10-30KB）
- ディスクキャッシュ（`%APPDATA%/photo-organizer/thumbs/`）
- 生成失敗時は黒画像プレースホルダ

### 9.4 シングルビュー
- オリジナルJPGをそのまま `<img src="file://...">`
- 前後1枚をプリロード（隠し`<img>`）
- ズームは CSS `transform: scale()` のみ（再エンコードしない）

### 9.5 RAWは触らない
- メタデータ（size, mtime）のみ stat で取得
- プレビュー・サムネ生成には一切使わない
- 操作実行時のみファイルシステム操作を行う

### 9.6 SQLite最適化
- 主要クエリのEXPLAIN QUERY PLANを確認、インデックス使用を確認
- `(scan_id, stem)` のcomposite indexが突合クエリの肝

---

## 10. エラーハンドリング方針

| 種別 | 対応 |
|------|------|
| 走査中の権限エラー | 該当ディレクトリをスキップ、ログに記録、走査は継続 |
| サムネ生成失敗 | `thumb_path = NULL` のまま、UIは壊れた画像アイコン表示 |
| 削除失敗（ロック等） | `operation_items.status='failed'`, `error_msg`に記録、他は継続 |
| コピー先容量不足 | 操作開始前に空き容量チェック、不足なら拒否 |
| DB破損 | 起動時 `PRAGMA integrity_check`、失敗時はバックアップ後再作成 |

---

## 11. セキュリティ・パッケージング

- `contextIsolation: true`, `nodeIntegration: false`
- Renderer から fs に直接触らせない。すべて preload 経由のIPC
- file:// URL を渡す際は許可ディレクトリ配下に限定
- electron-builder の `nsis` ターゲットで Windows installer 生成
- ネイティブモジュールは `asarUnpack`:
  ```json
  "asarUnpack": [
    "node_modules/better-sqlite3/**",
    "node_modules/sharp/**",
    "node_modules/@img/**"
  ]
  ```

---

## 12. 実装順（推奨）

1. プロジェクト雛形（electron-vite + TS + React）
2. 初期画面（「写真を選択」「RAWを削除」の2択）
3. **DB層**: マイグレーション + リポジトリ + ユニットテスト
4. **拡張子分類 + ペアリングロジック** + テスト
5. Worker でのフォルダ走査 → DB投入
6. グリッドビュー（仮想スクロール + サムネ遅延生成）
7. 選択UI（クリック/Shift範囲/Ctrl個別）
8. 写真選択フローの操作実行（削除/コピー/移動）+ 履歴記録
9. JPG無しRAW検出/削除フロー + 履歴記録
10. シングルビュー（プリロード付き）
11. 履歴ビュー
12. 設定永続化、ショートカット、UX磨き込み

---

## 13. 主要クエリチートシート

```sql
-- スキャン直後の集計更新
UPDATE scans SET
  total_files = (SELECT COUNT(*) FROM files WHERE scan_id = ?),
  jpg_count   = (SELECT COUNT(*) FROM files WHERE scan_id = ? AND kind = 'jpg'),
  raw_count   = (SELECT COUNT(*) FROM files WHERE scan_id = ? AND kind = 'raw'),
  status      = 'completed',
  finished_at = ?
WHERE id = ?;

-- グリッド向けJPG一覧（mtime降順）
SELECT * FROM files
WHERE scan_id = ? AND kind = 'jpg'
ORDER BY mtime DESC
LIMIT ? OFFSET ?;

-- ペアRAW一括取得（INリスト）
SELECT * FROM files
WHERE scan_id = ? AND kind = 'raw'
  AND stem IN (?, ?, ...);

-- 履歴一覧（新しい順）
SELECT * FROM operations
ORDER BY performed_at DESC
LIMIT ? OFFSET ?;

-- 履歴詳細
SELECT * FROM operation_items
WHERE operation_id = ?
ORDER BY id;

-- 1スキャン分の総容量
SELECT SUM(size) AS bytes FROM files WHERE scan_id = ?;
```

---

## 14. 補足・拡張余地

- **論理削除フラグ**: `files` に `deleted_at` を追加すれば「削除した写真の履歴も `files` で見られる」設計に拡張可能
- **EXIF撮影日時**: `mtime` ではなく EXIF DateTimeOriginal でソートしたい場合は `exifr` で取得して `taken_at` カラム追加
- **重複検出**: ファイルサイズ + mtime + (任意で) ハッシュで重複候補抽出機能
- **タグ付け**: `tags` テーブル + `file_tags` 中間テーブルで後付け可能
- **アンドゥ**: ゴミ箱送り操作のみ「復元」ボタンを履歴ビューに用意（`shell.openPath` でゴミ箱を開くか、Windowsゴミ箱APIを叩く）

---

これで実装着手に必要な情報は揃っています。
次のステップは「マイグレーションSQL + リポジトリ実装 + ペアリングロジックのコード起こし」が一番リターン大きいです。
