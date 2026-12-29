import { msg } from "../locales";
import { Check, X } from "lucide-react";
import {
  labelColors,
  type LabelColor,
  type Card,
} from "../../../packages/contracts";
import { colorName, colorPalette as palette } from "../lib/labels";

export { colorName };

type Props = { color: Card["color"]; ru: boolean };

export function ColorDot({ color, ru }: Props) {
  if (!color) return null;
  const name = colorName(color, ru);
  return (
    <i
      className="colorDot"
      role="img"
      title={name}
      aria-label={name}
      style={{ backgroundColor: palette[color][0] }}
    />
  );
}

export function ColorPicker({
  color,
  ru,
  change,
}: Props & {
  change: (color: LabelColor | null) => void;
}) {
  const label = msg(ru).cardsLabelColor;
  const clear = msg(ru).cardsNoLabel;
  return (
    <div className="prop">
      <span>{label}</span>
      <div className="colorPicker" role="group" aria-label={label}>
        <button
          type="button"
          title={clear}
          aria-label={clear}
          aria-pressed={!color}
          onClick={() => change(null)}
        >
          <X />
        </button>
        {labelColors.map((key) => (
          <button
            type="button"
            key={key}
            title={colorName(key, ru)}
            aria-label={colorName(key, ru)}
            aria-pressed={color === key}
            style={{ backgroundColor: palette[key][0] }}
            onClick={() => change(key)}
          >
            {color === key && <Check />}
          </button>
        ))}
      </div>
    </div>
  );
}
