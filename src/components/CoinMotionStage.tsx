import { useEffect, useRef, useState } from 'react';
import { Pause, Play } from 'lucide-react';

import PRISM_FRAME_TORUS from '../assets/images/prism_hero_torus_1797765997208.jpg';
import PRISM_FRAME_CUBES from '../assets/images/prism_ribbon_cubes_1797765995364.jpg';

export function CoinMotionStage() {
  const stageRef = useRef<HTMLDivElement>(null);
  const [paused, setPaused] = useState(false);
  const [imgError, setImgError] = useState(false);
  const [tilt, setTilt] = useState({ rx: 0, ry: 0, gx: 60, gy: 42 });
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(false);

  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const sync = () => setPrefersReducedMotion(mq.matches);
    sync();
    mq.addEventListener('change', sync);
    return () => mq.removeEventListener('change', sync);
  }, []);

  const isAnimating = !paused && !prefersReducedMotion;

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!stageRef.current || prefersReducedMotion) return;
    const rect = stageRef.current.getBoundingClientRect();
    const px = (e.clientX - rect.left) / rect.width;
    const py = (e.clientY - rect.top) / rect.height;
    setTilt({
      rx: (0.5 - py) * 5.5,
      ry: (px - 0.5) * 6.5,
      gx: Math.round(px * 100),
      gy: Math.round(py * 100),
    });
  };

  const resetTilt = () => {
    setTilt({ rx: 0, ry: 0, gx: 60, gy: 42 });
  };

  return (
    <div
      ref={stageRef}
      data-testid="prism-motion-stage"
      onPointerMove={handlePointerMove}
      onPointerLeave={resetTilt}
      className="group relative rounded-2xl overflow-hidden border border-zinc-300/70 dark:border-white/10 aspect-[4/3] lg:aspect-auto lg:h-full min-h-[320px] lg:min-h-[380px] bg-[#050608] shadow-xl dark:shadow-[0_28px_80px_-28px_rgba(56,189,248,0.18)]"
      style={{ perspective: '1200px' }}
    >
      {/* Subtle 3D tilt wrapper */}
      <div
        className="absolute inset-0 transition-transform duration-300 ease-out will-change-transform"
        style={{
          transform: prefersReducedMotion
            ? undefined
            : `rotateX(${tilt.rx}deg) rotateY(${tilt.ry}deg) scale(1.02)`,
        }}
      >
        {!imgError ? (
          <>
            {/* Frame A: Floating frosted-glass torus disc & mirror-chrome sphere */}
            <img
              src={PRISM_FRAME_TORUS}
              alt="Floating frosted-glass torus encircling a mirror-chrome sphere with ice-blue and warm amber edge refraction"
              referrerPolicy="no-referrer"
              onError={() => setImgError(true)}
              className={`absolute inset-0 w-full h-full object-cover object-center opacity-100 ${
                isAnimating ? 'prism-layer-a' : ''
              }`}
            />

            {/* Frame B: Interlocking smoked-glass ribbon cubes cradling chrome spheres */}
            <img
              src={PRISM_FRAME_CUBES}
              alt="Interlocking curved smoked-glass ribbon cubes cradling polished liquid-chrome spheres"
              referrerPolicy="no-referrer"
              onError={() => setImgError(true)}
              className={`absolute inset-0 w-full h-full object-cover object-center ${
                isAnimating ? 'prism-layer-b' : 'opacity-0'
              }`}
            />

            {/* Subtle prismatic ice-blue & champagne radial refraction */}
            <div
              aria-hidden="true"
              className={`pointer-events-none absolute inset-0 mix-blend-screen ${
                isAnimating ? 'prism-sheen-sweep' : 'opacity-20'
              }`}
              style={{
                background: `radial-gradient(circle at ${tilt.gx}% ${tilt.gy}%, rgba(125, 211, 252, 0.24), rgba(244, 192, 139, 0.08) 40%, transparent 68%)`,
              }}
            />
          </>
        ) : (
          <div className="w-full h-full flex items-center justify-center p-10 text-center text-zinc-200 text-sm bg-gradient-to-br from-[#050608] via-[#0B1220] to-[#1e293b]">
            Obsidian Glass &amp; Chrome Optical Stage
          </div>
        )}

        {/* Measured vignette scrim blending sculpture seamlessly into pure obsidian */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#050608]/70 via-transparent to-[#050608]/25"
        />
      </div>

      {/* Crisp prismatic top glass rim hairline */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-sky-300/45 to-amber-200/35"
      />

      {/* Accessible Play/Pause control */}
      {!prefersReducedMotion && !imgError && (
        <button
          type="button"
          onClick={() => setPaused((p) => !p)}
          aria-label={paused ? 'Play optical showcase motion' : 'Pause optical showcase motion'}
          className="absolute bottom-3.5 right-3.5 inline-flex items-center justify-center w-10 h-10 rounded-xl bg-black/65 hover:bg-black/85 border border-white/15 text-zinc-100 backdrop-blur-md transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
        >
          {paused ? <Play className="w-3.5 h-3.5 ml-0.5" /> : <Pause className="w-3.5 h-3.5" />}
        </button>
      )}
    </div>
  );
}
