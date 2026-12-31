import * as React from "react";
import * as RadixDialog from "@radix-ui/react-dialog";
import { X } from "lucide-react";
import { cn } from "../../lib/cn";
import { Button } from "./button";

export function Dialog({
  modal = false,
  ...props
}: React.ComponentPropsWithoutRef<typeof RadixDialog.Root>) {
  return <RadixDialog.Root modal={modal} {...props} />;
}
export const DialogTrigger = RadixDialog.Trigger;
export const DialogClose = RadixDialog.Close;

export const DialogContent = React.forwardRef<
  React.ComponentRef<typeof RadixDialog.Content>,
  React.ComponentPropsWithoutRef<typeof RadixDialog.Content> & {
    hideClose?: boolean;
    closeLabel?: string;
  }
>(({ className, children, hideClose, closeLabel = "Close", onInteractOutside, onPointerDownOutside, ...props }, ref) => {
  const isPopperTarget = (target: EventTarget | null) =>
    target instanceof Element && !!target.closest("[data-radix-popper-content-wrapper]");
  return (
    <RadixDialog.Portal>
      <RadixDialog.Close asChild>
        <div className="ui-dialog-overlay" aria-hidden="true" />
      </RadixDialog.Close>
      <RadixDialog.Content
        ref={ref}
        className={cn("ui-dialog-content", className)}
        onPointerDownOutside={(e) => {
          if (isPopperTarget(e.target)) {
            e.preventDefault();
            return;
          }
          onPointerDownOutside?.(e);
        }}
        onInteractOutside={(e) => {
          if (isPopperTarget(e.target)) {
            e.preventDefault();
            return;
          }
          onInteractOutside?.(e);
        }}
        {...props}
      >
        {children}
        {!hideClose && (
          <RadixDialog.Close asChild>
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label={closeLabel}
              className="absolute top-3 right-3"
            >
              <X />
            </Button>
          </RadixDialog.Close>
        )}
      </RadixDialog.Content>
    </RadixDialog.Portal>
  );
});
DialogContent.displayName = "DialogContent";

export function DialogHeader({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={cn("ui-dialog-header", className)} {...props} />;
}

export const DialogTitle = React.forwardRef<
  React.ComponentRef<typeof RadixDialog.Title>,
  React.ComponentPropsWithoutRef<typeof RadixDialog.Title>
>(({ className, ...props }, ref) => (
  <RadixDialog.Title ref={ref} className={cn("ui-dialog-title", className)} {...props} />
));
DialogTitle.displayName = "DialogTitle";

export const DialogDescription = React.forwardRef<
  React.ComponentRef<typeof RadixDialog.Description>,
  React.ComponentPropsWithoutRef<typeof RadixDialog.Description>
>(({ className, ...props }, ref) => (
  <RadixDialog.Description
    ref={ref}
    className={cn("ui-dialog-desc", className)}
    {...props}
  />
));
DialogDescription.displayName = "DialogDescription";

export function DialogBody({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={cn("ui-dialog-body", className)} {...props} />;
}

export function DialogFooter({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={cn("ui-dialog-footer", className)} {...props} />;
}

export const MODAL_BACKDROP_CLS =
  "folderModalBackdrop fixed inset-0 z-[60] grid place-items-center bg-black/55 backdrop-blur-[6px] animate-[modalFadeIn_140ms_ease-out] [&.closing]:animate-[modalFadeOut_130ms_ease-in_forwards] [&.closing]:pointer-events-none [.motionless_&]:!animate-none";

export const MODAL_DIALOG_CLS =
  "folderModalDialog w-[min(420px,92vw)] max-h-[min(560px,88vh)] bg-popover border border-edge-strong rounded-xl flex flex-col overflow-hidden shadow-[var(--ui-shadow)] animate-[modalPopIn_160ms_cubic-bezier(0.16,1,0.3,1)] [.folderModalBackdrop.closing_&]:animate-[modalPopOut_130ms_ease-in_forwards] [.motionless_&]:!animate-none [&>header]:h-[46px] [&>header]:flex [&>header]:items-center [&>header]:gap-2 [&>header]:pl-4 [&>header]:pr-3 [&>header]:border-b [&>header]:border-edge [&>header]:text-[13.5px] [&>header]:text-fg [&>header_.actions]:ml-auto [&_.form]:pt-4 [&_.form]:px-[18px] [&_.form]:pb-3.5 [&_.form]:gap-3 [&_.form]:overflow-auto [&_.form_.itemTitle]:text-[15px] [&_.form_.itemTitle]:font-medium [&_.form_.itemTitle]:py-2 [&_.form_.itemTitle]:px-2.5 [&_.form_.itemTitle]:bg-input [&_.form_.itemTitle]:border [&_.form_.itemTitle]:border-edge-strong [&_.form_.itemTitle]:rounded-lg [&_.form_.itemTitle:focus]:border-accent [&_.form_textarea]:min-h-[88px] [&_.form_textarea]:py-2 [&_.form_textarea]:px-2.5 [&_.form_textarea]:bg-input [&_.form_textarea]:border [&_.form_textarea]:border-edge-strong [&_.form_textarea]:rounded-lg [&_.form>.actions]:w-full [&_.form>.actions]:self-stretch [&_.form>.actions]:mt-1 [&_.form>.actions]:pt-3 [&_.form>.actions]:border-t [&_.form>.actions]:border-edge [&_.form>.actions]:justify-end [&_.form>.actions]:gap-2";

export const RIGHT_SHEET_CLS =
  "fixed top-[var(--bar-height,40px)] right-0 bottom-0 m-0 max-h-none border-0 border-t border-l border-edge rounded-none z-[35] w-[var(--right-panel-width,clamp(360px,28vw,440px))] max-w-[78vw] min-w-[320px] max-[860px]:w-[min(100vw,460px)] max-[860px]:max-w-[100vw] max-[860px]:min-w-0 flex flex-col overflow-hidden bg-surface text-fg shadow-[var(--shadow-panel)] animate-[sheetSlideIn_150ms_cubic-bezier(0.16,1,0.3,1)] will-change-[transform,opacity] [&.closing]:animate-[sheetSlideOut_135ms_ease-in_forwards] [&.closing]:pointer-events-none [.motionless_&]:!animate-none [&_.form]:overflow-y-auto [&_.form]:overflow-x-hidden [&_.form]:[scrollbar-gutter:stable] [&_.form::-webkit-scrollbar]:w-1.5 [&_.form]:flex-1 [&_.form]:min-h-0 [&_.form]:py-[18px] [&_.form]:px-5 [&_.form]:gap-3.5 [&_.form>*]:shrink-0 [&_.form_.itemTitle]:text-[22px] [&_.form_.itemTitle]:font-semibold [&_.form_.itemTitle]:tracking-[-0.04em] [&_.form_.itemTitle]:py-1.5 [&_.form_.itemTitle]:px-0 [&_.form_.itemTitle]:border-0 [&_.form_.itemTitle]:bg-transparent [&_.form_.itemTitle]:rounded-none [&_.form_.itemTitle]:outline-none [&_.form_textarea]:min-h-[132px] [&_.form_textarea]:leading-[1.65] [&_.form_textarea]:p-[13px] [&_.form_textarea]:bg-input [&_.form_textarea]:border-edge-strong [&_.form_textarea]:shrink-0 [&_.form_textarea:focus-visible]:outline [&_.form_textarea:focus-visible]:outline-1 [&_.form_textarea:focus-visible]:outline-accent [&_.form>.actions]:mt-auto [&_.form>.actions]:-mx-5 [&_.form>.actions]:-mb-[18px] [&_.form>.actions]:py-2.5 [&_.form>.actions]:px-4 [&_.form>.actions]:h-14 [&_.form>.actions]:sticky [&_.form>.actions]:-bottom-[18px] [&_.form>.actions]:justify-end [&_.form>.actions]:gap-2 [&_.form>.actions]:bg-surface [&_.form>.actions]:border-t [&_.form>.actions]:border-edge [&_.form_.actions_button]:min-h-[34px] [&_.form_.actions_button]:h-[34px] [&_.form_.actions_button]:px-4 [&_.form_.actions_button]:rounded-lg";

export const RIGHT_SHEET_HEADER_CLS =
  "h-[46px] pl-4 pr-3 border-b border-edge flex items-center gap-2 flex-none text-[13px] text-fg-soft [&>svg]:w-[15px] [&>svg]:h-[15px] [&>svg]:text-muted [&>svg]:flex-none [&_.actions]:ml-auto [&_.actions]:flex [&_.actions]:items-center [&_.actions]:gap-1 [&_.actions_button]:w-7 [&_.actions_button]:h-7 [&_.actions_button]:min-w-7 [&_.actions_button]:min-h-7 [&_.actions_button]:p-0 [&_.actions_button]:justify-center [&_.actions_button]:rounded-[7px] [&_.actions_button]:text-fg-soft [&_.actions_button:hover]:bg-hover [&_.actions_button:hover]:text-fg";
