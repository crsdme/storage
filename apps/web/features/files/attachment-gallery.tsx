import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, X } from "lucide-react";
import type { Attachment, Language } from "../../../../packages/contracts";
import { art } from "../../lib/data";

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
}: {
  file: Attachment;
  token?: string;
  galleryLanguage?: Language;
}) {
  const gallery = galleryLanguage !== undefined;
  const direct =
    token === undefined
      ? file.art != null
        ? art(file.art)
        : file.url
      : undefined;
  const [source, setSource] = useState<string | false>(direct ?? "");
  const { hash, local } = file;

  useEffect(() => {
    if (token === undefined) {
      setSource(direct || false);
      return;
    }
    const controller = new AbortController();
    let url: string | undefined;
    setSource("");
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
      url = URL.createObjectURL(blob);
      setSource(url);
    }
    load().catch(() => {
      if (!controller.signal.aborted) setSource(false);
    });
    return () => {
      controller.abort();
      if (url) URL.revokeObjectURL(url);
    };
  }, [direct, gallery, hash, local, token]);

  if (source)
    return (
      <img src={source} alt={file.name} onError={() => setSource(false)} />
    );
  if (!gallery) return null;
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
  opener: HTMLButtonElement;
  lang: Language;
  token?: string;
  close: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [index, setIndex] = useState(start);
  const ru = lang === "ru";
  const file = images[index];
  const last = images.length - 1;

  useLayoutEffect(() => {
    const element = dialog.current!;
    element.showModal();
    return () => {
      element.close();
      if (opener.isConnected) opener.focus();
    };
  }, [opener]);

  function step(direction: number) {
    setIndex((current) => Math.max(0, Math.min(last, current + direction)));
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
        <button
          autoFocus
          onClick={close}
          aria-label={ru ? "Закрыть галерею" : "Close gallery"}
        >
          <X />
        </button>
      </header>
      <div className="galleryStage">
        <AttachmentImage
          key={index}
          file={file}
          token={token}
          galleryLanguage={lang}
        />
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
