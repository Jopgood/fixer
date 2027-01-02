import { CircleCheckIcon, InfoIcon, Loader2Icon, OctagonXIcon, TriangleAlertIcon } from "lucide-react";
import { useRef } from "react";
import { Toaster as Sonner, type ToasterProps } from "sonner";

import { useToastSwipe } from "@/hooks/use-toast-swipe";

/**
 * shadcn's Toaster reads the theme from next-themes. Fixer has no theme
 * switcher yet: the theme is the `dark` class on <html>, so read that.
 */
const Toaster = ({ ...props }: ToasterProps) => {
  const ref = useRef<HTMLElement>(null);
  useToastSwipe(ref);
  const theme = document.documentElement.classList.contains("dark") ? "dark" : "light";

  return (
    <Sonner
      ref={ref}
      theme={theme}
      className="toaster group"
      icons={{
        success: <CircleCheckIcon className="size-4" />,
        info: <InfoIcon className="size-4" />,
        warning: <TriangleAlertIcon className="size-4" />,
        error: <OctagonXIcon className="size-4" />,
        loading: <Loader2Icon className="size-4 animate-spin" />,
      }}
      style={
        {
          "--normal-bg": "var(--popover)",
          "--normal-text": "var(--popover-foreground)",
          "--normal-border": "var(--border)",
          "--border-radius": "var(--radius)",
        } as React.CSSProperties
      }
      {...props}
    />
  );
};

export { Toaster };
