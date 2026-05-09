interface HomeProps {
  onPickPhotoFolder: () => void
  onPickRawFolder: () => void
}

export function Home({ onPickPhotoFolder, onPickRawFolder }: HomeProps): React.JSX.Element {
  return (
    <div className="mx-auto flex w-full max-w-5xl flex-1 flex-col justify-center px-10">
      <p className="mb-3 text-sm text-notion-muted">
        撮影後の整理を、JPGプレビュー中心で軽く進める。
      </p>
      <h1 className="mb-8 text-4xl font-semibold tracking-[-0.03em] text-notion-ink">
        写真とRAWをまとめて整理
      </h1>
      <div className="grid gap-4 md:grid-cols-2">
        <button
          className="rounded-xl border border-notion-line bg-notion-paper p-6 text-left shadow-notion transition hover:-translate-y-0.5 hover:bg-white"
          onClick={onPickPhotoFolder}
        >
          <div className="mb-2 text-lg font-semibold">フォルダを選んで写真を選択</div>
          <p className="text-sm leading-6 text-notion-muted">
            JPGをグリッド表示し、選んだ写真と同名RAWを一括で削除・コピー・移動します。
          </p>
        </button>
        <button
          className="rounded-xl border border-notion-line bg-notion-paper p-6 text-left shadow-notion transition hover:-translate-y-0.5 hover:bg-white"
          onClick={onPickRawFolder}
        >
          <div className="mb-2 text-lg font-semibold">フォルダを選んでRAWを削除</div>
          <p className="text-sm leading-6 text-notion-muted">
            JPGが存在しないRAWだけを検出し、確認してからゴミ箱へ移動します。
          </p>
        </button>
      </div>
    </div>
  )
}
