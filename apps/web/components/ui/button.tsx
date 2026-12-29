import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "../../lib/cn";

export const buttonVariants = cva("ui-btn", {
  variants: {
    variant: {
      default: "",
      primary: "ui-btn-primary",
      ghost: "ui-btn-ghost",
      outline: "ui-btn-outline",
      danger: "ui-btn-danger",
    },
    size: {
      md: "",
      sm: "ui-btn-sm",
      icon: "ui-btn-icon",
      "icon-sm": "ui-btn-icon-sm",
    },
  },
  defaultVariants: {
    variant: "default",
    size: "md",
  },
});

export type ButtonProps = React.ButtonHTMLAttributes<HTMLButtonElement> &
  VariantProps<typeof buttonVariants>;

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, type = "button", ...props }, ref) => (
    <button
      ref={ref}
      type={type}
      className={cn(buttonVariants({ variant, size }), className)}
      {...props}
    />
  ),
);
Button.displayName = "Button";
