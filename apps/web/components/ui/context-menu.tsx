import * as React from "react";
import * as RadixContext from "@radix-ui/react-context-menu";
import { cn } from "../../lib/cn";

export const ContextMenu = RadixContext.Root;
export const ContextMenuTrigger = RadixContext.Trigger;
export const ContextMenuGroup = RadixContext.Group;

export const ContextMenuContent = React.forwardRef<
  React.ComponentRef<typeof RadixContext.Content>,
  React.ComponentPropsWithoutRef<typeof RadixContext.Content>
>(({ className, collisionPadding = 12, ...props }, ref) => (
  <RadixContext.Portal>
    <RadixContext.Content
      ref={ref}
      collisionPadding={collisionPadding}
      className={cn("ui-menu", className)}
      {...props}
    />
  </RadixContext.Portal>
));
ContextMenuContent.displayName = "ContextMenuContent";

export const ContextMenuItem = React.forwardRef<
  React.ComponentRef<typeof RadixContext.Item>,
  React.ComponentPropsWithoutRef<typeof RadixContext.Item> & { danger?: boolean }
>(({ className, danger, ...props }, ref) => (
  <RadixContext.Item
    ref={ref}
    data-danger={danger || undefined}
    className={cn("ui-menu-item", className)}
    {...props}
  />
));
ContextMenuItem.displayName = "ContextMenuItem";

export const ContextMenuSeparator = React.forwardRef<
  React.ComponentRef<typeof RadixContext.Separator>,
  React.ComponentPropsWithoutRef<typeof RadixContext.Separator>
>(({ className, ...props }, ref) => (
  <RadixContext.Separator ref={ref} className={cn("ui-menu-sep", className)} {...props} />
));
ContextMenuSeparator.displayName = "ContextMenuSeparator";
