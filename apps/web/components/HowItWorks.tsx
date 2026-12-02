import { hostedDemo } from '../lib/reading';
import { Pipeline } from './Pipeline';
import { BlurFade } from './ui/blur-fade';
import { MagicCard } from './ui/magic-card';

const READS = {
  local: 'A local vision model reads the scan. Each notice says whether it was read live, replayed from a recording, or typed in by you.',
  hosted:
    'This hosted demo replays recorded readings of the specimens; run it on your own machine and a local vision model reads the scan. Each notice says which it was, or that you typed it in.',
};

const cards = (hosted: boolean) => [
  {
    title: 'It says how it read the notice',
    body: hosted ? READS.hosted : READS.local,
  },
  {
    title: 'Code does the arithmetic',
    body: 'duty-engine recomputes every duty and fee from the printed values and shows the formula, the inputs and the rounding. No model computes a figure.',
  },
  {
    title: 'Nothing leaves without you',
    body: 'The reply is built in code, with a source for every figure. The PDF is refused until you approve the exact text.',
  },
];

/**
 * Under the landing's fold (DESIGN.md 5.1): where a notice goes (Magic UI animated beams), then three Magic UI cards,
 * each revealed with blur-fade; all still with reduced motion.
 */
export function HowItWorks() {
  return (
    <section aria-labelledby="how-label" className="lg:col-span-8">
      <h2 id="how-label" className="text-label uppercase text-text-muted">
        How it works
      </h2>
      <BlurFade className="mt-5 rounded-lg bg-surface p-5 shadow-float md:p-6">
        <Pipeline />
      </BlurFade>
      <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-3">
        {cards(hostedDemo()).map((c, i) => (
          <BlurFade key={c.title} delay={i * 0.08}>
            <MagicCard className="h-full rounded-lg shadow-float" gradientFrom="#b3a6ff" gradientTo="#5b3df5" gradientSize={240}>
              <div className="relative z-30 p-5">
                <h3 className="text-body font-semibold text-ink">{c.title}</h3>
                <p className="mt-2 text-caption leading-5 font-normal text-text-secondary">{c.body}</p>
              </div>
            </MagicCard>
          </BlurFade>
        ))}
      </div>
    </section>
  );
}
