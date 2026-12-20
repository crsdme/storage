import type { Card } from "../../packages/contracts";
import { colorName } from "./color-label";
import { repeatName } from "./repeat-field";

function filename(title: string) {
  const base =
    Array.from(title.replace(/[<>:"/\\|?*\u0000-\u001f]/g, "_").trim())
      .slice(0, 100)
      .join("")
      .replace(/[. ]+$/, "") || "Storage";
  const reserved = /^(con|prn|aux|nul|com[1-9¹²³]|lpt[1-9¹²³]) *(\.|$)/i.test(
    base,
  );
  return (reserved ? "_" : "") + base + ".md";
}

// Keep plain fields literal even when a title or step contains Markdown.
function literal(text: string) {
  return text
    .replace(/([\\`*_{}[\]<>#|~!&])/g, "\\$1")
    .replace(
      /^(\s*)([-+=]|\d+[.)])(?=\s|$)/gm,
      (_, space, marker) =>
        space + marker.slice(0, -1) + "\\" + marker.slice(-1),
    );
}

export function exportMarkdown(
  card: Card,
  folder: string,
  cards: Card[],
  ru: boolean,
) {
  const lines = ["# " + literal(card.name), ""];
  function field(label: string, value?: string) {
    if (value) lines.push("- **" + label + "** · " + literal(value));
  }
  field(ru ? "Папка" : "Folder", folder);
  if (card.type === 31) {
    field(
      ru ? "Статус" : "Status",
      card.done
        ? ru
          ? "Готово"
          : "Done"
        : card.inProgress
          ? ru
            ? "В работе"
            : "In progress"
          : ru
            ? "К выполнению"
            : "To do",
    );
    field(ru ? "Срок" : "Due", card.due);
    if (card.repeat)
      field(ru ? "Повтор" : "Repeat", repeatName(card.repeat, ru));
  }
  field(ru ? "Напоминание" : "Reminder", card.remind);
  field(ru ? "Теги" : "Tags", card.tags?.join(", "));
  if (card.color)
    field(ru ? "Цвет метки" : "Label color", colorName(card.color, ru));
  if (card.body)
    lines.push(
      "",
      card.bodyFormat === "markdown"
        ? card.body
        : literal(card.body).replace(/\r?\n/g, "  \n"),
    );
  function section(heading: string, entries: string[]) {
    if (entries.length) lines.push("", "## " + heading, "", ...entries);
  }
  section(
    ru ? "Шаги" : "Steps",
    (card.steps ?? []).map(
      (step) => "- [" + (step.done ? "x" : " ") + "] " + literal(step.name),
    ),
  );
  section(
    ru ? "Вложения" : "Attachments",
    card.files.map((file) => "- " + literal(file.name)),
  );
  if (card.linkedIds?.length) {
    const linked = new Set(card.linkedIds);
    section(
      ru ? "Связанные карточки" : "Linked cards",
      cards
        .filter((item) => linked.has(item.id))
        .map((item) => "- " + literal(item.name)),
    );
  }
  const link = document.createElement("a");
  link.download = filename(card.name);
  link.href = URL.createObjectURL(
    new Blob([lines.join("\n") + "\n"], {
      type: "text/markdown;charset=utf-8",
    }),
  );
  try {
    link.click();
  } finally {
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  }
}
