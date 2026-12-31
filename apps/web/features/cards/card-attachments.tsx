import { useState } from "react";
import { Download, Eye, Image, Paperclip, X } from "lucide-react";
import type { Attachment, Language } from "../../../../packages/contracts";
import { art, getMessages, t } from "../../lib/data";
import {
  AttachmentGallery,
  AttachmentImage,
  canPreview,
} from "../files/attachment-gallery";
import { canQuickView } from "../files/file-preview-media";

export function CardAttachments({
  files,
  lang,
  token,
  download,
  remove,
  resolveGallery,
}: {
  files: Attachment[];
  lang: Language;
  token?: string;
  download: (file: Attachment) => void;
  remove?: (index: number) => void;
  resolveGallery?: (
    file: Attachment,
    index: number,
  ) => { images: Attachment[]; start: number } | undefined;
}) {
  const [gallery, setGallery] = useState<{
    images: Attachment[];
    start: number;
    opener: HTMLButtonElement;
  }>();
  const m = getMessages(lang);
  const images = files
    .map((file, index) => ({ file, index }))
    .filter(({ file }) => canPreview(file, token));
  return (
    <>
      {files.map((file, index) => {
        const position = images.findIndex((entry) => entry.index === index);
        const preview =
          position !== -1 ? (
            <AttachmentImage file={file} token={token} />
          ) : null;
        const previewLabel = t(lang, "openImageName", { name: file.name });
        return (
          <div className="attachment" key={index}>
            {preview && !remove ? (
              <button
                className="attachmentPreview w-full min-h-[42px] p-0 focus-visible:-outline-offset-[3px] [&:has(img)_.attachmentPlaceholder]:hidden"
                type="button"
                aria-label={previewLabel}
                aria-haspopup="dialog"
                onClick={(e) => {
                  const resolved = resolveGallery?.(file, index);
                  setGallery({
                    images:
                      resolved?.images ?? images.map((entry) => entry.file),
                    start: resolved?.start ?? position,
                    opener: e.currentTarget,
                  });
                }}
              >
                <Image className="attachmentPlaceholder" aria-hidden="true" />
                {preview}
              </button>
            ) : (
              preview
            )}
            <div>
              <Paperclip />
              <span>{file.name}</span>
              {token !== undefined && (
                <small>
                  {(file.size ?? 0) >= 1048576
                    ? ((file.size ?? 0) / 1048576).toFixed(1) + " MB"
                    : Math.ceil((file.size ?? 0) / 1024) + " KB"}
                </small>
              )}
              <span className="attachmentActions">
                {!remove && !preview && canQuickView(file, token) && (
                  <button
                    type="button"
                    title={m.preview}
                    aria-label={t(lang, "previewFileName", { name: file.name })}
                    onClick={(e) =>
                      setGallery({
                        images: [file],
                        start: 0,
                        opener: e.currentTarget,
                      })
                    }
                  >
                    <Eye />
                  </button>
                )}
                {remove ? (
                  <button
                    type="button"
                    title={m.removeAttachment}
                    onClick={() => remove(index)}
                  >
                    <X />
                  </button>
                ) : token !== undefined ? (
                  <button
                    type="button"
                    title={m.download}
                    onClick={() => download(file)}
                  >
                    <Download />
                  </button>
                ) : (
                  <a
                    title={m.download}
                    download={file.name}
                    href={file.art != null ? art(file.art) : file.url}
                  >
                    <Download />
                  </a>
                )}
              </span>
            </div>
          </div>
        );
      })}
      {gallery && (
        <AttachmentGallery
          {...gallery}
          lang={lang}
          token={token}
          close={() => setGallery(undefined)}
        />
      )}
    </>
  );
}
