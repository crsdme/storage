import { msg } from "../locales";
import { useState } from "react";
import { Plus, X } from "lucide-react";
import type { Card, Step } from "../../../packages/contracts";
import { Checkbox } from "./ui";

export function CardSteps({
  item,
  editing,
  inline = false,
  showSteps,
  ru,
  removeLabel,
  onUpdate,
}: {
  item: Card;
  editing: boolean;
  inline?: boolean;
  showSteps?: boolean;
  ru: boolean;
  removeLabel: string;
  onUpdate: (steps: Step[]) => void;
}) {
  const list = item.steps || [];
  const [editingIndex, setEditingIndex] = useState<number | null>(null);
  const [editValue, setEditValue] = useState("");
  const [adding, setAdding] = useState(false);
  const [newStep, setNewStep] = useState("");

  const allowEmpty = showSteps !== undefined ? showSteps : item.type === 31;
  if (!editing && !inline && !list.length) return null;
  if (!editing && inline && !list.length && !allowEmpty) return null;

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
        {msg(ru).cardsSteps}{" "}
        <small>
          {list.filter((s) => s.done).length}/{list.length}
        </small>
      </h4>
      {list.map((step, i) => (
        <div key={i} className={inline ? "inlineStepRow" : undefined}>
          <Checkbox
            aria-label={step.name || String(i + 1)}
            checked={step.done}
            onCheckedChange={(v) => changeStep(i, { done: v === true })}
          />
          {editing ? (
            <>
              <input
                type="text"
                autoFocus={!step.name}
                maxLength={512}
                value={step.name}
                placeholder={msg(ru).cardsStep}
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
              aria-label={msg(ru).cardsStepTitle}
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
                    ? msg(ru).cardsClickToEditStep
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
          {msg(ru).cardsAddStep}
        </button>
      )}
      {!editing && inline && list.length < 100 && (
        adding ? (
          <input
            type="text"
            className="inlineStepAddInput"
            aria-label={msg(ru).cardsNewStep}
            autoFocus
            maxLength={512}
            placeholder={msg(ru).cardsNewStep2}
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
            {msg(ru).cardsAddStep}
          </button>
        )
      )}
    </div>
  );
}
