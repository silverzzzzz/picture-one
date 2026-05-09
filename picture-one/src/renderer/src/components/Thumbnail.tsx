import { useEffect, useState } from 'react'

interface ThumbnailProps {
  fileId: number
  alt: string
}

export function Thumbnail({ fileId, alt }: ThumbnailProps): React.JSX.Element {
  const [state, setState] = useState<{ fileId: number; src: string | null; failed: boolean }>({
    fileId,
    src: null,
    failed: false
  })

  useEffect(() => {
    let cancelled = false
    window.api
      .ensureThumb(fileId)
      .then((url) => {
        if (!cancelled) setState({ fileId, src: url, failed: false })
      })
      .catch(() => {
        if (!cancelled) setState({ fileId, src: null, failed: true })
      })
    return () => {
      cancelled = true
    }
  }, [fileId])

  const src = state.fileId === fileId ? state.src : null
  const failed = state.fileId === fileId ? state.failed : false

  if (failed) {
    return (
      <div className="flex h-full items-center justify-center bg-[#ecebe8] text-xs text-notion-muted">
        No preview
      </div>
    )
  }

  if (!src) {
    return <div className="h-full animate-pulse bg-[#ecebe8]" />
  }

  return (
    <img
      className="h-full w-full object-contain"
      src={src}
      alt={alt}
      draggable={false}
      onError={() => {
        setState((current) =>
          current.fileId === fileId ? { fileId, src: null, failed: true } : current
        )
      }}
    />
  )
}
