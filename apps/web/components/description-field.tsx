import type { Language } from "../../../packages/contracts";
import { NotionEditor } from "./notion-editor";

export function DescriptionField({
  body,
  lang,
  setBody,
}: {
  body: string;
  lang: Language;
  setBody: (body: string) => void;
}) {
  const ru = lang === "ru";
  const placeholder = ru
    ? "Напишите текст, вставьте Markdown, ссылку или фото…"
    : "Write text, paste Markdown, links, or images…";

  return (
    <NotionEditor
      value={body}
      placeholder={placeholder}
      immediate
      onChange={setBody}
    />
  );
}
