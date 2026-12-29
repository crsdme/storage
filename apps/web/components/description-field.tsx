import { useState } from "react";
import type { Language } from "../../../packages/contracts";
import { useLibrary } from "../contexts/library-context";
import { Description } from "./description";
import { SmartTextarea } from "./smart-textarea";
import { words } from "../lib/data";

export function DescriptionField({
  body,
  markdown,
  lang,
  setBody,
  setMarkdown,
}: {
  body: string;
  markdown: boolean;
  lang: Language;
  setBody: (body: string) => void;
  setMarkdown: (enabled: boolean) => void;
}) {
  const [preview, setPreview] = useState(false);
  const { db } = useLibrary();
  const ru = lang === "ru";
  const placeholder = words[lang][24];
  return (
    <>
      {markdown && preview ? (
        <div
          className="descriptionPreview"
          role="region"
          aria-label={ru ? "Предпросмотр Markdown" : "Markdown preview"}
        >
          <Description body={body} markdown ru={ru} placeholder={placeholder} />
        </div>
      ) : (
        <SmartTextarea
          rows={5}
          placeholder={placeholder}
          value={body}
          cards={db.items}
          ru={ru}
          onChange={setBody}
          onInsertMarkdown={() => {
            if (!markdown) setMarkdown(true);
          }}
        />
      )}
      <div className="descriptionTools">
        <label>
          <input
            type="checkbox"
            checked={markdown}
            onChange={(event) => {
              setPreview(false);
              setMarkdown(event.target.checked);
            }}
          />
          Markdown
        </label>
        {markdown && (
          <button type="button" onClick={() => setPreview(!preview)}>
            {preview
              ? ru
                ? "К редактированию"
                : "Back to editing"
              : ru
                ? "Предпросмотр"
                : "Preview"}
          </button>
        )}
      </div>
    </>
  );
}
