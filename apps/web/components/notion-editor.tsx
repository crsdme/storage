import { useEffect, useRef } from "react";
import { EditorContent, useEditor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import Link from "@tiptap/extension-link";
import Image from "@tiptap/extension-image";
import Placeholder from "@tiptap/extension-placeholder";
import { Markdown } from "tiptap-markdown";

type MarkdownStorage = {
  markdown?: {
    getMarkdown: () => string;
  };
};

export function NotionEditor({
  value,
  placeholder,
  immediate = false,
  onChange,
  onBlurSave,
}: {
  value: string;
  placeholder: string;
  immediate?: boolean;
  onChange?: (md: string) => void;
  onBlurSave?: (md: string) => void;
}) {
  const lastEmitted = useRef(value);
  const onChangeRef = useRef(onChange);
  const onBlurRef = useRef(onBlurSave);
  useEffect(() => {
    onChangeRef.current = onChange;
    onBlurRef.current = onBlurSave;
  }, [onChange, onBlurSave]);

  const editor = useEditor({
    extensions: [
      StarterKit.configure({
        heading: { levels: [1, 2, 3] },
      }),
      Link.configure({
        openOnClick: true,
        autolink: true,
        linkOnPaste: true,
        HTMLAttributes: {
          rel: "noreferrer noopener",
          target: "_blank",
        },
      }),
      Image.configure({
        inline: false,
        allowBase64: true,
      }),
      Placeholder.configure({ placeholder }),
      Markdown.configure({
        html: false,
        transformPastedText: true,
        transformCopiedText: true,
        linkify: true,
        breaks: true,
      }),
    ],
    content: value,
    editorProps: {
      attributes: {
        class: "notionProse",
      },
      handlePaste(view, event) {
        const items = event.clipboardData?.items;
        if (!items) return false;
        for (const item of Array.from(items)) {
          if (item.type.startsWith("image/")) {
            const file = item.getAsFile();
            if (!file) continue;
            event.preventDefault();
            const reader = new FileReader();
            reader.onload = () => {
              if (typeof reader.result === "string") {
                const { schema, tr } = view.state;
                const node = schema.nodes.image?.create({ src: reader.result });
                if (node) view.dispatch(tr.replaceSelectionWith(node));
              }
            };
            reader.readAsDataURL(file);
            return true;
          }
        }
        return false;
      },
    },
    onUpdate({ editor: ed }) {
      const storage = ed.storage as unknown as MarkdownStorage;
      const md = storage.markdown?.getMarkdown() ?? ed.getText();
      lastEmitted.current = md;
      if (immediate) onChangeRef.current?.(md);
    },
    onBlur({ editor: ed }) {
      const storage = ed.storage as unknown as MarkdownStorage;
      const md = storage.markdown?.getMarkdown() ?? ed.getText();
      lastEmitted.current = md;
      onBlurRef.current?.(md);
    },
  });

  useEffect(() => {
    if (!editor) return;
    if (value !== lastEmitted.current) {
      lastEmitted.current = value;
      editor.commands.setContent(value || "");
    }
  }, [editor, value]);

  return (
    <div className="notionEditorWrap">
      <EditorContent editor={editor} />
    </div>
  );
}
