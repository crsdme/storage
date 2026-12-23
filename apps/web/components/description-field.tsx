import { useState } from "react";
import type { Language } from "../../../packages/contracts";
import { Description } from "./description";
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
        <textarea
          rows={5}
          placeholder={placeholder}
          value={body}
          onChange={(event) => setBody(event.target.value)}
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
