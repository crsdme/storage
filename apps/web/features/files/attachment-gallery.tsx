import { type RefObject, useEffect, useLayoutEffect, useRef, useState } from "react";
import { Check, ChevronLeft, ChevronRight, Copy, X } from "lucide-react";
import type { Attachment, Language } from "../../../../packages/contracts";
import { copyImageElement } from "../../lib/copy-image";
import { art } from "../../lib/data";
import {
  getCachedPreview,
  preloadGalleryImage,
  setCachedPreview,
} from "../../lib/preview-cache";
import { AttachmentMediaPreview, previewKind } from "./file-preview-media";

export function canPreview(file: Attachment | undefined, token?: string) {
  if (!file) return false;
  return token !== undefined
    ? /\.(png|jpe?g|gif|webp|avif|heic)$/i.test(file.name)
    : file.art != null || !!file.url?.startsWith("data:image/");
}

export function AttachmentImage({
  file,
  token,
  galleryLanguage,
  imageRef,
  onReady,
}: {
  file: Attachment;
  token?: string;
  galleryLanguage?: Language;
  imageRef?: RefObject<HTMLImageElement | null>;
  onReady?: (ready: boolean) => void;
}) {
  const gallery = galleryLanguage !== undefined;
  const direct =
    token === undefined
      ? file.art != null
        ? art(file.art)
        : file.url
      : undefined;
  const { hash, local } = file;
  const cacheKey =
    token !== undefined && hash && !local
      ? (gallery ? "g:" : "t:") + hash
      : "";
  const [source, setSource] = useState<string | false>(
    () => direct ?? (cacheKey ? getCachedPreview(cacheKey) ?? "" : ""),
  );
  const [visible, setVisible] = useState(
    gallery || token === undefined || typeof IntersectionObserver === "undefined",
  );
  const placeholder = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    if (visible) return;
    const node = placeholder.current;
    if (!node) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setVisible(true);
          observer.disconnect();
        }
      },
      { rootMargin: "240px" },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [visible]);

  useEffect(() => {
    if (token === undefined) {
      setSource(direct || false);
      return;
    }
    if (cacheKey) {
      const cached = getCachedPreview(cacheKey);
      if (cached) {
        setSource(cached);
        return;
      }
    }
    if (!visible) return;
    const controller = new AbortController();
    let localUrl: string | undefined;
    if (!gallery) setSource("");
    async function load() {
      let blob: Blob;
      if (local) blob = local;
      else {
        const response = await fetch(
          (gallery ? "/preview/gallery/" : "/preview/") + hash,
          {
            headers: { Authorization: "Bearer " + token },
            signal: controller.signal,
          },
        );
        if (!response.ok) throw Error("Preview unavailable");
        blob = await response.blob();
      }
      if (controller.signal.aborted) return;
      const url = URL.createObjectURL(blob);
      if (cacheKey) setCachedPreview(cacheKey, url);
      else localUrl = url;
      setSource(url);
    }
    load().catch(() => {
      if (!controller.signal.aborted) setSource(false);
    });
    return () => {
      controller.abort();
      if (localUrl) URL.revokeObjectURL(localUrl);
    };
  }, [cacheKey, direct, gallery, hash, local, token, visible]);

  useEffect(() => {
    if (!source) {
      onReady?.(false);
      return;
    }
    const img = imageRef?.current;
    if (img && img.complete && img.naturalWidth > 0) onReady?.(true);
  }, [imageRef, onReady, source]);

  if (source)
    return (
      <img
        ref={imageRef}
        src={source}
        alt={file.name}
        decoding="async"
        onLoad={() => onReady?.(true)}
        onError={() => {
          setSource(false);
          onReady?.(false);
        }}
      />
    );
  if (!gallery)
    return source === false ? null : (
      <span ref={placeholder} aria-hidden="true" />
    );
  return (
    <p role="status">
      {source === false
        ? galleryLanguage === "ru"
          ? "Не удалось открыть изображение."
          : "Could not open the image."
        : galleryLanguage === "ru"
          ? "Загрузка изображения…"
          : "Loading image…"}
    </p>
  );
}

export function AttachmentGallery({
  images,
  start,
  opener,
  lang,
  token,
  close,
}: {
  images: Attachment[];
  start: number;
  opener?: HTMLButtonElement | null;
  lang: Language;
  token?: string;
  close: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const imageRef = useRef<HTMLImageElement>(null);
  const copyTimer = useRef<number | undefined>(undefined);
  const [index, setIndex] = useState(start);
  const [ready, setReady] = useState(false);
  const [copyState, setCopyState] = useState<
    "idle" | "copying" | "copied" | "error"
  >("idle");
  const indexRef = useRef(index);
  const ru = lang === "ru";
  const file = images[index];
  const kind = previewKind(file, token) ?? "image";
  const isImage = kind === "image";
  const last = images.length - 1;

  useEffect(() => {
    indexRef.current = index;
    clearTimeout(copyTimer.current);
    setCopyState("idle");
    preloadGalleryImage(images[index + 1], token);
    preloadGalleryImage(images[index - 1], token);
    preloadGalleryImage(images[index + 2], token);
  }, [index, images, token]);

  useEffect(() => () => clearTimeout(copyTimer.current), []);

  useLayoutEffect(() => {
    const element = dialog.current!;
    const scroller = opener?.closest(".scroll") ?? null;
    const savedScrollTop = scroller ? scroller.scrollTop : null;
    element.showModal();
    return () => {
      element.close();
      if (opener?.isConnected) opener.focus({ preventScroll: true });
      if (scroller && savedScrollTop !== null) {
        scroller.scrollTop = savedScrollTop;
      }
    };
  }, [opener]);

  function step(direction: number) {
    setIndex((current) => Math.max(0, Math.min(last, current + direction)));
  }

  async function copyCurrentImage() {
    const img = imageRef.current;
    if (!ready || !img || copyState === "copying") return;
    const current = index;
    clearTimeout(copyTimer.current);
    setCopyState("copying");
    try {
      await copyImageElement(img);
      if (indexRef.current !== current) return;
      setCopyState("copied");
      copyTimer.current = window.setTimeout(() => {
        setCopyState((state) => (state === "copied" ? "idle" : state));
      }, 2000);
    } catch {
      if (indexRef.current !== current) return;
      setCopyState("error");
    }
  }

  return (
    <dialog
      ref={dialog}
      className="attachmentGallery"
      aria-label={ru ? "Галерея вложений" : "Attachment gallery"}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      onKeyDown={(e) => {
        e.stopPropagation();
        if (e.key === "Escape") {
          e.preventDefault();
          close();
        } else if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
          e.preventDefault();
          step(e.key === "ArrowLeft" ? -1 : 1);
        } else if (
          isImage &&
          (e.ctrlKey || e.metaKey) &&
          !e.altKey &&
          (e.key.toLowerCase() === "c" || e.code === "KeyC") &&
          !window.getSelection()?.toString()
        ) {
          e.preventDefault();
          void copyCurrentImage();
        }
      }}
    >
      <header>
        <div aria-live="polite" className="galleryCaption">
          <strong title={file.name}>{file.name}</strong>
          {last > 0 && (
            <span>
              {index + 1} / {images.length}
            </span>
          )}
        </div>
        <div className="galleryActions">
          {copyState === "copied" && (
            <span className="galleryStatus" role="status">
              {ru ? "Скопировано" : "Copied"}
            </span>
          )}
          {copyState === "error" && (
            <span className="galleryStatus galleryStatusError" role="alert">
              {ru
                ? "Не удалось скопировать изображение."
                : "Could not copy the image."}
            </span>
          )}
          {isImage && (
            <button
              type="button"
              className={copyState === "copied" ? "galleryCopied" : undefined}
              disabled={!ready || copyState === "copying"}
              onClick={() => void copyCurrentImage()}
              aria-label={ru ? "Копировать изображение" : "Copy image"}
              title={
                ru ? "Копировать изображение (Ctrl+C)" : "Copy image (Ctrl+C)"
              }
            >
              {copyState === "copied" ? <Check /> : <Copy />}
            </button>
          )}
          <button
            type="button"
            autoFocus
            onClick={close}
            aria-label={ru ? "Закрыть галерею" : "Close gallery"}
          >
            <X />
          </button>
        </div>
      </header>
      <div
        className="galleryStage"
        onClick={(e) => {
          if (e.target === e.currentTarget) close();
        }}
      >
        {isImage ? (
          <AttachmentImage
            file={file}
            token={token}
            galleryLanguage={lang}
            imageRef={imageRef}
            onReady={setReady}
          />
        ) : (
          <AttachmentMediaPreview
            key={index}
            file={file}
            kind={kind}
            lang={lang}
            token={token}
          />
        )}
        {last > 0 && (
          <>
            <button
              className="galleryPrevious"
              aria-label={ru ? "Предыдущее изображение" : "Previous image"}
              aria-disabled={index === 0}
              onClick={() => step(-1)}
            >
              <ChevronLeft />
            </button>
            <button
              className="galleryNext"
              aria-label={ru ? "Следующее изображение" : "Next image"}
              aria-disabled={index === last}
              onClick={() => step(1)}
            >
              <ChevronRight />
            </button>
          </>
        )}
      </div>
    </dialog>
  );
}
