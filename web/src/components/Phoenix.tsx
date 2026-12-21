import { useRef } from 'react'

// phoenix-hero.webp is the New Era logo with its faint background haze removed, so the cut layers stay clean.
const SRC = `${import.meta.env.BASE_URL}brand/phoenix-hero.webp`

// Embers: fixed pseudo-random spots (a seeded generator, so every render and every test is the same).
function seeded(seed: number) {
  let x = seed
  return () => {
    x = (x * 1103515245 + 12345) % 2147483648
    return x / 2147483648
  }
}
const rnd = seeded(241)
const EMBERS = Array.from({ length: 26 }, () => ({
  left: 18 + rnd() * 64,
  bottom: 8 + rnd() * 30,
  size: 2 + rnd() * 3,
  delay: -rnd() * 6,
  dur: 4 + rnd() * 3,
  drift: (rnd() - 0.5) * 60,
}))

/**
 * The New Era phoenix in CSS 3D: a perspective stage that sways and follows the mouse, wings that beat on
 * their shoulders (fast downstroke, slow upstroke, folding toward the viewer), a halo, two orbit rings
 * around the bird, a floor glow, rising embers and a light sweep across the feathers. Transforms and
 * opacity only; static under reduced motion.
 */
export function Phoenix({ className = '' }: { className?: string }) {
  const tilt = useRef<HTMLDivElement>(null)

  const onMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType !== 'mouse' || !tilt.current) return
    const r = e.currentTarget.getBoundingClientRect()
    const x = (e.clientX - r.left) / r.width - 0.5
    const y = (e.clientY - r.top) / r.height - 0.5
    tilt.current.style.setProperty('--ph-ry', `${(x * 20).toFixed(2)}deg`)
    tilt.current.style.setProperty('--ph-rx', `${(-y * 20).toFixed(2)}deg`)
  }
  const onLeave = () => {
    tilt.current?.style.setProperty('--ph-ry', '0deg')
    tilt.current?.style.setProperty('--ph-rx', '0deg')
  }

  return (
    <div className={`ph-stage relative ${className}`} role="img" aria-label="Semurğ: New Era qaqnusi" onPointerMove={onMove} onPointerLeave={onLeave}>
      <div className="ph-frame">
      <span className="ph-halo" aria-hidden="true" />
      <span className="ph-floor" aria-hidden="true" />
      <div ref={tilt} className="ph-tilt" aria-hidden="true">
        <div className="ph-sway">
          <span className="ph-ring ph-ring-2" />
          <span className="ph-ring ph-ring-1" />
          <div className="ph-bird">
            <img src={SRC} alt="" width={1536} height={656} decoding="async" className="ph-glow" />
            {(['ph-left', 'ph-right', 'ph-body'] as const).map((part) => (
              <div key={part} className={`ph-layer ${part}`}>
                <img src={SRC} alt="" width={1536} height={656} decoding="async" />
                {/* The light sweep lives in each layer, so it follows the wing it crosses. */}
                <span className="ph-sheen" style={{ maskImage: `url(${SRC})`, WebkitMaskImage: `url(${SRC})` }}>
                  <span />
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>
      </div>
      <div className="ph-embers" aria-hidden="true">
        {EMBERS.map((m, i) => (
          <span
            key={i}
            style={{
              left: `${m.left}%`,
              bottom: `${m.bottom}%`,
              width: m.size,
              height: m.size,
              animationDelay: `${m.delay}s`,
              animationDuration: `${m.dur}s`,
              ['--ph-drift' as string]: `${m.drift}px`,
            }}
          />
        ))}
      </div>
    </div>
  )
}
