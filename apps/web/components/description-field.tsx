import { msg } from "../locales";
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
  const placeholder = msg(ru).cardsWriteTextPasteMarkdown;

  return (
    <NotionEditor
      value={body}
      placeholder={placeholder}
      immediate
      onChange={setBody}
    />
  );
}
