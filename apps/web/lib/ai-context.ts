import type { Card } from "../../../packages/contracts";
import { colorName, repeatName } from "./labels";

export function formatCardContextForAi(
  card: Card,
  folderPath: string,
  allCards: Card[],
): string {
  const lines: string[] = [`# ${card.name}`, ""];
  lines.push(`- ID: \`${card.id}\``);
  lines.push(`- Type: ${card.type === 31 ? "task" : "note"}`);
  lines.push(`- List: ${folderPath}`);
  if (card.type === 31) {
    const status = card.done
      ? "Done"
      : card.inProgress
        ? "In progress"
        : "To do";
    lines.push(`- Status: ${status}`);
    if (card.due) lines.push(`- Due: ${card.due}`);
    if (card.repeat) lines.push(`- Repeat: ${repeatName(card.repeat, false)}`);
  }
  if (card.remind) lines.push(`- Reminder: ${card.remind}`);
  if (card.pin) lines.push("- Pinned: yes");
  if (card.star) lines.push("- Important: yes");
  if (card.tags?.length) {
    lines.push(`- Tags: ${card.tags.map((t) => `#${t}`).join(", ")}`);
  }
  if (card.color) lines.push(`- Color: ${colorName(card.color, false)}`);

  if (card.body?.trim()) {
    lines.push("", "## Description", "", card.body.trim());
  }

  if (card.steps?.length) {
    lines.push(
      "",
      "## Checklist",
      "",
      ...card.steps.map((s) => `- [${s.done ? "x" : " "}] ${s.name}`),
    );
  }

  if (card.files.length) {
    lines.push(
      "",
      "## Attachments",
      "",
      ...card.files.map((f) => `- ${f.name} (\`${f.hash}\`)`),
    );
  }

  if (card.linkedIds?.length) {
    const map = new Map(allCards.map((c) => [c.id, c]));
    const linked = card.linkedIds
      .map((id) => map.get(id))
      .filter((c): c is Card => Boolean(c));
    if (linked.length) {
      lines.push(
        "",
        "## Linked cards",
        "",
        ...linked.map((c) => `- ${c.name} (ID: \`${c.id}\`)`),
      );
    }
  }

  return lines.join("\n");
}
