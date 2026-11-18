import { cloneElement, isValidElement, type ReactElement, type ReactNode } from "react";
import { cn } from "@/lib/utils";

/** Minimal "asChild" helper: merges className into the single child element. */
export function Slot({ className, children }: { className?: string; children?: ReactNode }) {
  if (!isValidElement(children)) return <>{children}</>;
  const child = children as ReactElement<{ className?: string }>;
  return cloneElement(child, { className: cn(className, child.props.className) });
}
