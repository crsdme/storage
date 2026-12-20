import { Check, X } from "lucide-react";
import {
  labelColors,
  type LabelColor,
  type Card,
} from "../../packages/contracts";

const palette = {
  red: ["#ff7979", "Red", "Красный"],
  yellow: ["#f4c453", "Yellow", "Жёлтый"],
  green: ["#53ce96", "Green", "Зелёный"],
  blue: ["#76a8ff", "Blue", "Синий"],
  purple: ["#ba92ff", "Purple", "Фиолетовый"],
};

export function colorName(color: LabelColor, ru: boolean) {
  return palette[color][ru ? 2 : 1];
}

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
  const label = ru ? "Цвет метки" : "Label color";
  const clear = ru ? "Без метки" : "No label";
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
