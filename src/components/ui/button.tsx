import { cn } from "@/lib/utils";
import { cva, type VariantProps } from "class-variance-authority";
import * as React from "react";
import { Slot } from "@radix-ui/react-slot";

const buttonVariants = cva(
  "inline-flex cursor-pointer items-center justify-center whitespace-nowrap text-sm font-semibold transition-[color,background-color,box-shadow,transform] duration-200 active:scale-[0.98] motion-reduce:transform-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        default: "",
        destructive: "m3-danger-button",
        outline: "",
        secondary: "",
        ghost: "",
        link: "underline underline-offset-4",
      },
      size: {
        default: "h-11 min-w-11 px-5",
        sm: "h-10 min-w-10 px-4 text-sm",
        lg: "h-12 min-w-12 px-6",
        icon: "h-11 w-11 min-w-11 p-0",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean;
}

const tagForVariant = {
  default: "md-filled-button",
  destructive: "md-filled-button",
  outline: "md-outlined-button",
  secondary: "md-filled-tonal-button",
  ghost: "md-text-button",
  link: "md-text-button",
} as const;

const Button = React.forwardRef<HTMLElement, ButtonProps>(
  ({ className, variant = "default", size = "default", asChild = false, children, type = "button", ...props }, ref) => {
    const resolvedVariant = variant ?? "default";
    const resolvedSize = size ?? "default";
    if (asChild) {
      return <Slot className={cn(buttonVariants({ variant: resolvedVariant, size: resolvedSize, className }))} {...props} ref={ref as React.Ref<HTMLElement>}>{children}</Slot>;
    }

    const tag = resolvedSize === "icon" ? "md-icon-button" : tagForVariant[resolvedVariant];
    let iconSlotted = false;
    const content = resolvedSize === "icon" ? children : React.Children.map(children, (child) => {
      if (iconSlotted || !React.isValidElement(child)) return child;
      const typeName = child.type;
      const isGraphic = typeName === "svg" || (typeof typeName === "object" && typeName !== React.Fragment);
      if (!isGraphic) return child;
      iconSlotted = true;
      return React.cloneElement(child as React.ReactElement<{ slot?: string }>, { slot: "icon" });
    });

    return React.createElement(tag, {
      ...props,
      ref: ref as React.Ref<HTMLElement>,
      className: cn(buttonVariants({ variant: resolvedVariant, size: resolvedSize, className })),
      type,
    }, content);
  }
);
Button.displayName = "Button";

export { Button, buttonVariants };
