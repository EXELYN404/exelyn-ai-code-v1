import * as React from "react"

import { cn } from "@/lib/utils"

function Textarea({ className, ...props }: React.ComponentProps<"textarea">) {
  return (
    <textarea
      data-slot="textarea"
      className={cn(
        "flex field-sizing-content min-h-16 w-full rounded-xl border border-white/10 bg-black/20 px-3 py-2.5 text-base text-foreground shadow-[inset_0_1px_0_rgba(255,255,255,0.03)] backdrop-blur-md transition-all outline-none placeholder:text-muted-foreground/80 focus-visible:border-white/20 focus-visible:ring-3 focus-visible:ring-white/10 disabled:cursor-not-allowed disabled:bg-white/[0.03] disabled:opacity-50 aria-invalid:border-destructive/50 aria-invalid:ring-3 aria-invalid:ring-destructive/20 md:text-sm",
        className
      )}
      {...props}
    />
  )
}

export { Textarea }
