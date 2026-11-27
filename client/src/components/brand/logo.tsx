import { useId } from 'react'

type MarkProps = {
  className?: string
  size?: number
}

export function ExelynMark({ className, size = 24 }: MarkProps) {
  const id = useId().replace(/:/g, '')
  const silver = `loomSilverIcon-${id}`
  const sub = `loomSubIcon-${id}`
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 64 64"
      width={size}
      height={size}
      fill="none"
      className={className}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={silver} x1="8" y1="8" x2="56" y2="56" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#F5F5F7" />
          <stop offset="100%" stopColor="#71717A" />
        </linearGradient>
        <linearGradient id={sub} x1="56" y1="8" x2="8" y2="56" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#A1A1AA" />
          <stop offset="100%" stopColor="#3F3F46" />
        </linearGradient>
      </defs>
      <g transform="translate(4, 4)">
        <path d="M12 16 C12 8, 24 8, 28 16 L44 40 C48 48, 36 48, 32 40 Z" fill={`url(#${silver})`} />
        <path d="M12 40 C12 48, 24 48, 28 40 L44 16 C48 8, 36 8, 32 16 Z" fill={`url(#${sub})`} />
        <rect x="6" y="23" width="10" height="10" rx="5" fill="#F5F5F7" />
        <rect x="40" y="23" width="10" height="10" rx="5" fill="#A1A1AA" />
      </g>
    </svg>
  )
}

type WordmarkProps = {
  className?: string
  height?: number
}

export function ExelynWordmark({ className, height = 32 }: WordmarkProps) {
  const id = useId().replace(/:/g, '')
  const silver = `loomSilver-${id}`
  const sub = `loomSub-${id}`
  const width = Math.round((height * 380) / 80)
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 380 80"
      width={width}
      height={height}
      fill="none"
      className={className}
      role="img"
      aria-label="EXELYN AI"
    >
      <defs>
        <linearGradient id={silver} x1="10" y1="10" x2="66" y2="66" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#F5F5F7" />
          <stop offset="100%" stopColor="#71717A" />
        </linearGradient>
        <linearGradient id={sub} x1="66" y1="10" x2="10" y2="66" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#A1A1AA" />
          <stop offset="100%" stopColor="#3F3F46" />
        </linearGradient>
      </defs>
      <g transform="translate(12, 12)">
        <path d="M12 16 C12 8, 24 8, 28 16 L44 40 C48 48, 36 48, 32 40 Z" fill={`url(#${silver})`} />
        <path d="M12 40 C12 48, 24 48, 28 40 L44 16 C48 8, 36 8, 32 16 Z" fill={`url(#${sub})`} />
        <rect x="6" y="23" width="10" height="10" rx="5" fill="#F5F5F7" />
        <rect x="40" y="23" width="10" height="10" rx="5" fill="#A1A1AA" />
      </g>
      <text
        x="78"
        y="51"
        fontFamily="'Geist Variable', 'Inter', -apple-system, BlinkMacSystemFont, sans-serif"
        fontSize="34"
        fontWeight="700"
        letterSpacing="3.2"
        fill="currentColor"
      >
        EXELYN <tspan fill="#71717A" fontWeight="400">AI</tspan>
      </text>
    </svg>
  )
}
