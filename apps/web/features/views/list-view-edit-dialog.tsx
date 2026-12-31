import React, { useEffect, useState } from "react";
import {
  ArrowDownAZ,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Clock3,
  Columns3,
  FileText,
  FileX,
  Image,
  LayoutGrid,
  List,
  Paperclip,
  Sparkles,
  Table2,
  Tag,
  Trash2,
  type LucideIcon,
} from "lucide-react";
import {
  listViewKinds,
  type Language,
  type LibrarySchema,
  type ListViewDefinition,
  type ListViewDueFilter,
  type ListViewKind,
  type ListViewStatusFilter,
} from "../../../../packages/contracts";
import {
  Button,
  Checkbox,
  Dialog,
  DialogBody,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "../../components/ui";
import { Choice } from "../../components/inputs";
import { FilterPicker, type FilterPickerOption } from "../../components/filter-picker";
import { getEntityTypes } from "../../lib/entity-types";
import { resolvePropertyVisual } from "../../lib/property-defaults";
import { msg, type MessageKey } from "../../locales";
import { allSchemaProperties, groupableProperties } from "./view-utils";

export const VIEW_KIND_ICONS: Record<ListViewKind, LucideIcon> = {
  list: List,
  table: Table2,
  board: Columns3,
  gallery: LayoutGrid,
  calendar: CalendarDays,
};

export const VIEW_KIND_LABELS: Record<ListViewKind, MessageKey> = {
  list: "viewKindList",
  table: "viewKindTable",
  board: "viewKindBoard",
  gallery: "viewKindGallery",
  calendar: "viewKindCalendar",
};

export function ListViewEditDialog({
  view,
  viewIndex,
  totalViews,
  canDelete,
  schema,
  lang,
  folderOptions,
  tags,
  onUpdate,
  onMove,
  onDelete,
  onClose,
}: {
  view: ListViewDefinition | null;
  viewIndex?: number;
  totalViews?: number;
  canDelete: boolean;
  schema?: LibrarySchema;
  lang: Language;
  folderOptions?: [string, string][];
  tags?: string[];
  onUpdate: (patch: Partial<ListViewDefinition>) => void;
  onMove?: (dir: -1 | 1) => void;
  onDelete: () => void;
  onClose: () => void;
}) {
  const ru = lang === "ru";
  const m = msg(ru);
  const [nameDraft, setNameDraft] = useState(view?.name ?? "");
  useEffect(() => {
    if (view) setNameDraft(view.name);
  }, [view?.id]);
  if (!view) return null;

  const entityTypes = getEntityTypes(schema, lang);
  const allProps = allSchemaProperties(schema, lang, view.entityTypeId);
  const groupProps = groupableProperties(schema, lang, view.entityTypeId);
  const visibleCols =
    view.visibleProps ??
    allProps.filter((p) => p.type !== "files").slice(0, 5).map((p) => p.id);

  function toggleColumn(propId: string) {
    const next = visibleCols.includes(propId)
      ? visibleCols.filter((x) => x !== propId)
      : [...visibleCols, propId];
    onUpdate({ visibleProps: next });
  }

  const entityOptions: FilterPickerOption[] = [
    { value: "", label: m.viewsAllTypes },
    ...entityTypes.map((et) => ({
      value: et.id,
      label: et.name,
      iconName: et.icon,
      iconColor: et.color,
    })),
  ];

  const groupOptions: FilterPickerOption[] = groupProps.map((p) => {
    const vis = resolvePropertyVisual(p);
    return {
      value: p.id,
      label: p.name,
      icon: vis.emoji ? undefined : vis.Icon,
      iconName: vis.emoji ? p.icon : undefined,
      iconColor: vis.color,
    };
  });

  const dueOptions: FilterPickerOption[] = [
    { value: "", label: m.viewsDueAll },
    { value: "today", label: m.viewsDueToday, swatch: "#f59e0b" },
    { value: "overdue", label: m.viewsDueOverdue, swatch: "#ef4444" },
    { value: "upcoming", label: m.viewsDueUpcoming, swatch: "#3b82f6" },
    { value: "none", label: m.viewsDueNone, swatch: "#71717a" },
  ];

  const statusOptions: FilterPickerOption[] = [
    { value: "", label: m.viewsAllStatuses },
    { value: "open", label: m.viewsOpen, swatch: "#f59e0b" },
    { value: "done", label: m.viewsCompleted, swatch: "#22c55e" },
  ];

  const fileOptions: FilterPickerOption[] = [
    { value: "", label: m.viewsAllTypes },
    { value: "any", label: m.viewsFileAny, icon: Paperclip },
    { value: "none", label: m.viewsFileNone, icon: FileX },
    { value: "image", label: m.viewsFileImages, icon: Image },
    { value: "pdf", label: m.viewsFilePdfs, icon: FileText },
  ];

  const tagOptions: FilterPickerOption[] = [
    { value: "", label: m.viewsAllTags },
    ...(tags ?? []).map((tag) => ({
      value: tag,
      label: "#" + tag,
      icon: Tag,
    })),
  ];

  const sortOptions: FilterPickerOption[] = [
    { value: "", label: m.sidebarDefault, icon: Sparkles },
    { value: "title", label: m.title, icon: ArrowDownAZ },
    { value: "updated", label: m.viewsUpdated, icon: Clock3 },
    ...allProps.map((p) => {
      const vis = resolvePropertyVisual(p);
      return {
        value: p.id,
        label: p.name,
        icon: vis.emoji ? undefined : vis.Icon,
        iconName: vis.emoji ? p.icon : undefined,
        iconColor: vis.color,
      };
    }),
  ];

  const fieldCls =
    "grid grid-cols-[92px_minmax(0,1fr)] items-center gap-2 text-[12.5px] text-muted [&_.choice]:w-full [&_.choice]:max-w-full [&_.choice]:justify-between";

  return (
    <Dialog open={!!view} onOpenChange={(open) => !open && onClose()}>
      <DialogContent
        className="w-[min(420px,92vw)]"
        closeLabel={m.close}
      >
        <DialogHeader>
          <DialogTitle>{m.viewsEditView}</DialogTitle>
        </DialogHeader>
        <DialogBody className="gap-3.5">
          <label className={fieldCls}>
            <span>{m.viewsName}</span>
            <input
              className="ui-input h-8 text-[13px]"
              value={nameDraft}
              autoFocus
              onChange={(e) => {
                const next = e.target.value;
                setNameDraft(next);
                if (next.trim()) onUpdate({ name: next });
              }}
              onBlur={() => {
                if (!nameDraft.trim()) setNameDraft(view.name);
              }}
            />
          </label>

          <div className="flex flex-col gap-1.5">
            <span className="text-[12.5px] text-[var(--muted)]">{m.viewsLayout}</span>
            <div className="grid grid-cols-[repeat(auto-fill,minmax(104px,1fr))] gap-1.5">
              {listViewKinds.map((k) => (
                <button
                  key={k}
                  type="button"
                  className={
                    "inline-flex items-center gap-1.5 h-8 px-2.5 rounded-[7px] border text-[12.5px] [&_svg]:w-3.5 [&_svg]:h-3.5 " +
                    (view.kind === k
                      ? "border-accent bg-accent-soft text-fg"
                      : "border-edge bg-subtle text-fg-soft")
                  }
                  onClick={() =>
                    onUpdate({
                      kind: k,
                      ...(k === "board" && !view.groupBy && groupProps[0]
                        ? { groupBy: groupProps[0].id }
                        : {}),
                    })
                  }
                >
                  {React.createElement(VIEW_KIND_ICONS[k])}
                  <span>{m[VIEW_KIND_LABELS[k]]}</span>
                </button>
              ))}
            </div>
          </div>

          <div className={fieldCls}>
            <span>{m.viewsEntityType}</span>
            <FilterPicker
              label={m.viewsEntityType}
              value={view.entityTypeId ?? ""}
              options={entityOptions}
              onChange={(v) => onUpdate({ entityTypeId: v || undefined })}
              russian={ru}
              align="end"
            />
          </div>

          {folderOptions && folderOptions.length > 0 && (
            <div className={fieldCls}>
              <span>{m.fileViewList}</span>
              <Choice
                label={m.fileViewList}
                value={view.folderFilter ?? ""}
                options={[
                  ["", m.viewsCurrentList],
                  ["__all__", m.viewsAllLibrary],
                  ...folderOptions.map(([k, label]): [string, string] => [
                    k,
                    k === "inbox" ? m.viewsUnsortedInbox : label,
                  ]),
                ]}
                change={(v) => onUpdate({ folderFilter: v || undefined })}
                folder
                align="end"
              />
            </div>
          )}

          <div className={fieldCls}>
            <span>{m.viewsStatus}</span>
            <FilterPicker label={m.viewsStatus} value={view.statusFilter ?? ""} options={statusOptions} onChange={(v) => onUpdate({ statusFilter: (v || undefined) as ListViewStatusFilter | undefined })} russian={ru} searchable={false} align="end" />
          </div>
          <div className={fieldCls}>
            <span>{m.viewsDueFilter}</span>
            <FilterPicker label={m.viewsDueFilter} value={view.dueFilter ?? ""} options={dueOptions} onChange={(v) => onUpdate({ dueFilter: (v || undefined) as ListViewDueFilter | undefined })} russian={ru} searchable={false} align="end" />
          </div>
          <div className={fieldCls}>
            <span>{m.viewsFileFilter}</span>
            <FilterPicker
              label={m.viewsFileFilter} value={view.fileFilter ?? ""} options={fileOptions}
              onChange={(v) => onUpdate({ fileFilter: v || undefined })} russian={ru} allowCustom
              customPlaceholder={m.viewsCustomExtPlaceholder}
              formatCustom={(raw) => { const clean = raw.trim().replace(/^\.+/, "").toLowerCase(); return clean ? { value: clean, label: "." + clean } : null; }}
              align="end"
            />
          </div>
          {tags && tags.length > 0 && (
            <div className={fieldCls}>
              <span>{m.viewsTag}</span>
              <FilterPicker label={m.viewsTag} value={view.tagFilter ?? ""} options={tagOptions} onChange={(v) => onUpdate({ tagFilter: v || undefined })} russian={ru} align="end" />
            </div>
          )}
          {onMove && totalViews !== undefined && totalViews > 1 && viewIndex !== undefined && (
            <div className={fieldCls}>
              <span>{m.viewsOrder}</span>
              <div className="flex items-center gap-1.5">
                <Button type="button" variant="ghost" size="icon-sm" title={m.viewsMoveLeft} disabled={viewIndex <= 0} onClick={() => onMove(-1)}>
                  <ChevronLeft className="w-3.5 h-3.5" />
                </Button>
                <span className="min-w-[42px] text-center text-[12px] text-[var(--muted)] tabular-nums">
                  {viewIndex + 1} / {totalViews}
                </span>
                <Button type="button" variant="ghost" size="icon-sm" title={m.viewsMoveRight} disabled={viewIndex >= totalViews - 1} onClick={() => onMove(1)}>
                  <ChevronRight className="w-3.5 h-3.5" />
                </Button>
              </div>
            </div>
          )}

          <div className={fieldCls}>
            <span>{m.viewsStarOnly}</span>
            <Checkbox checked={!!view.starOnly} onCheckedChange={(v) => onUpdate({ starOnly: v === true || undefined })} />
          </div>
          <div className={fieldCls}>
            <span>{m.viewsShowTodaySummary}</span>
            <Checkbox checked={!!view.showTodaySummary} onCheckedChange={(v) => onUpdate({ showTodaySummary: v === true || undefined })} />
          </div>

          {view.kind === "board" && groupProps.length > 0 && (
            <div className={fieldCls}>
              <span>{m.viewsGroupBy}</span>
              <FilterPicker
                label={m.viewsGroupBy}
                value={view.groupBy ?? groupProps[0].id}
                options={groupOptions}
                onChange={(v) => onUpdate({ groupBy: v })}
                russian={ru}
                align="end"
              />
            </div>
          )}

          <div className={fieldCls}>
            <span>{m.viewsSortBy}</span>
            <FilterPicker
              label={m.viewsSortBy}
              value={view.sortBy ?? ""}
              options={sortOptions}
              onChange={(v) => onUpdate({ sortBy: v || undefined })}
              russian={ru}
              align="end"
            />
          </div>

          {view.kind === "table" && allProps.length > 0 && (
            <div className="flex flex-col gap-1.5 pt-1.5 border-t border-edge text-[12.5px] text-muted">
              <span>{m.viewsColumns}</span>
              <div className="flex flex-col gap-1 max-h-[160px] overflow-y-auto">
                {allProps.map((p) => (
                  <label key={p.id} className="flex items-center gap-2 text-[12.5px] text-fg cursor-pointer">
                    <Checkbox
                      checked={visibleCols.includes(p.id)}
                      onCheckedChange={() => toggleColumn(p.id)}
                    />
                    <span>{p.name}</span>
                  </label>
                ))}
              </div>
            </div>
          )}
        </DialogBody>
        <DialogFooter className="justify-between">
          {canDelete ? (
            <Button
              type="button"
              variant="danger"
              size="sm"
              onClick={onDelete}
            >
              <Trash2 className="w-3.5 h-3.5" />
              {m.viewsDeleteView}
            </Button>
          ) : (
            <span />
          )}
          <Button type="button" variant="primary" size="sm" onClick={onClose}>
            {m.done}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
