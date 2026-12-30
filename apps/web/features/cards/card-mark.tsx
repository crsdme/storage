import React from "react";
import { Star } from "lucide-react";
import type { Card } from "../../../../packages/contracts";
import { Checkbox } from "../../components/ui";
import { useLibrary } from "../../contexts/library-context";
import { findEntityType } from "../../lib/entity-types";
import { resolveListIcon } from "../../lib/list-appearance";
import { types } from "./editor-form";

export function CardMark({
  card,
  doneTitle,
  onToggleDone,
}: {
  card: Card;
  doneTitle: string;
  onToggleDone: () => void;
}) {
  const { db } = useLibrary();
  const et = findEntityType(db.schema, card, db.language ?? "en");
  const isCheckable =
    et?.showCheckbox !== undefined
      ? et.showCheckbox
      : card.type === 31;
  if (isCheckable) {
    return (
      <Checkbox
        className="taskCheck"
        checked={Boolean(card.done)}
        title={doneTitle}
        aria-label={doneTitle}
        onCheckedChange={onToggleDone}
      />
    );
  }
  if (et && card.entityType && !["task", "note", "file"].includes(card.entityType)) {
    return React.createElement(resolveListIcon(et.icon), {
      style: et.color ? { color: et.color } : undefined,
    });
  }
  return React.createElement(types[card.type], {
    className: "type" + card.type,
  });
}

export function CardStar({
  card,
  starTitle,
  onToggleStar,
}: {
  card: Card;
  starTitle: string;
  onToggleStar: () => void;
}) {
  return (
    <button title={starTitle} onClick={onToggleStar}>
      <Star className={card.star ? "gold" : ""} />
    </button>
  );
}
