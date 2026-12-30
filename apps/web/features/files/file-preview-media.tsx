import { msg } from "../../locales";
import { useEffect, useState } from "react";
import { Check, Code2, Copy, Eye, Music } from "lucide-react";
import type { Attachment, Language } from "../../../../packages/contracts";
import { Description } from "../../components/description";

export type PreviewKind =
  | "image"
  | "pdf"
  | "video"
  | "audio"
  | "markdown"
  | "code";

const IMAGE_RE = /\.(png|jpe?g|gif|webp|avif|heic)$/i;
const PDF_RE = /\.pdf$/i;
const VIDEO_RE = /\.(mp4|webm|mov|m4v|ogv)$/i;
const AUDIO_RE = /\.(mp3|wav|ogg|m4a|flac|aac|opus)$/i;
const MARKDOWN_RE = /\.(md|markdown)$/i;
const CODE_RE =
  /\.(txt|json|js|mjs|cjs|ts|tsx|jsx|css|scss|html|xml|yml|yaml|toml|ini|sh|ps1|bat|cmd|py|go|rs|java|cs|c|cpp|h|hpp|sql|csv|log)$/i;

const MAX_TEXT_BYTES = 512 * 1024;

export function previewKind(
  file: Attachment | undefined,
  token?: string,
): PreviewKind | null {
  if (!file) return null;
  if (token === undefined) {
    if (file.art != null || file.url?.startsWith("data:image/")) return "image";
    return null;
  }
  if (IMAGE_RE.test(file.name)) return "image";
  if (PDF_RE.test(file.name)) return "pdf";
  if (VIDEO_RE.test(file.name)) return "video";
  if (AUDIO_RE.test(file.name)) return "audio";
  if (MARKDOWN_RE.test(file.name)) return "markdown";
  if (CODE_RE.test(file.name)) return "code";
  return null;
}

export function canQuickView(file: Attachment | undefined, token?: string) {
  return previewKind(file, token) !== null;
}

function mimeFor(name: string, kind: PreviewKind): string {
  const ext = name.slice(name.lastIndexOf(".") + 1).toLowerCase();
  if (kind === "pdf") return "application/pdf";
  if (kind === "video") {
    if (ext === "webm") return "video/webm";
    if (ext === "ogv") return "video/ogg";
    if (ext === "mov") return "video/quicktime";
    return "video/mp4";
  }
  if (kind === "audio") {
    if (ext === "wav") return "audio/wav";
    if (ext === "ogg" || ext === "opus") return "audio/ogg";
    if (ext === "flac") return "audio/flac";
    if (ext === "m4a" || ext === "aac") return "audio/mp4";
    return "audio/mpeg";
  }
  return "text/plain; charset=utf-8";
}

export function AttachmentMediaPreview({
  file,
  kind,
  lang,
  token,
}: {
  file: Attachment;
  kind: Exclude<PreviewKind, "image">;
  lang: Language;
  token?: string;
}) {
  const ru = lang === "ru";
  const [state, setState] = useState<
    | { status: "loading" }
    | { status: "error" }
    | { status: "blob"; url: string }
    | { status: "text"; text: string; truncated: boolean }
  >({ status: "loading" });
  const [rawMode, setRawMode] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    setRawMode(false);
    setCopied(false);
    setState({ status: "loading" });
    const controller = new AbortController();
    let blobUrl: string | undefined;

    async function load() {
      let blob: Blob;
      if (file.local) {
        blob = file.local;
      } else if (token !== undefined && file.hash) {
        const res = await fetch("/objects/" + file.hash, {
          headers: { Authorization: "Bearer " + token },
          signal: controller.signal,
        });
        if (!res.ok) throw Error("Preview unavailable");
        blob = await res.blob();
      } else {
        throw Error("Preview unavailable");
      }
      if (controller.signal.aborted) return;

      if (kind === "markdown" || kind === "code") {
        const truncated = blob.size > MAX_TEXT_BYTES;
        const slice = truncated ? blob.slice(0, MAX_TEXT_BYTES) : blob;
        const text = await slice.text();
        if (!controller.signal.aborted) {
          setState({ status: "text", text, truncated });
        }
        return;
      }
      const typed = new Blob([blob], { type: mimeFor(file.name, kind) });
      blobUrl = URL.createObjectURL(typed);
      setState({ status: "blob", url: blobUrl });
    }

    load().catch(() => {
      if (!controller.signal.aborted) setState({ status: "error" });
    });

    return () => {
      controller.abort();
      if (blobUrl) URL.revokeObjectURL(blobUrl);
    };
  }, [file.hash, file.local, file.name, kind, token]);

  if (state.status === "loading") {
    return (
      <p role="status">{msg(ru).filesLoadingFile}</p>
    );
  }
  if (state.status === "error") {
    return (
      <p role="status">
        {msg(ru).filesCouldNotOpenThe}
      </p>
    );
  }

  if (kind === "pdf" && state.status === "blob") {
    return (
      <iframe
        className="w-[min(92vw,1020px)] h-[min(82vh,860px)] border border-edge rounded-[10px] bg-surface"
        src={state.url}
        title={file.name}
      />
    );
  }
  if (kind === "video" && state.status === "blob") {
    return (
      <video
        className="max-w-[min(92vw,1100px)] max-h-[82vh] rounded-[10px] bg-black"
        src={state.url}
        controls
        playsInline
      />
    );
  }
  if (kind === "audio" && state.status === "blob") {
    return (
      <div className="grid justify-items-center gap-3.5 px-[34px] py-7 min-w-[min(86vw,420px)] rounded-[14px] border border-edge bg-surface text-fg">
        <Music className="w-[34px] h-[34px] text-accent" />
        <strong>{file.name}</strong>
        <audio className="w-[min(76vw,380px)]" src={state.url} controls />
      </div>
    );
  }
  if (state.status === "text") {
    return (
      <div className="w-[min(90vw,880px)] max-h-[82vh] flex flex-col rounded-xl border border-edge bg-surface text-fg overflow-hidden">
        <div className="flex items-center gap-2 px-3 py-2 border-b border-edge">
          {kind === "markdown" && (
            <button
              type="button"
              className="inline-flex items-center gap-1.5 px-2.5 py-1 text-[12px] rounded-md border border-edge bg-surface-2 text-fg hover:bg-hover"
              onClick={() => setRawMode((v) => !v)}
            >
              {rawMode ? <Eye className="w-[13px] h-[13px]" /> : <Code2 className="w-[13px] h-[13px]" />}
              {rawMode ? msg(ru).filesPreview : msg(ru).filesSource}
            </button>
          )}
          <button
            type="button"
            className="inline-flex items-center gap-1.5 px-2.5 py-1 text-[12px] rounded-md border border-edge bg-surface-2 text-fg hover:bg-hover"
            onClick={() => {
              void navigator.clipboard
                ?.writeText(state.text)
                .then(() => {
                  setCopied(true);
                  setTimeout(() => setCopied(false), 1800);
                })
                .catch(() => {});
            }}
          >
            {copied ? <Check className="w-[13px] h-[13px]" /> : <Copy className="w-[13px] h-[13px]" />}
            {copied ? msg(ru).cardsCopied : msg(ru).filesCopy}
          </button>
          {state.truncated && (
            <small className="ml-auto text-muted text-[11.5px]">
              {msg(ru).filesShowingFirst512Kb}
            </small>
          )}
        </div>
        {kind === "markdown" && !rawMode ? (
          <div className="px-5 py-4 overflow-auto">
            <Description
              body={state.text}
              markdown
              placeholder=""
              ru={ru}
            />
          </div>
        ) : (
          <pre className="m-0 px-[18px] py-3.5 overflow-auto font-mono text-[12.5px] leading-[1.55] whitespace-pre text-fg">
            <code>{state.text}</code>
          </pre>
        )}
      </div>
    );
  }
  return null;
}
