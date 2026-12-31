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
    <div className="steps [&>div]:flex [&>div]:gap-2 [&>div]:my-1 [&>div]:items-center [&_span]:[overflow-wrap:anywhere] [&_span]:leading-[1.6] [&_[data-state='checked']+span]:text-muted [&_[data-state='checked']+span]:line-through [&>div_input[type='text']]:flex-1 [&>div_input[type='text']]:py-[7px] [&>div_input[type='text']]:px-[9px]">
      <h4>
        {msg(ru).cardsSteps}{" "}
        <small>
          {list.filter((s) => s.done).length}/{list.length}
        </small>
      </h4>
      {list.map((step, i) => (
        <div
          key={i}
          className={
            inline
              ? "inlineStepRow group flex items-center gap-2 min-h-7 py-px px-1 rounded-md hover:bg-hover"
              : undefined
          }
        >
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
              className="inlineStepInput flex-1 w-full py-[3px] px-[7px] text-[13px] rounded-md border border-edge-strong bg-input text-fg outline-none"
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
                className={inline ? "inlineStepLabel flex-1 min-w-0 cursor-text rounded py-0.5 px-1" : undefined}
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
                  className="inlineStepRemove opacity-0 group-hover:opacity-70 group-focus-within:opacity-70 hover:!opacity-100 p-1 rounded-md inline-flex items-center text-muted hover:text-fg [&_svg]:w-3 [&_svg]:h-3"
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
            className="inlineStepAddInput flex-1 w-full py-[3px] px-[7px] text-[13px] rounded-md border border-edge-strong bg-input text-fg outline-none"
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
            className="inlineStepAdd mt-1.5 inline-flex items-center gap-[5px] text-[12px] text-muted py-1 px-2 rounded-md border border-edge bg-transparent hover:text-fg hover:border-edge-strong hover:bg-hover [&_svg]:w-[13px] [&_svg]:h-[13px]"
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
