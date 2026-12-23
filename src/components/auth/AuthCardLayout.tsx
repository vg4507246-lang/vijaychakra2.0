import React from 'react';
import type { AppRoute } from '../Navbar';

import PRISM_AMBIENT from '../../assets/images/prism_ribbon_cubes_1797765995364.jpg';

export function AuthCardLayout({
  heading,
  subheading,
  navigate,
  children,
  wide = false,
}: {
  heading: string;
  subheading?: string;
  navigate: (next: AppRoute) => void;
  children: React.ReactNode;
  wide?: boolean;
}) {
  return (
    <section className="relative min-h-[calc(100vh-4rem)] flex flex-col justify-center px-4 py-12 sm:px-6 overflow-hidden bg-[#F4F6FA] dark:bg-[#050608]">
      {/* Subtle prismatic glass backdrop echoing the reference video */}
      <div aria-hidden="true" className="pointer-events-none hidden dark:block absolute inset-0 overflow-hidden">
        <img
          src={PRISM_AMBIENT}
          alt=""
          referrerPolicy="no-referrer"
          className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-[720px] max-w-none opacity-[0.16] object-contain"
        />
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_50%_0%,rgba(125,211,252,0.12),transparent_55%),radial-gradient(ellipse_at_50%_50%,transparent_20%,#050608_78%)]" />
      </div>

      <div className={`relative w-full ${wide ? 'max-w-lg' : 'max-w-[440px]'} mx-auto space-y-6`}>
        <div className="rounded-2xl border border-zinc-200 dark:border-white/10 bg-white dark:bg-[#0B0D12]/90 dark:backdrop-blur-xl p-6 sm:p-8 shadow-sm dark:shadow-[0_24px_70px_-24px_rgba(0,0,0,0.9)] space-y-6">
          {/* Card Brand Header */}
          <div className="space-y-2 text-center">
            <button
              type="button"
              onClick={() => navigate({ page: 'landing' })}
              className="inline-flex flex-col items-center gap-0.5 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 rounded-md px-2 py-1"
            >
              <span className="text-xl font-bold font-display tracking-tight text-zinc-950 dark:text-white">
                VijayChakra
              </span>
              <span className="text-xs text-zinc-500 dark:text-zinc-400">
                One Platform. Every Tool.
              </span>
            </button>

            <h1 className="pt-2 text-2xl font-bold font-display tracking-tight text-zinc-950 dark:text-white [text-wrap:balance]">
              {heading}
            </h1>
            {subheading && (
              <p className="text-sm text-zinc-600 dark:text-zinc-400 leading-relaxed">
                {subheading}
              </p>
            )}
          </div>

          {children}

          {/* Card Footer Links */}
          <div className="pt-4 border-t border-zinc-200 dark:border-white/10 flex flex-wrap items-center justify-center gap-x-5 gap-y-2 text-xs text-zinc-500 dark:text-zinc-400">
            <button
              type="button"
              onClick={() => navigate({ page: 'legal', doc: 'terms' })}
              className="min-h-[32px] hover:text-zinc-950 dark:hover:text-white hover:underline underline-offset-4 cursor-pointer"
            >
              Terms
            </button>
            <button
              type="button"
              onClick={() => navigate({ page: 'legal', doc: 'privacy' })}
              className="min-h-[32px] hover:text-zinc-950 dark:hover:text-white hover:underline underline-offset-4 cursor-pointer"
            >
              Privacy
            </button>
            <button
              type="button"
              onClick={() => navigate({ page: 'help' })}
              className="min-h-[32px] hover:text-zinc-950 dark:hover:text-white hover:underline underline-offset-4 cursor-pointer"
            >
              Help
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
