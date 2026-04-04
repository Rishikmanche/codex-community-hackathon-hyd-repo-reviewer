import { useEffect, useState } from 'react';

const steps = [
  {
    title: 'Fetching files',
    body: 'Reading the repository tree and identifying the highest-signal files.',
  },
  {
    title: 'Scanning code',
    body: 'Running rule-based checks for logging, oversized functions, risky code paths, and secrets.',
  },
  {
    title: 'Generating review',
    body: 'Shaping the final PR-style feedback and severity summary for the dashboard.',
  },
];

export default function LoadingScreen({ repoUrl }) {
  const [activeStep, setActiveStep] = useState(0);

  useEffect(() => {
    const interval = window.setInterval(() => {
      setActiveStep((current) => (current + 1) % steps.length);
    }, 900);

    return () => window.clearInterval(interval);
  }, []);

  return (
    <div className="flex min-h-[calc(100vh-4rem)] items-center justify-center">
      <div className="glass-panel grid w-full max-w-5xl gap-6 overflow-hidden p-6 lg:grid-cols-[0.95fr_1.05fr] lg:p-8">
        <section className="space-y-5">
          <p className="section-label">Analyzing repo</p>
          <h1 className="font-display text-4xl font-semibold text-white">Analyzing repo...</h1>
          <p className="max-w-xl text-base leading-8 text-brand-50/80">
            Preparing a review for{' '}
            <span className="font-semibold text-white">{repoUrl.replace('https://github.com/', '')}</span>.
          </p>

          <div className="space-y-4 pt-4">
            {steps.map((step, index) => {
              const isActive = index === activeStep;
              const isDone = index < activeStep;

              return (
                <article
                  key={step.title}
                  className={`glass-panel-soft flex items-start gap-4 p-4 transition ${
                    isActive ? 'border-brand-300/40 bg-white/10' : ''
                  }`}
                >
                  <div
                    className={`mt-1 flex h-9 w-9 items-center justify-center rounded-2xl border text-sm font-bold ${
                      isDone
                        ? 'border-mint-300/40 bg-mint-300/15 text-mint-300'
                        : isActive
                          ? 'border-brand-300/50 bg-brand-300/15 text-brand-100'
                          : 'border-white/10 bg-white/5 text-brand-100/70'
                    }`}
                  >
                    {isDone ? '✓' : `0${index + 1}`}
                  </div>

                  <div>
                    <h2 className="font-display text-lg font-semibold text-white">{step.title}</h2>
                    <p className="mt-1 text-sm leading-7 text-brand-50/72">{step.body}</p>
                  </div>
                </article>
              );
            })}
          </div>
        </section>

        <section className="glass-panel-soft relative overflow-hidden p-6">
          <div className="absolute inset-0 bg-gradient-to-br from-brand-500/10 via-transparent to-coral-500/10" />
          <div className="relative space-y-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="section-label">Pipeline</p>
                <h2 className="mt-2 font-display text-2xl font-semibold text-white">Review assembly</h2>
              </div>
              <div className="rounded-full border border-white/10 bg-white/5 px-4 py-2 text-sm font-semibold text-brand-50/75">
                {Math.round(((activeStep + 1) / steps.length) * 100)}%
              </div>
            </div>

            <div className="h-2 overflow-hidden rounded-full bg-white/10">
              <div
                className="h-full rounded-full bg-gradient-to-r from-brand-300 via-brand-500 to-coral-500 transition-all duration-700"
                style={{ width: `${((activeStep + 1) / steps.length) * 100}%` }}
              />
            </div>

            <div className="space-y-4">
              <div className="glass-panel-soft p-5">
                <div className="shimmer-line h-4 w-24" />
                <div className="mt-5 space-y-3">
                  <div className="shimmer-line h-4 w-full" />
                  <div className="shimmer-line h-4 w-5/6" />
                  <div className="shimmer-line h-4 w-4/6" />
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                {Array.from({ length: 4 }).map((_, index) => (
                  <div key={index} className="glass-panel-soft p-4">
                    <div className="shimmer-line h-4 w-16" />
                    <div className="mt-4 shimmer-line h-9 w-14" />
                  </div>
                ))}
              </div>

              <div className="glass-panel-soft p-5">
                <div className="shimmer-line h-4 w-28" />
                <div className="mt-5 space-y-4">
                  {Array.from({ length: 3 }).map((_, index) => (
                    <div key={index} className="space-y-2">
                      <div className="shimmer-line h-4 w-10/12" />
                      <div className="shimmer-line h-4 w-8/12" />
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
