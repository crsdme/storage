# Storage UI Kit (`apps/web/components/ui/`)

Единый набор базовых примитивов в стиле **shadcn/ui** поверх **Radix UI + Tailwind v4 + `cva` + `cn()`**.
Все токены и анимации (`data-state="open"|"closed"`) живут в [`apps/web/styles/ui-kit.css`](../apps/web/styles/ui-kit.css).

## Правила использования

1. **Новые модалки, меню, поповеры, селекты, поля и кнопки** собирай из `apps/web/components/ui` (`import { Button, Dialog, Input, Field } from "../../components/ui"`).
2. **Не импортируй `@radix-ui/*` напрямую** из `features/` — только через обёртки в `components/ui/`.
3. **Слои `z-index` фиксированы** в `styles/ui-kit.css`: `--z-dropdown: 70` < `--z-sheet: 80` < `--z-dialog: 90` < `--z-popover: 120` < `--z-tooltip: 140`. Выпадающие списки и поповеры всегда открываются поверх модалок.
4. **Тексты** — только через `apps/web/locales` (`msg(lang).key` / `t(lang, key, params)`).

## Примитивы

| Компонент | Файл | Варианты / назначение |
|---|---|---|
| `Button` | `ui/button.tsx` | `variant`: `default \| primary \| ghost \| outline \| danger`; `size`: `md \| sm \| icon \| icon-sm` |
| `Input`, `Textarea`, `Field` | `ui/input.tsx` | Единые текстовые поля и обёртка поля с `<label>` |
| `Dialog`, `DialogContent`, `DialogHeader`, `DialogTitle`, `DialogDescription`, `DialogBody`, `DialogFooter` | `ui/dialog.tsx` | Модальные окна с backdrop blur, фокус-трапом, `Esc` и анимациями открытия/закрытия |
| `Sheet`, `SheetContent`, `SheetTitle` | `ui/sheet.tsx` | Выдвижные боковые панели справа |
| `Popover`, `PopoverTrigger`, `PopoverContent` | `ui/popover.tsx` | Всплывающие панели (всегда выше `Dialog`) |
| `Select`, `SelectTrigger`, `SelectContent`, `SelectItem`, `SelectValue` | `ui/select.tsx` | Выпадающие списки (портал выше `Dialog`) |
| `Combobox` | `ui/combobox.tsx` | Селект с поиском и вложенностью (`depth`) для списков/папок |
| `DropdownMenu`, `DropdownMenuItem`, `DropdownMenuSeparator` | `ui/dropdown-menu.tsx` | Меню действий по клику |
| `ContextMenu`, `ContextMenuItem`, `ContextMenuSeparator` | `ui/context-menu.tsx` | Контекстное меню по ПКМ |
| `Checkbox` | `ui/checkbox.tsx` | Флажок Radix |
| `Badge` | `ui/badge.tsx` | `variant`: `default \| muted \| accent \| danger` |
| `Tabs`, `TabsList`, `TabsTrigger`, `TabsContent` | `ui/tabs.tsx` | Вкладки |
| `TooltipProvider`, `Tooltip`, `TooltipTrigger`, `TooltipContent` | `ui/tooltip.tsx` | Подсказки |
| `VirtualList` | `ui/virtual-list.tsx` | Виртуализация длинных списков (>60 элементов) на `@tanstack/react-virtual` |
| `ColorMenu` | `ui/color-menu.tsx` | Выпадающее меню выбора цвета (`variant`: `default \| ghost`, опциональный custom hex) |
| `RightPanelGrip` | `ui/right-panel-grip.tsx` | Ручка ресайза единой правой панели (`320px..78vw`) |
