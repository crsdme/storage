import { msg } from "../locales";
import type { Card } from "../../../packages/contracts";
import { intervals } from "../../../packages/contracts/repeat";
import { Choice } from "./inputs";
import { PROP_ROW_CLS } from "./ui";
import { day } from "../lib/data";
import { repeatName } from "../lib/labels";

export { repeatName };

export function RepeatField({
  draft,
  update,
  ru,
}: {
  draft: Card;
  update: (card: Card) => void;
  ru: boolean;
}) {
  const label = msg(ru).cardsRepeat;
  return (
    <div className={PROP_ROW_CLS}>
      <span>{label}</span>
      <Choice
        label={label}
        value={draft.repeat ?? ""}
        options={[
          ["", msg(ru).cardsNever],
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
