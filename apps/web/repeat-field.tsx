import type { Card } from "../../packages/contracts";
import { intervals } from "../../packages/contracts/repeat";
import { Choice } from "./inputs";
import { day } from "./data";

export function repeatName(value: NonNullable<Card["repeat"]>, ru: boolean) {
  return {
    daily: ru ? "Ежедневно" : "Daily",
    weekly: ru ? "Еженедельно" : "Weekly",
    monthly: ru ? "Ежемесячно" : "Monthly",
  }[value];
}

export function RepeatField({
  draft,
  update,
  ru,
}: {
  draft: Card;
  update: (card: Card) => void;
  ru: boolean;
}) {
  const label = ru ? "Повтор" : "Repeat";
  return (
    <div className="prop">
      <span>{label}</span>
      <Choice
        label={label}
        value={draft.repeat ?? ""}
        options={[
          ["", ru ? "Без повтора" : "Never"],
          ...intervals.map((key): [string, string] => [
            key,
            repeatName(key, ru),
          ]),
        ]}
        change={(key) =>
          update({
            ...draft,
            repeat: intervals.find((value) => value === key) ?? null,
            due: draft.due || (key ? day() : ""),
          })
        }
      />
    </div>
  );
}
