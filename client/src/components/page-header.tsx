import type { ReactNode } from 'react'

export function PageHeader({
  title,
  description,
  actions,
  divider = true,
}: {
  title: string
  description?: string
  actions?: ReactNode
  divider?: boolean
}) {
  return (
    <div className={`flex flex-wrap items-end justify-between gap-6 mb-8 ${divider ? 'pb-6 border-b border-white/[0.08]' : ''}`}>
      <div className="min-w-0 space-y-1.5">
        <h1 className="text-3xl font-semibold tracking-[-0.03em] text-foreground">{title}</h1>
        {description && (
          <p className="max-w-2xl text-sm leading-relaxed text-muted-foreground">{description}</p>
        )}
      </div>
      {actions && <div className="flex max-w-full flex-wrap items-center gap-2 shrink-0">{actions}</div>}
    </div>
  )
}
