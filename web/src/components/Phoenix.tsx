const SRC = `${import.meta.env.BASE_URL}brand/phoenix-hero.webp`

/** The New Era phoenix (phoenix-hero.webp: the logo with its faint background haze removed), built from one image in three clipped layers: the wings beat around their shoulders. */
export function Phoenix({ className = '' }: { className?: string }) {
  return (
    <div className={`phoenix relative aspect-[1040/656] ${className}`} role="img" aria-label="Semurğ: New Era qaqnusi">
      <span className="phoenix-glow absolute inset-0" aria-hidden="true" />
      <div className="phoenix-bob absolute inset-0" aria-hidden="true">
        <img src={SRC} alt="" width={1040} height={656} decoding="async" className="phoenix-wing phoenix-left absolute inset-0 h-full w-full" />
        <img src={SRC} alt="" width={1040} height={656} decoding="async" className="phoenix-wing phoenix-right absolute inset-0 h-full w-full" />
        <img src={SRC} alt="" width={1040} height={656} decoding="async" className="phoenix-body absolute inset-0 h-full w-full" />
      </div>
    </div>
  )
}
