import React from "react";
import { cn } from "../../lib/cn";

export function SettingStack({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={cn("flex flex-col gap-3", className)} {...props} />;
}

export function SettingCard({
  className,
  ...props
}: React.HTMLAttributes<HTMLElement>) {
  return (
    <section
      className={cn(
        "flex flex-col gap-2.5 px-4 py-3.5 my-2 border border-edge rounded-[11px] bg-surface [&_h4]:!m-0 [&_h4]:flex [&_h4]:items-center [&_h4]:gap-2 [&_h4]:text-[14.5px] [&_h4]:font-medium [&_h4]:text-fg [&_h4_svg]:w-4 [&_h4_svg]:h-4 [&_h4_svg]:shrink-0 [&_h4_svg]:text-muted [&_small]:!m-0 [&_small]:leading-[1.5] [&_p]:!m-0",
        className,
      )}
      {...props}
    />
  );
}

export function SettingCardHead({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={cn("flex flex-col gap-1", className)} {...props} />;
}

export function SettingPath({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn(
        "px-2.5 py-[7px] rounded-[7px] bg-subtle border border-edge text-fg-soft text-[12.5px] font-mono break-words",
        className,
      )}
      {...props}
    />
  );
}

export function SettingActions({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn(
        "flex items-center flex-wrap gap-2 [&_button]:gap-[7px] [&_button]:px-3 [&_button]:py-[7px] [&_button]:border [&_button]:border-edge [&_button]:rounded-lg [&_button]:bg-subtle [&_button]:text-fg [&_button]:text-[13px] [&_button:hover:not(:disabled)]:bg-hover [&_button:hover:not(:disabled)]:border-edge-strong [&_button.primary]:bg-primary [&_button.primary]:border-primary [&_button.primary]:text-primary-fg [&_button.primary:hover:not(:disabled)]:bg-primary-hover [&_button.primary:hover:not(:disabled)]:border-primary-hover [&_button.primary:hover:not(:disabled)]:text-primary-fg",
        className,
      )}
      {...props}
    />
  );
}

export const SETTING_LABEL_CLS =
  "inline-flex items-center gap-[9px] min-w-0 [&_svg]:text-muted [&_svg]:shrink-0";

export const SHORTCUT_KEY_BTN_CLS =
  "p-0 min-h-0 rounded-md bg-transparent hover:bg-transparent focus-visible:outline-none [&_kbd]:inline-flex [&_kbd]:items-center [&_kbd]:px-2 [&_kbd]:py-1 [&_kbd]:text-fg-soft [&_kbd]:border [&_kbd]:border-edge-strong [&_kbd]:bg-subtle [&_kbd]:rounded-md [&_kbd]:text-[11.5px] [&_kbd]:font-normal [&_kbd]:leading-[1.2] [&_kbd]:transition-colors hover:[&_kbd]:text-fg hover:[&_kbd]:border-accent hover:[&_kbd]:bg-hover aria-pressed:[&_kbd]:border-accent aria-pressed:[&_kbd]:text-fg aria-pressed:[&_kbd]:bg-accent-soft";
