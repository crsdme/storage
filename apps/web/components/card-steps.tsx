import { useState } from "react";
import { Plus, X } from "lucide-react";
import type { Card, Step } from "../../../packages/contracts";

export function CardSteps({
  item,
  editing,
  inline = false,
  ru,
  removeLabel,
  onUpdate,
}: {
  item: Card;
  editing: boolean;
  inline?: boolean;
  ru: boolean;
  removeLabel: string;
  onUpdate: (steps: Step[]) => void;
}) {
  const list = item.steps || [];
  const [editingIndex, setEditingIndex] = useState<number | null>(null);
  const [editValue, setEditValue] = useState("");
  const [adding, setAdding] = useState(false);
  const [newStep, setNewStep] = useState("");

  if (!editing && !inline && !list.length) return null;
  if (!editing && inline && !list.length && item.type !== 31) return null;

  const changeStep = (i: number, patch: Partial<Step>) =>
    onUpdate(list.map((s, n) => (n === i ? { ...s, ...patch } : s)));
  const add = () => onUpdate([...list, { name: "", done: false }]);

  const commitInlineStep = (i: number) => {
    const trimmed = editValue.trim();
    setEditingIndex(null);
    if (trimmed && trimmed !== list[i]?.name) changeStep(i, { name: trimmed });
  };

  const commitNewStep = () => {
    const trimmed = newStep.trim();
    setAdding(false);
    setNewStep("");
    if (trimmed && list.length < 100) {
      onUpdate([...list, { name: trimmed, done: false }]);
    }
  };

  return (
    <div className="steps">
      <h4>
        {ru ? "Шаги" : "Steps"}{" "}
        <small>
          {list.filter((s) => s.done).length}/{list.length}
        </small>
      </h4>
      {list.map((step, i) => (
        <div key={i} className={inline ? "inlineStepRow" : undefined}>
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
          ) : inline && editingIndex === i ? (
            <input
              type="text"
              className="inlineStepInput"
              aria-label={ru ? "Название шага" : "Step title"}
              autoFocus
              maxLength={512}
              value={editValue}
              onChange={(e) => setEditValue(e.target.value)}
              onBlur={() => commitInlineStep(i)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  commitInlineStep(i);
                } else if (e.key === "Escape") {
                  e.preventDefault();
                  e.stopPropagation();
                  setEditingIndex(null);
                }
              }}
            />
          ) : (
            <>
              <span
                className={inline ? "inlineStepLabel" : undefined}
                title={
                  inline
                    ? ru
                      ? "Нажмите, чтобы изменить шаг"
                      : "Click to edit step"
                    : undefined
                }
                onClick={() => {
                  if (!inline) return;
                  setEditingIndex(i);
                  setEditValue(step.name);
                }}
              >
                {step.name}
              </span>
              {inline && (
                <button
                  type="button"
                  className="inlineStepRemove"
                  title={removeLabel}
                  aria-label={removeLabel}
                  onClick={() => onUpdate(list.filter((s, n) => n !== i))}
                >
                  <X />
                </button>
              )}
            </>
          )}
        </div>
      ))}
      {editing && list.length < 100 && (
        <button type="button" onClick={add}>
          <Plus />
          {ru ? "Добавить шаг" : "Add step"}
        </button>
      )}
      {!editing && inline && list.length < 100 && (
        adding ? (
          <input
            type="text"
            className="inlineStepAddInput"
            aria-label={ru ? "Новый шаг" : "New step"}
            autoFocus
            maxLength={512}
            placeholder={ru ? "Новый шаг…" : "New step…"}
            value={newStep}
            onChange={(e) => setNewStep(e.target.value)}
            onBlur={commitNewStep}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                commitNewStep();
              } else if (e.key === "Escape") {
                e.preventDefault();
                e.stopPropagation();
                setNewStep("");
                setAdding(false);
              }
            }}
          />
        ) : (
          <button
            type="button"
            className="inlineStepAdd"
            onClick={() => setAdding(true)}
          >
            <Plus />
            {ru ? "Добавить шаг" : "Add step"}
          </button>
        )
      )}
    </div>
  );
}
