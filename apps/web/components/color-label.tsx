import { msg } from "../locales";
import {
  labelColors,
  type LabelColor,
  type Card,
} from "../../../packages/contracts";
import { colorName, colorPalette as palette } from "../lib/labels";
import { ColorMenu, PROP_ROW_CLS } from "./ui";

export { colorName };

type Props = { color: Card["color"]; ru: boolean };

export function ColorDot({ color, ru }: Props) {
  if (!color) return null;
  const name = colorName(color, ru);
  return (
    <i
      className="colorDot inline-block w-2 h-2 flex-none rounded-full me-1.5 align-[0.08em]"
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
  const options = labelColors.map((key) => ({
    value: key,
    label: colorName(key, ru),
    color: palette[key][0],
  }));

  return (
    <div className={PROP_ROW_CLS}>
      <span>{label}</span>
      <ColorMenu
        variant="ghost"
        ariaLabel={label}
        clearLabel={clear}
        value={color ?? ""}
        options={options}
        onChange={(next) => change((next || null) as LabelColor | null)}
      />
    </div>
  );
}
