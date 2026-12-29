import type { HTMLAttributes } from "react";

declare module "react" {
  namespace JSX {
    interface IntrinsicElements {
      "md-filled-button": HTMLAttributes<HTMLElement> & { disabled?: boolean; type?: "button" | "submit" | "reset" };
      "md-filled-tonal-button": HTMLAttributes<HTMLElement> & { disabled?: boolean; type?: "button" | "submit" | "reset" };
      "md-outlined-button": HTMLAttributes<HTMLElement> & { disabled?: boolean; type?: "button" | "submit" | "reset" };
      "md-text-button": HTMLAttributes<HTMLElement> & { disabled?: boolean; type?: "button" | "submit" | "reset" };
      "md-icon-button": HTMLAttributes<HTMLElement> & {
        disabled?: boolean;
        type?: "button" | "submit" | "reset";
        "aria-label"?: string;
        title?: string;
      };
      "md-fab": HTMLAttributes<HTMLElement> & {
        disabled?: boolean;
        variant?: "primary" | "secondary" | "tertiary" | "surface";
        size?: "small" | "medium" | "large";
        label: string;
        "aria-label"?: string;
        type?: "button" | "submit" | "reset";
      };
    }
  }
}

export {};
