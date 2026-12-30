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

  return (
    <div className="schemaPropItem">
      <div className="schemaPropRow">
        <Popover open={metaOpen} onOpenChange={setMetaOpen}>
          <PopoverTrigger asChild>
            <button
              type="button"
              className="schemaIconBtn schemaPropGlyphBtn"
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
            className="schemaPropMetaPopover"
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
                className="schemaResetVisualBtn"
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
          className="schemaIconBtn"
          disabled={idx === 0}
          title={m.viewsMoveUp}
          onClick={() => onMove(-1)}
        >
          <ArrowUp />
        </button>
        <button
          type="button"
          className="schemaIconBtn"
          disabled={idx === total - 1}
          title={m.viewsMoveDown}
          onClick={() => onMove(1)}
        >
          <ArrowDown />
        </button>
        <button
          type="button"
          className="schemaIconBtn danger"
          title={m.settingsDeleteProperty}
          onClick={onRemove}
        >
          <Trash2 />
        </button>
      </div>

      {prop.type === "files" && (
        <div className="schemaOptionsRow">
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
        <div className="schemaOptionsBlock">
          <input
            className="schemaOptionInput schemaOptionTopInput"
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
            <div className="schemaOptionsRow">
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
