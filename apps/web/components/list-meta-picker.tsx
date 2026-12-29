import { LIST_COLORS, LIST_ICONS } from "../lib/list-appearance";

export function ListMetaPicker({
  ru,
  icon,
  color,
  onIcon,
  onColor,
}: {
  ru: boolean;
  icon: string;
  color: string;
  onIcon: (next: string) => void;
  onColor: (next: string) => void;
}) {
  return (
    <div className="listMetaPicker">
      <div className="listMetaRow" role="group" aria-label={ru ? "Иконка списка" : "List icon"}>
        {LIST_ICONS.map(({ id, icon: Icon, label }) => (
          <button
            key={id}
            type="button"
            title={label}
            aria-pressed={icon === id}
            className={"listMetaIconBtn" + (icon === id ? " active" : "")}
            onClick={() => onIcon(id)}
          >
            <Icon style={color && icon === id ? { color } : undefined} />
          </button>
        ))}
      </div>
      <div className="listMetaRow" role="group" aria-label={ru ? "Цвет списка" : "List color"}>
        {LIST_COLORS.map((hex) => (
          <button
            key={hex || "default"}
            type="button"
            aria-label={hex || (ru ? "По умолчанию" : "Default")}
            aria-pressed={color === hex}
            className={
              "listMetaColorBtn" +
              (color === hex ? " active" : "") +
              (!hex ? " clear" : "")
            }
            style={hex ? { background: hex } : undefined}
            onClick={() => onColor(hex)}
          />
        ))}
      </div>
    </div>
  );
}
