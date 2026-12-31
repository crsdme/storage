import React, { useState } from "react";
import { ArrowDown, ArrowUp, RotateCcw, Trash2, X } from "lucide-react";
import type { PropertyDefinition, PropertyType } from "../../../../packages/contracts";
import { Choice } from "../../components/inputs";
import { ListMetaPicker } from "../../components/list-meta-picker";
import { Popover, PopoverContent, PopoverTrigger } from "../../components/ui";
import { resolvePropertyVisual } from "../../lib/property-defaults";
import { msg, t } from "../../locales";

export function SettingsSchemaPropRow({
  prop,
  idx,
  total,
  ru,
  typeOptions,
  newOption,
  onNewOptionChange,
  onUpdate,
  onMove,
  onRemove,
  onAddOption,
  onRemoveOption,
}: {
  prop: PropertyDefinition;
  idx: number;
  total: number;
  ru: boolean;
  typeOptions: [string, string][];
  newOption: string;
  onNewOptionChange: (val: string) => void;
  onUpdate: (patch: Partial<PropertyDefinition>) => void;
  onMove: (delta: -1 | 1) => void;
  onRemove: () => void;
  onAddOption: () => void;
  onRemoveOption: (optId: string) => void;
}) {
  const m = msg(ru);
  const [metaOpen, setMetaOpen] = useState(false);
  const visual = resolvePropertyVisual(prop);
  const hasCustomVisual = Boolean(prop.icon || prop.color);
  const iconBtnCls =
    "w-7 h-7 min-w-7 min-h-7 p-0 justify-center rounded-md text-muted hover:not-disabled:bg-hover hover:not-disabled:text-fg";

  return (
    <div className="flex flex-col gap-1.5 p-2 rounded-lg bg-subtle border border-edge">
      <div className="grid grid-cols-[auto_1fr_140px_auto_auto_auto] items-center gap-1.5 [&_input]:min-w-0 [&_input]:h-[30px] [&_input]:px-2 [&_input]:text-[13px]">
        <Popover open={metaOpen} onOpenChange={setMetaOpen}>
          <PopoverTrigger asChild>
            <button
              type="button"
              className={`${iconBtnCls} border border-edge bg-input`}
              title={m.settingsPropertyAppearance}
              aria-label={m.settingsPropertyAppearance}
            >
              {visual.emoji ? (
                <span className="inline-flex items-center justify-center w-[15px] h-[15px] text-[13px] leading-none shrink-0">{visual.emoji}</span>
              ) : (
                React.createElement(visual.Icon, {
                  style: visual.color ? { color: visual.color } : undefined,
                })
              )}
            </button>
          </PopoverTrigger>
          <PopoverContent
            className="w-[268px] p-2.5 flex flex-col gap-2"
            align="start"
            sideOffset={6}
            collisionPadding={12}
          >
            <ListMetaPicker
              ru={ru}
              icon={prop.icon ?? ""}
              color={prop.color ?? ""}
              onIcon={(icon) => onUpdate({ icon })}
              onColor={(color) => onUpdate({ color })}
            />
            {hasCustomVisual && (
              <button
                type="button"
                className="h-7 min-h-7 px-2 justify-center gap-1.5 text-[12px] rounded-md border border-edge text-fg-soft hover:bg-hover hover:text-fg"
                onClick={() => onUpdate({ icon: undefined, color: undefined })}
              >
                <RotateCcw size={12} />
                {m.settingsUseDefaultAppearance}
              </button>
            )}
          </PopoverContent>
        </Popover>

        <input
          aria-label={m.settingsPropertyName}
          value={prop.name}
          maxLength={80}
          onChange={(e) => onUpdate({ name: e.target.value })}
        />
        <Choice
          label={m.settingsPropertyType}
          value={prop.type}
          options={typeOptions}
          change={(v) => onUpdate({ type: v as PropertyType })}
          align="start"
        />
        <button
          type="button"
          className={iconBtnCls}
          disabled={idx === 0}
          title={m.viewsMoveUp}
          onClick={() => onMove(-1)}
        >
          <ArrowUp />
        </button>
        <button
          type="button"
          className={iconBtnCls}
          disabled={idx === total - 1}
          title={m.viewsMoveDown}
          onClick={() => onMove(1)}
        >
          <ArrowDown />
        </button>
        <button
          type="button"
          className="w-7 h-7 min-w-7 min-h-7 p-0 justify-center rounded-md text-muted hover:not-disabled:bg-danger-soft hover:not-disabled:text-danger"
          title={m.settingsDeleteProperty}
          onClick={onRemove}
        >
          <Trash2 />
        </button>
      </div>

      {prop.type === "files" && (
        <div className="flex flex-wrap items-center gap-[5px] pt-1">
          <Choice
            label={m.settingsFileCount}
            value={prop.multiple === false ? "single" : "multiple"}
            options={[
              ["multiple", m.settingsMultipleFiles],
              ["single", m.settingsSingleFile],
            ]}
            change={(v) => onUpdate({ multiple: v === "multiple" })}
          />
        </div>
      )}

      {(prop.type === "select" || prop.type === "multi_select") && (
        <div className="flex flex-col gap-1.5 pt-1">
          <input
            className="w-full h-7 px-[7px] text-[12px] rounded-md"
            placeholder={m.settingsOptionEnter}
            value={newOption}
            onChange={(e) => onNewOptionChange(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                onAddOption();
              }
            }}
          />
          {(prop.options ?? []).length > 0 && (
            <div className="flex flex-wrap items-center gap-[5px] pt-1">
              {(prop.options ?? []).map((opt) => (
                <span className="schemaOptionChip" key={opt.id}>
                  {opt.label}
                  <button
                    type="button"
                    aria-label={t(ru, "removeOptionLabel", { label: opt.label })}
                    onClick={() => onRemoveOption(opt.id)}
                  >
                    <X />
                  </button>
                </span>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
