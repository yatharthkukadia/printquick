import * as React from "react";
import { cn } from "./cn";

const Progress = React.forwardRef(({ className, value, ...props }, ref) => (
  <div
    ref={ref}
    className={cn("relative h-2 w-full overflow-hidden rounded-full bg-gray-200", className)}
    {...props}
  >
    <div
      className="h-full bg-indigo-600 transition-[width]"
      style={{ width: `${value || 0}%` }}
    />
  </div>
));
Progress.displayName = "Progress";

export { Progress };
