import { useId } from 'react'

import { cx } from '../lib/cx'

// Vllora brand mark: gold "V" monogram with the leaf flourish, drawn as vector
// so it stays crisp at any size and picks up the gold gradient from the theme.

export function VlloraMark({ className }: { className?: string }) {
  const id = useId()
  return (
    <svg viewBox="0 0 64 64" className={className} role="img" aria-label="Vllora">
      <defs>
        <linearGradient id={`${id}-gold`} x1="0.1" y1="0" x2="0.9" y2="1">
          <stop offset="0" stopColor="#f4e0a1" />
          <stop offset="0.42" stopColor="#cfa94f" />
          <stop offset="0.72" stopColor="#b6902f" />
          <stop offset="1" stopColor="#8f6d1d" />
        </linearGradient>
        <linearGradient id={`${id}-leaf`} x1="0" y1="0" x2="0.6" y2="1">
          <stop offset="0" stopColor="#fbeec2" />
          <stop offset="0.6" stopColor="#e0bf6a" />
          <stop offset="1" stopColor="#bd9739" />
        </linearGradient>
      </defs>
      <path d="M3 5h11.6L32 47 49.4 5H61L37.2 59H26.8L3 5Z" fill={`url(#${id}-gold)`} />
      <path
        d="M61.5 2.6c2.6 11.4-4.6 22.6-17 28.2 2.4-11.4 7.6-21 17-28.2Z"
        fill={`url(#${id}-leaf)`}
      />
    </svg>
  )
}

export function VlloraLockup({ className }: { className?: string }) {
  return (
    <div className={cx('flex items-center gap-3', className)}>
      <span className="grid size-10 shrink-0 place-items-center rounded-[12px] bg-wine shadow-[inset_0_1px_0_rgb(255_255_255/0.14),0_1px_2px_rgb(42_22_27/0.25)]">
        <VlloraMark className="size-6" />
      </span>
      <span className="leading-none">
        <span className="block font-serif text-[19px] font-semibold leading-none tracking-[0.14em] text-fg">VLLORA</span>
        <span className="mt-1.5 block text-[9.5px] font-semibold leading-none tracking-[0.42em] text-faint">STUDIO</span>
      </span>
    </div>
  )
}
