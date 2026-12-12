"use client"

import { useEffect, useId, useRef, useState } from "react"
import {
  CloudUpload,
  Download,
  Eye,
  FileText,
  FileType,
  ImageIcon,
  Paperclip,
  Trash2,
  X,
} from "lucide-react"
import {
  ATTACHMENT_ACCEPT,
  attachmentMime,
  MAX_ATTACHMENTS,
  MAX_ATTACHMENT_BYTES,
  MAX_ATTACHMENT_LABEL,
} from "@/lib/files"
import type { PDFDocumentProxy, RenderTask, PDFDocumentLoadingTask } from "pdfjs-dist"
import styles from "./attachments.module.css"

export type DraftAttachment = { id: string; file: File; label: string }
export type SavedAttachment = { id: string; name: string; mime: string; label: string | null }
type Preview = { name: string; mime: string; label: string; file?: File; url?: string }

function fileSize(size: number) {
  return size < 1024 * 1024
    ? Math.max(1, Math.round(size / 1024)) + " KB"
    : (size / (1024 * 1024)).toFixed(1) + " MB"
}

function useObjectUrl(file?: File) {
  const [url, setUrl] = useState("")
  useEffect(() => {
    if (!file) {
      setUrl("")
      return
    }
    const next = URL.createObjectURL(file)
    setUrl(next)
    return () => URL.revokeObjectURL(next)
  }, [file])
  return url
}

function Thumbnail({ name, mime, file, url }: Preview) {
  const localUrl = useObjectUrl(file)
  const [failed, setFailed] = useState(false)
  const source = file ? localUrl : url
  return (
    <span className={styles.thumbnail}>
      {mime.startsWith("image/") && source && !failed ? (
        <img src={source} alt={name} loading="lazy" onError={() => setFailed(true)} />
      ) : (
        <span className={styles.fileIcon}>
          {mime === "application/pdf" ? (
            <FileType size={27} />
          ) : mime === "text/plain" ? (
            <FileText size={27} />
          ) : mime.startsWith("image/") ? (
            <ImageIcon size={27} />
          ) : (
            <Paperclip size={25} />
          )}
          <span>
            {mime === "application/pdf"
              ? "PDF"
              : mime === "text/plain"
                ? "TEXT"
                : mime.startsWith("image/")
                  ? "IMAGE"
                  : "FILE"}
          </span>
        </span>
      )}
      <span className={styles.previewHint}>
        <Eye size={14} /> Preview
      </span>
    </span>
  )
}

async function readPreview(preview: Preview, signal: AbortSignal) {
  if (preview.file) return new Uint8Array(await preview.file.arrayBuffer())
  const response = await fetch(preview.url!, {
    signal,
    credentials: "same-origin",
    cache: "no-store",
  })
  if (!response.ok) throw new Error("Unable to open this attachment.")
  return new Uint8Array(await response.arrayBuffer())
}

function PdfPage({ document, page }: { document: PDFDocumentProxy; page: number }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const [error, setError] = useState("")
  const [loading, setLoading] = useState(true)
  useEffect(() => {
    let active = true
    let task: RenderTask | undefined
    ;(async () => {
      try {
        const pdfPage = await document.getPage(page)
        if (!active || !canvas.current) return
        const original = pdfPage.getViewport({ scale: 1 })
        const scale = Math.min(2, 1600 / Math.max(original.width, original.height))
        const viewport = pdfPage.getViewport({ scale })
        canvas.current.width = Math.ceil(viewport.width)
        canvas.current.height = Math.ceil(viewport.height)
        task = pdfPage.render({ canvas: canvas.current, viewport })
        await task.promise
        if (active) setLoading(false)
      } catch {
        if (active) {
          setError("Unable to render this page. Download the PDF to open it.")
          setLoading(false)
        }
      }
    })()
    return () => {
      active = false
      task?.cancel()
    }
  }, [document, page])
  return (
    <div className={styles.pdfPage}>
      {loading && <p role="status">Rendering PDF page…</p>}
      {error && <p role="alert">{error}</p>}
      <canvas ref={canvas} aria-label={"PDF page " + page} hidden={loading || !!error} />
    </div>
  )
}

function PdfPreview({ preview }: { preview: Preview }) {
  const [pdf, setPdf] = useState<PDFDocumentProxy | null>(null)
  const [page, setPage] = useState(1)
  const [error, setError] = useState("")
  useEffect(() => {
    const controller = new AbortController()
    let active = true
    let task: PDFDocumentLoadingTask | undefined
    ;(async () => {
      try {
        const [pdfjs, data] = await Promise.all([
          import("pdfjs-dist"),
          readPreview(preview, controller.signal),
        ])
        if (!active) return
        const assets = new URL("/api/pdf-assets/", location.origin).href
        pdfjs.GlobalWorkerOptions.workerSrc = assets + "build/pdf.worker.min.mjs?v=" + pdfjs.version
        task = pdfjs.getDocument({
          data,
          cMapUrl: assets + "cmaps/",
          cMapPacked: true,
          standardFontDataUrl: assets + "standard_fonts/",
          iccUrl: assets + "iccs/",
          wasmUrl: assets + "wasm/",
          maxImageSize: 16_000_000,
        })
        const loaded = await task.promise
        if (active) setPdf(loaded)
      } catch {
        if (active)
          setError(
            "PDF preview unavailable. The file may be damaged or password-protected. Download it to open it.",
          )
      }
    })()
    return () => {
      active = false
      controller.abort()
      void task?.destroy().catch(() => {})
    }
  }, [preview.file, preview.url])
  if (error)
    return (
      <p className={styles.viewerStatus} role="alert">
        {error}
      </p>
    )
  if (!pdf)
    return (
      <p className={styles.viewerStatus} role="status">
        Loading PDF…
      </p>
    )
  return (
    <div className={styles.pdfViewer}>
      <div className={styles.pdfControls}>
        <button
          type="button"
          className="btn light small"
          disabled={page <= 1}
          onClick={() => setPage((p) => p - 1)}
        >
          Previous
        </button>
        <span>
          Page {page} of {pdf.numPages}
        </span>
        <button
          type="button"
          className="btn light small"
          disabled={page >= pdf.numPages}
          onClick={() => setPage((p) => p + 1)}
        >
          Next
        </button>
      </div>
      <PdfPage key={page} document={pdf} page={page} />
    </div>
  )
}

function TextPreview({ preview }: { preview: Preview }) {
  const [text, setText] = useState<string | null>(null)
  const [error, setError] = useState("")
  useEffect(() => {
    const controller = new AbortController()
    readPreview(preview, controller.signal)
      .then((data) => {
        if (!controller.signal.aborted) setText(new TextDecoder().decode(data))
      })
      .catch(() => {
        if (!controller.signal.aborted)
          setError("Unable to preview this text file. Download it to open it.")
      })
    return () => controller.abort()
  }, [preview.file, preview.url])
  if (error)
    return (
      <p className={styles.viewerStatus} role="alert">
        {error}
      </p>
    )
  if (text === null)
    return (
      <p className={styles.viewerStatus} role="status">
        Loading text…
      </p>
    )
  return (
    <div className={styles.textViewer}>
      {text.length > 500000 && (
        <p>Showing the first 500,000 characters. Download for the complete file.</p>
      )}
      <pre>{text.slice(0, 500000)}</pre>
    </div>
  )
}

function Lightbox({
  preview,
  close,
  onLabelChange,
}: {
  preview: Preview
  close: () => void
  onLabelChange?: (label: string) => void
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const titleId = useId()
  const localUrl = useObjectUrl(preview.file)
  const [imageError, setImageError] = useState(false)
  const source = preview.file ? localUrl : preview.url
  useEffect(() => {
    const element = dialog.current
    if (element && !element.open) element.showModal()
    return () => {
      if (element?.open) element.close()
    }
  }, [])
  return (
    <dialog
      className={styles.lightbox}
      ref={dialog}
      aria-labelledby={titleId}
      onCancel={(e) => {
        e.preventDefault()
        close()
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) close()
      }}
    >
      <div className={styles.lightboxInner}>
        <header className={styles.lightboxHead}>
          <div className={styles.lightboxTitle}>
            <h2 id={titleId}>{preview.label || preview.name}</h2>
            {preview.label && <small>{preview.name}</small>}
          </div>
          <div className={styles.lightboxActions}>
            {source && (
              <a className="btn light small" href={source} download={preview.name}>
                <Download size={16} /> Download
              </a>
            )}
            <button
              type="button"
              className={styles.iconButton}
              aria-label="Close preview"
              onClick={close}
              autoFocus
            >
              <X size={21} />
            </button>
          </div>
        </header>
        {onLabelChange && (
          <label className={styles.modalLabel}>
            Label (optional)
            <input
              aria-label="Preview label"
              placeholder="e.g. Error screenshot"
              maxLength={MAX_ATTACHMENT_LABEL}
              value={preview.label}
              onChange={(e) => onLabelChange(e.target.value)}
            />
          </label>
        )}
        <div className={styles.viewer}>
          {preview.mime.startsWith("image/") ? (
            imageError ? (
              <p className={styles.viewerStatus} role="alert">
                Unable to display the image. Download it to open it.
              </p>
            ) : source ? (
              <img
                className={styles.fullImage}
                src={source}
                alt={preview.label || preview.name}
                onError={() => setImageError(true)}
              />
            ) : (
              <p role="status">Loading image…</p>
            )
          ) : preview.mime === "application/pdf" ? (
            <PdfPreview preview={preview} />
          ) : preview.mime === "text/plain" ? (
            <TextPreview preview={preview} />
          ) : (
            <p className={styles.viewerStatus}>
              Preview unavailable for this file type. Use Download.
            </p>
          )}
        </div>
      </div>
    </dialog>
  )
}

export function AttachmentUpload({
  files,
  setFiles,
  small = false,
}: {
  files: DraftAttachment[]
  setFiles: (files: DraftAttachment[]) => void
  small?: boolean
}) {
  const [error, setError] = useState("")
  const [active, setActive] = useState<string | null>(null)
  const count = files.length,
    size = files.reduce((n, f) => n + f.file.size, 0)
  const selected = files.find((f) => f.id === active)
  function add(incoming: File[]) {
    setError("")
    if (!incoming.length) return
    if (
      count + incoming.length > MAX_ATTACHMENTS ||
      size + incoming.reduce((n, f) => n + f.size, 0) > MAX_ATTACHMENT_BYTES
    ) {
      setError("Choose up to three files totalling 4 MB or less.")
      return
    }
    if (incoming.some((f) => !attachmentMime(f.name) || !f.size || f.name.length > 150)) {
      setError(
        "Choose a non-empty PNG, JPG, PDF or UTF-8 text file with a filename under 150 characters.",
      )
      return
    }
    setFiles([...files, ...incoming.map((file) => ({ id: crypto.randomUUID(), file, label: "" }))])
  }
  return (
    <div className={small ? styles.smallUpload : styles.uploadArea}>
      <label
        className={styles.dropZone}
        onDragOver={(e) => {
          e.preventDefault()
          e.dataTransfer.dropEffect = "copy"
        }}
        onDrop={(e) => {
          e.preventDefault()
          if (!e.currentTarget.closest("fieldset:disabled")) add(Array.from(e.dataTransfer.files))
        }}
      >
        {small ? <Paperclip size={18} /> : <CloudUpload size={22} />}
        <span>{small ? "Attach file" : "Drop files here or browse"}</span>
        <input
          aria-label="Attachments"
          name="files"
          type="file"
          multiple
          accept={ATTACHMENT_ACCEPT}
          onChange={(e) => {
            add(Array.from(e.currentTarget.files || []))
            e.currentTarget.value = ""
          }}
        />
      </label>
      {count > 0 && (
        <div className={styles.summary}>
          {count} of {MAX_ATTACHMENTS} files · {fileSize(size)} of 4 MB
        </div>
      )}
      {error && (
        <p className={styles.uploadError} role="alert">
          {error}
        </p>
      )}
      {count > 0 && (
        <div className={styles.cards}>
          {files.map((draft) => {
            const preview = {
              name: draft.file.name,
              mime: attachmentMime(draft.file.name)!,
              file: draft.file,
              label: draft.label,
            }
            return (
              <div className={styles.card} key={draft.id}>
                <button
                  type="button"
                  className={styles.thumbButton}
                  aria-label={"Preview " + draft.file.name}
                  onClick={() => setActive(draft.id)}
                >
                  <Thumbnail {...preview} />
                </button>
                <div className={styles.cardBody}>
                  <div className={styles.filename} title={draft.file.name}>
                    {draft.file.name}
                  </div>
                  <small>{fileSize(draft.file.size)}</small>
                  <label className={styles.labelField}>
                    Label (optional)
                    <input
                      aria-label={"Label for " + draft.file.name}
                      placeholder="e.g. Error screenshot"
                      maxLength={MAX_ATTACHMENT_LABEL}
                      value={draft.label}
                      onChange={(e) =>
                        setFiles(
                          files.map((f) =>
                            f.id === draft.id ? { ...f, label: e.target.value } : f,
                          ),
                        )
                      }
                    />
                  </label>
                </div>
                <button
                  type="button"
                  className={styles.remove}
                  aria-label={"Remove " + draft.file.name}
                  title="Remove attachment"
                  onClick={() => {
                    setFiles(files.filter((f) => f.id !== draft.id))
                    setError("")
                  }}
                >
                  <Trash2 size={18} />
                </button>
              </div>
            )
          })}
        </div>
      )}
      {selected && (
        <Lightbox
          key={selected.id}
          preview={{
            name: selected.file.name,
            mime: attachmentMime(selected.file.name)!,
            label: selected.label,
            file: selected.file,
          }}
          close={() => setActive(null)}
          onLabelChange={(label) =>
            setFiles(files.map((f) => (f.id === selected.id ? { ...f, label } : f)))
          }
        />
      )}
    </div>
  )
}

export function SavedAttachments({ files }: { files: SavedAttachment[] }) {
  const [active, setActive] = useState<string | null>(null)
  const selected = files.find((f) => f.id === active)
  const previewFor = (file: SavedAttachment): Preview => ({
    name: file.name,
    mime: file.mime,
    label: file.label || "",
    url: "/api/files/" + encodeURIComponent(file.id),
  })
  if (!files.length) return null
  return (
    <div className={styles.cards}>
      {files.map((file) => {
        const preview = previewFor(file)
        return (
          <div className={styles.card} key={file.id}>
            <button
              className={styles.thumbButton}
              type="button"
              aria-label={"Preview " + file.name}
              onClick={() => setActive(file.id)}
            >
              <Thumbnail {...preview} />
            </button>
            <div className={styles.cardBody}>
              <button
                type="button"
                className={styles.nameButton}
                title={file.label || file.name}
                onClick={() => setActive(file.id)}
              >
                {file.label || file.name}
              </button>
              {file.label && (
                <small className={styles.filename} title={file.name}>
                  {file.name}
                </small>
              )}
              <a
                className={styles.download}
                href={preview.url}
                download={file.name}
                aria-label={"Download " + file.name}
              >
                <Download size={15} /> Download
              </a>
            </div>
          </div>
        )
      })}
      {selected && (
        <Lightbox key={selected.id} preview={previewFor(selected)} close={() => setActive(null)} />
      )}
    </div>
  )
}
