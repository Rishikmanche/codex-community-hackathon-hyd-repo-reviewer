function getScoreMeta(score) {
  if (score >= 85) {
    return {
      label: 'Strong',
      accent: 'from-mint-300 to-brand-300',
      note: 'The selected files look stable and review-friendly.',
    };
  }

  if (score >= 65) {
    return {
      label: 'Watchlist',
      accent: 'from-gold-300 to-coral-300',
      note: 'A reviewer would likely ask for a few targeted fixes before approval.',
    };
  }

  return {
    label: 'Needs work',
    accent: 'from-danger-300 to-coral-500',
    note: 'This repo likely triggers substantial PR feedback in its current state.',
  };
}

export default function RepoScore({ score, incomplete }) {
  if (incomplete) {
    return <article className="glass-panel-soft flex flex-col justify-center gap-4 p-6">
      <h2 className="font-display text-3xl font-semibold text-white">Partial review</h2>
      <p className="text-sm leading-7 text-brand-50/78">Review coverage below shows which agents completed their checks.</p>
    </article>;
  }
  const meta = getScoreMeta(score);

  return (
    <article className="glass-panel-soft flex h-full flex-col justify-between p-6">
      <div>
        <p className="section-label">Repo score</p>
        <h2 className="mt-3 font-display text-2xl font-semibold text-white">{meta.label}</h2>
      </div>

      <div className="mt-6 flex items-center gap-5">
        <div
          className="grid h-28 w-28 place-items-center rounded-full"
          style={{
            background: `conic-gradient(rgba(255,255,255,0.95) ${score * 3.6}deg, rgba(255,255,255,0.1) 0deg)`,
          }}
        >
          <div className="grid h-[92px] w-[92px] place-items-center rounded-full bg-ink text-center">
            <span className="font-display text-3xl font-bold text-white">{score}</span>
          </div>
        </div>

        <div className="space-y-3">
          <div className={`inline-flex rounded-full bg-gradient-to-r px-3 py-1 text-sm font-semibold text-white ${meta.accent}`}>
            {meta.label}
          </div>
          <p className="max-w-xs text-sm leading-7 text-brand-50/72">{meta.note}</p>
        </div>
      </div>
    </article>
  );
}
