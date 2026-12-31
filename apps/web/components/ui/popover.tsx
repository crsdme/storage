import * as React from "react";
import * as RadixPopover from "@radix-ui/react-popover";
import { cn } from "../../lib/cn";

export const Popover = RadixPopover.Root;
export const PopoverTrigger = RadixPopover.Trigger;
export const PopoverAnchor = RadixPopover.Anchor;
export const PopoverClose = RadixPopover.Close;

export const PICKER_TRIGGER_CLS = "min-w-[190px] max-w-[280px] justify-between";
export const PICKER_LABEL_CLS = "inline-flex items-center gap-1.5 min-w-0 truncate";
export const PICKER_MENU_CLS =
  "z-[90] w-[max(var(--radix-popover-trigger-width),240px)] max-w-[max(var(--radix-popover-trigger-width),min(340px,calc(100vw-24px)))] max-h-[320px] flex flex-col bg-popover border border-edge-strong rounded-[10px] shadow-[var(--ui-shadow)] overflow-hidden outline-none p-0";
export const PICKER_SEARCH_CLS =
  "flex items-center gap-[7px] py-2 px-2.5 border-b border-edge text-muted [&_svg]:w-3.5 [&_svg]:h-3.5 [&_svg]:flex-none [&_input]:flex-1 [&_input]:min-w-0 [&_input]:bg-transparent [&_input]:border-0 [&_input]:outline-0 [&_input]:text-fg [&_input]:text-[12.5px]";
export const PICKER_LIST_CLS = "overflow-y-auto p-1 flex flex-col gap-px";
export const PICKER_ITEM_CLS =
  "w-full min-h-7 py-1 px-2.5 gap-[7px] justify-start text-[12.5px] text-fg-soft rounded-md text-left hover:bg-hover hover:text-fg [&.active]:bg-hover [&.active]:text-fg [&_svg]:w-[13px] [&_svg]:h-[13px] [&_svg]:flex-none [&_svg]:text-muted [&>span:not(.filterSwatch)]:truncate [&>span:not(.filterSwatch)]:flex-1";
export const PICKER_SWATCH_CLS =
  "filterSwatch w-[9px] h-[9px] rounded-full flex-none inline-block";
export const PICKER_CHECK_CLS = "!text-accent";
export const PICKER_EMPTY_CLS = "p-3 text-center text-muted";
export const CHOICE_TRIGGER_CLS =
  "choice min-w-0 max-w-[65%] min-h-[34px] py-1.5 px-[9px] border border-edge-strong bg-subtle text-fg gap-[7px] [&_span]:truncate [&>svg:last-child]:w-[13px] [&>svg:last-child]:text-muted";
export const PROP_ROW_CLS =
  "prop flex items-center justify-between min-h-[35px] text-[13px] gap-3 [&>span]:flex [&>span]:items-center [&>span]:gap-[7px] [&>span]:text-fg-soft [&>span]:flex-none [&>span_svg]:text-muted";

export const PopoverContent = React.forwardRef<
  React.ComponentRef<typeof RadixPopover.Content>,
  React.ComponentPropsWithoutRef<typeof RadixPopover.Content>
>(({ className, align = "start", sideOffset = 6, collisionPadding = 12, ...props }, ref) => (
  <RadixPopover.Portal>
    <RadixPopover.Content
      ref={ref}
      align={align}
      sideOffset={sideOffset}
      collisionPadding={collisionPadding}
      className={cn("ui-popover", className)}
      {...props}
    />
  </RadixPopover.Portal>
));
PopoverContent.displayName = "PopoverContent";
