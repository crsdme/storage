import * as React from "react";
import { cn } from "../../lib/cn";

export type InputProps = React.InputHTMLAttributes<HTMLInputElement>;

export const Input = React.forwardRef<HTMLInputElement, InputProps>(
  ({ className, ...props }, ref) => (
    <input ref={ref} className={cn("ui-input", className)} {...props} />
  ),
);
Input.displayName = "Input";

export type TextareaProps = React.TextareaHTMLAttributes<HTMLTextAreaElement>;

export const Textarea = React.forwardRef<HTMLTextAreaElement, TextareaProps>(
  ({ className, ...props }, ref) => (
    <textarea ref={ref} className={cn("ui-textarea", className)} {...props} />
  ),
);
Textarea.displayName = "Textarea";

export function Field({
  label,
  htmlFor,
  className,
  children,
}: {
  label?: React.ReactNode;
  htmlFor?: string;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <div className={cn("ui-field", className)}>
      {label && (
        <label htmlFor={htmlFor} className="ui-field-label">
          {label}
        </label>
      )}
      {children}
    </div>
  );
}
