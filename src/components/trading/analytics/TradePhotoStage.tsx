"use client";

import type { ReactNode } from "react";

type StageProps = {
  market: string;
  imgIds: string[];
  urls: Record<string, string>;
  photoIdx: number;
  onSelectPhoto: (idx: number) => void;
  uploading: boolean;
  dragOver: boolean;
  onDragOverChange: (v: boolean) => void;
  onAddPhotos: (files: FileList) => void;
  onRemovePhoto: (id: string) => void;
  onOpenLightbox: () => void;
  footer?: ReactNode;
};

/** Right-hand TradeZella chart stage: big image canvas, prev/next arrows, drag-drop upload, thumbnails, and footer slot. */
export function TradePhotoStage({
  market,
  imgIds,
  urls,
  photoIdx,
  onSelectPhoto,
  uploading,
  dragOver,
  onDragOverChange,
  onAddPhotos,
  onRemovePhoto,
  onOpenLightbox,
  footer,
}: StageProps) {
  const activeImgId = imgIds[photoIdx] ?? null;
  const activeImgUrl = activeImgId ? urls[activeImgId] : undefined;

  return (
    <section
      className={`glass flex min-h-[460px] flex-col overflow-hidden rounded-[26px] p-3.5 sm:min-h-[560px] lg:min-h-[660px] ${
        dragOver ? "ring-2 ring-[var(--rose)]" : ""
      }`}
      onDragOver={(e) => {
        e.preventDefault();
        onDragOverChange(true);
      }}
      onDragLeave={() => onDragOverChange(false)}
      onDrop={(e) => {
        e.preventDefault();
        onDragOverChange(false);
        if (e.dataTransfer.files?.length) onAddPhotos(e.dataTransfer.files);
      }}
    >
      <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2 px-1">
        <div className="flex items-center gap-2">
          {imgIds.length > 0 ? (
            <span className="rounded-full px-3 py-1 text-xs font-semibold tabular-nums text-muted" style={{ background: "var(--surface-2)" }}>
              Chart {photoIdx + 1} of {imgIds.length}
            </span>
          ) : (
            <span className="text-sm font-semibold text-muted">Chart Screenshots</span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {imgIds.length > 1 && (
            <>
              <button
                type="button"
                className="btn btn-sm"
                aria-label="Previous picture"
                onClick={() => onSelectPhoto((photoIdx - 1 + imgIds.length) % imgIds.length)}
              >
                ‹ Prev
              </button>
              <button
                type="button"
                className="btn btn-sm"
                aria-label="Next picture"
                onClick={() => onSelectPhoto((photoIdx + 1) % imgIds.length)}
              >
                Next ›
              </button>
            </>
          )}
          {activeImgUrl && (
            <button type="button" className="btn btn-sm" onClick={onOpenLightbox}>
              Expand
            </button>
          )}
          <label className="btn btn-sage btn-sm cursor-pointer">
            {uploading ? "Uploading…" : "+ Photo"}
            <input
              type="file"
              accept="image/*"
              multiple
              className="sr-only"
              disabled={uploading}
              onChange={(e) => {
                if (e.target.files) onAddPhotos(e.target.files);
                e.target.value = "";
              }}
            />
          </label>
          {activeImgId && (
            <button type="button" className="btn btn-sm btn-danger" disabled={uploading} onClick={() => onRemovePhoto(activeImgId)}>
              Remove
            </button>
          )}
        </div>
      </div>

      <div className="relative flex flex-1 items-center justify-center overflow-hidden rounded-[22px] border border-line bg-black/5 dark:bg-black/35">
        {activeImgUrl ? (
          <>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={activeImgUrl}
              alt={`${market || "Trade"} screenshot ${photoIdx + 1} of ${imgIds.length}`}
              onClick={onOpenLightbox}
              className="max-h-[70vh] w-full cursor-zoom-in object-contain"
            />
            {imgIds.length > 1 && (
              <>
                <button
                  type="button"
                  aria-label="Previous picture"
                  onClick={() => onSelectPhoto((photoIdx - 1 + imgIds.length) % imgIds.length)}
                  className="absolute top-1/2 left-3 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full border border-white/25 bg-black/50 text-xl text-white backdrop-blur-md transition hover:scale-105 hover:bg-black/75"
                >
                  ‹
                </button>
                <button
                  type="button"
                  aria-label="Next picture"
                  onClick={() => onSelectPhoto((photoIdx + 1) % imgIds.length)}
                  className="absolute top-1/2 right-3 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full border border-white/25 bg-black/50 text-xl text-white backdrop-blur-md transition hover:scale-105 hover:bg-black/75"
                >
                  ›
                </button>
              </>
            )}
          </>
        ) : imgIds.length > 0 ? (
          <p className="p-8 text-sm text-muted">Loading screenshot…</p>
        ) : (
          <label className="flex h-full w-full cursor-pointer flex-col items-center justify-center gap-3 p-10 text-center transition hover:bg-black/5">
            <div
              className="flex h-16 w-16 items-center justify-center rounded-[20px] border border-line text-2xl shadow-sm"
              style={{ background: "var(--surface)" }}
            >
              ✦
            </div>
            <p className="font-display text-xl">Drop your chart screenshot here</p>
            <span className="btn btn-sage btn-sm">{uploading ? "Uploading…" : "Choose image(s)"}</span>
            <input
              type="file"
              accept="image/*"
              multiple
              className="sr-only"
              disabled={uploading}
              onChange={(e) => {
                if (e.target.files) onAddPhotos(e.target.files);
                e.target.value = "";
              }}
            />
          </label>
        )}
      </div>

      {imgIds.length > 1 && (
        <div className="mt-2.5 flex items-center gap-2 overflow-x-auto pb-0.5">
          {imgIds.map((id, i) => (
            <button
              key={id}
              type="button"
              onClick={() => onSelectPhoto(i)}
              aria-label={`View screenshot ${i + 1}`}
              className={`relative h-14 w-22 shrink-0 overflow-hidden rounded-xl border-2 transition ${
                i === photoIdx ? "border-[var(--rose)] shadow-sm" : "border-transparent opacity-65 hover:opacity-100"
              }`}
            >
              {urls[id] && (
                /* eslint-disable-next-line @next/next/no-img-element */
                <img src={urls[id]} alt={`Thumbnail ${i + 1}`} loading="lazy" className="h-full w-full object-cover" />
              )}
              <span className="absolute right-1 bottom-1 rounded-full bg-black/65 px-1.5 py-0.5 text-[10px] font-semibold text-white">
                {i + 1}
              </span>
            </button>
          ))}
        </div>
      )}

      {footer}
    </section>
  );
}

/** Fullscreen lightbox overlay for inspecting chart screenshots. */
export function TradePhotoLightbox({
  market,
  imgUrl,
  photoIdx,
  total,
  onSelectPhoto,
  onClose,
}: {
  market: string;
  imgUrl: string;
  photoIdx: number;
  total: number;
  onSelectPhoto: (idx: number) => void;
  onClose: () => void;
}) {
  return (
    <div
      className="fixed inset-0 z-50 flex flex-col bg-black/90 p-4 backdrop-blur-md"
      role="dialog"
      aria-modal="true"
      aria-label="Full screen chart screenshot"
    >
      <div className="mb-3 flex items-center justify-between text-white">
        <span className="font-display text-lg">
          {market || "Chart"} · {photoIdx + 1} / {total}
        </span>
        <div className="flex items-center gap-2">
          {total > 1 && (
            <>
              <button
                type="button"
                className="rounded-full bg-white/15 px-3 py-1.5 text-sm hover:bg-white/25"
                onClick={() => onSelectPhoto((photoIdx - 1 + total) % total)}
              >
                ‹ Prev
              </button>
              <button
                type="button"
                className="rounded-full bg-white/15 px-3 py-1.5 text-sm hover:bg-white/25"
                onClick={() => onSelectPhoto((photoIdx + 1) % total)}
              >
                Next ›
              </button>
            </>
          )}
          <button
            type="button"
            aria-label="Close fullscreen"
            className="rounded-full bg-white/20 px-3 py-1.5 text-sm font-semibold hover:bg-white/30"
            onClick={onClose}
          >
            ✕ Close
          </button>
        </div>
      </div>
      <div className="flex min-h-0 flex-1 items-center justify-center">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={imgUrl} alt="Full size chart" className="max-h-full max-w-full object-contain" />
      </div>
    </div>
  );
}
