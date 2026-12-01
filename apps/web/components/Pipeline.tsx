'use client';

import { type ReactNode, useRef } from 'react';
import { AnimatedBeam } from './ui/animated-beam';

const STEPS: { title: string; sub: string; icon: ReactNode }[] = [
  {
    title: 'Your notice',
    sub: 'PDF, photo or email',
    icon: <path d="M7 3h7l4 4v14H7zM14 3v4h4M10 12h5M10 16h5" />,
  },
  {
    title: 'The reader',
    sub: 'a local model, or a labelled recording',
    icon: <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z" />,
  },
  {
    title: 'duty-engine',
    sub: 'code recomputes every figure',
    icon: <path d="M5 4h14v16H5zM8 8h8M8 12h2M12 12h2M16 12h0M8 16h2M12 16h4" />,
  },
  {
    title: 'Your reply',
    sub: 'cited, sent only when you approve',
    icon: <path d="M4 12l5 5L20 6" />,
  },
];

/**
 * How a notice travels (DESIGN.md 5.1): notice → reader → duty-engine → reply, joined by Magic UI animated beams.
 * The beams travel in violet while motion is allowed and stand still with reduced motion. Decorative wording only:
 * every claim here is what the app does (README "What it does").
 */
export function Pipeline() {
  const box = useRef<HTMLDivElement>(null);
  const nodes = [useRef<HTMLDivElement>(null), useRef<HTMLDivElement>(null), useRef<HTMLDivElement>(null), useRef<HTMLDivElement>(null)];
  return (
    <div ref={box} data-testid="pipeline" className="relative">
      <ol className="relative z-10 grid grid-cols-4 gap-2">
        {STEPS.map((s, i) => (
          <li key={s.title} className="flex flex-col items-center text-center">
            <div
              ref={nodes[i]}
              className="grid size-12 place-items-center rounded-full bg-surface text-accent shadow-float md:size-14"
              aria-hidden="true"
            >
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
                {s.icon}
              </svg>
            </div>
            <p className="mt-3 text-[12px] leading-4 font-semibold whitespace-nowrap text-ink md:text-caption">{s.title}</p>
            <p className="mt-0.5 max-w-36 text-[11px] leading-4 text-text-muted md:text-[12px]">{s.sub}</p>
          </li>
        ))}
      </ol>
      {[0, 1, 2].map((i) => (
        <AnimatedBeam
          key={i}
          containerRef={box}
          fromRef={nodes[i]!}
          toRef={nodes[i + 1]!}
          duration={4}
          delay={i * 0.6}
          pathColor="var(--color-line)"
          pathOpacity={1}
          pathWidth={2}
          gradientStartColor="#b3a6ff"
          gradientStopColor="#5b3df5"
        />
      ))}
    </div>
  );
}
