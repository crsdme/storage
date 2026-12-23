import { Plus, X } from "lucide-react";
import type { Card, Step } from "../../../packages/contracts";

export function CardSteps({
  item,
  editing,
  ru,
  removeLabel,
  onUpdate,
}: {
  item: Card;
  editing: boolean;
  ru: boolean;
  removeLabel: string;
  onUpdate: (steps: Step[]) => void;
}) {
  const list = item.steps || [];
  if (!editing && !list.length) return null;
  const changeStep = (i: number, patch: Partial<Step>) =>
    onUpdate(list.map((s, n) => (n === i ? { ...s, ...patch } : s)));
  const add = () => onUpdate([...list, { name: "", done: false }]);

  return (
    <div className="steps">
      <h4>
        {ru ? "Шаги" : "Steps"}{" "}
        <small>
          {list.filter((s) => s.done).length}/{list.length}
        </small>
      </h4>
      {list.map((step, i) => (
        <div key={i}>
          <input
            aria-label={step.name || String(i + 1)}
            type="checkbox"
            checked={step.done}
            onChange={(e) => changeStep(i, { done: e.target.checked })}
          />
          {editing ? (
            <>
              <input
                type="text"
                autoFocus={!step.name}
                maxLength={512}
                value={step.name}
                placeholder={ru ? "Шаг" : "Step"}
                onChange={(e) => changeStep(i, { name: e.target.value })}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    if (
                      i === list.length - 1 &&
                      step.name.trim() &&
                      list.length < 100
                    )
                      add();
                  }
                }}
              />
              <button
                type="button"
                title={removeLabel}
                onClick={() => onUpdate(list.filter((s, n) => n !== i))}
              >
                <X />
              </button>
            </>
          ) : (
            <span>{step.name}</span>
          )}
        </div>
      ))}
      {editing && list.length < 100 && (
        <button type="button" onClick={add}>
          <Plus />
          {ru ? "Добавить шаг" : "Add step"}
        </button>
      )}
    </div>
  );
}
