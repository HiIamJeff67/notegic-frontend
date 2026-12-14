import { cn } from "@lib/classname/cn";
import type { ComponentProps, ReactNode } from "react";

interface FunctionBarProps extends Omit<ComponentProps<"header">, "children"> {
  start?: ReactNode;
  end?: ReactNode;
}

// The hairline is an inset shadow so the bar keeps a 4px inset on every side;
// the end row reclaims that inset so a scrolled control keeps its offset focus ring.
const FunctionBar = ({ start, end, className, ...props }: FunctionBarProps) => (
  <header
    data-slot="function-bar"
    className={cn(
      "flex h-(--density-bar-height) w-full min-w-0 shrink-0 items-center justify-between gap-1 border-b border-border bg-inset/75 p-1 backdrop-blur-md",
      className
    )}
    {...props}
  >
    <div className="flex min-w-0 items-center gap-1">{start}</div>
    <div className="-m-1 flex min-w-0 items-center gap-1 overflow-x-auto overflow-y-hidden overscroll-x-contain p-1 [scrollbar-width:none]">
      {end}
    </div>
  </header>
);

export default FunctionBar;
