import { useState } from 'react';

const demoRepos = [
  'https://github.com/vercel/swr',
  'https://github.com/expressjs/express',
  'https://github.com/octokit/rest.js',
];

const valueProps = [
  {
    title: 'Smart file triage',
    body: 'Prioritizes 8 files or expands to 20 for broader coverage.',
  },
  {
    title: 'Adaptive PR review',
    body: 'Route correctness, security and reliability reviewers according to the changes.',
  },
  {
    title: 'Structured results',
    body: 'Severity scorecards, expandable issues, and a downloadable JSON report.',
  },
];

export default function LandingPage({ error, initialRepoUrl, isSubmitting, onAnalyze, onDemo }) {
  const [repoUrl, setRepoUrl] = useState(initialRepoUrl);
  const [enableAi, setEnableAi] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [tokenBudget, setTokenBudget] = useState('');
  const isPull = /\/pull\/\d+\b/.test(repoUrl);

  function handleSubmit(event) {
    event.preventDefault();
    onAnalyze(repoUrl.trim(),{enableAi,expanded,tokenBudget: tokenBudget ? Number(tokenBudget) : undefined});
  }

  return (
    <div className="flex min-h-[calc(100vh-4rem)] flex-col justify-center">
      <div className="grid items-center gap-8 lg:grid-cols-[1.1fr_0.9fr]">
        <section className="space-y-8">
          <div className="space-y-4">
            <p className="section-label">ReviewOpt</p>
            <h1 className="max-w-3xl font-display text-5xl font-bold leading-tight text-white sm:text-6xl">
              Find code review hotspots before you merge.
            </h1>
            <p className="max-w-2xl text-lg leading-8 text-brand-50/85">
              Review a pull request’s changed lines or scan selected files in a public repository.
              See the evidence for each finding and the token usage of each reviewer.
            </p>
          </div>

          <form className="glass-panel gradient-stroke max-w-3xl p-4 sm:p-5" onSubmit={handleSubmit}>
            <div className="flex flex-col gap-4 lg:flex-row">
              <div className="flex-1">
                <label className="mb-2 block text-sm font-semibold text-brand-50/75" htmlFor="repo-url">
                  GitHub repository or pull request URL
                </label>
                <input
                  id="repo-url"
                  type="url"
                  value={repoUrl}
                  onChange={(event) => setRepoUrl(event.target.value)}
                  placeholder="https://github.com/owner/repo"
                  className="w-full rounded-2xl border border-white/10 bg-ink/70 px-5 py-4 text-base text-white placeholder:text-brand-100/35 focus:border-brand-300"
                  required
                />
              </div>

              <button
                type="submit"
                disabled={isSubmitting}
                className="mt-auto inline-flex min-h-14 items-center justify-center rounded-2xl bg-gradient-to-r from-brand-500 to-coral-500 px-6 text-base font-semibold text-white shadow-glow transition hover:scale-[1.01] disabled:cursor-not-allowed disabled:opacity-60"
              >
                {isSubmitting ? 'Analyzing...' : isPull ? 'Review PR' : 'Analyze Repo'}
              </button>
            </div>

            {!isPull && <label className="mt-4 flex items-start gap-3 text-sm text-brand-50/80"><input type="checkbox" checked={expanded} onChange={event=>setExpanded(event.target.checked)} className="mt-1"/> Expanded scan (up to 20 files, more GitHub calls)</label>}
            <label className="mt-3 flex items-start gap-3 text-sm text-brand-50/80">
              <input type="checkbox" checked={enableAi} onChange={event=>setEnableAi(event.target.checked)} className="mt-1"/>
              {isPull ? 'Request adaptive AI review if enabled. Selected patch excerpts go to the configured model.' :
                'Request optional OpenAI enrichment if enabled. Selected findings go to the provider.'}
            </label>
            {isPull && enableAi && <label className="mt-3 flex items-center gap-3 text-sm text-brand-50/80">
              PR token budget
              <input type="number" min="1" max="65536" step="1" value={tokenBudget} onChange={event => setTokenBudget(event.target.value)}
                placeholder="Server default" className="w-40 rounded-xl border border-white/10 bg-ink/70 px-3 py-2 text-white"/>
            </label>}
            {error ? <p role="alert" className="mt-3 text-sm text-danger-300">{error}</p> : null}
            <button type="button" onClick={()=>onDemo(expanded)} disabled={isSubmitting} className="mt-4 w-full rounded-2xl border border-mint-300/40 bg-mint-300/10 px-4 py-3 font-semibold text-mint-300">Run local research demo — no API key</button>
            <p className="mt-2 text-xs text-brand-50/65">A real scan of labeled synthetic code, not a live GitHub repository.</p>

            <div className="mt-4 flex flex-wrap gap-2">
              {demoRepos.map((repo) => (
                <button
                  key={repo}
                  type="button"
                  onClick={() => setRepoUrl(repo)}
                  className="pill border-white/10 bg-white/5 text-brand-50/80 transition hover:border-brand-300/40 hover:bg-white/10"
                >
                  Load {repo.replace('https://github.com/', '')}
                </button>
              ))}
            </div>
          </form>

          <div className="grid gap-4 md:grid-cols-3">
            {valueProps.map((item, index) => (
              <article
                key={item.title}
                className="glass-panel-soft animate-appear p-5"
                style={{ animationDelay: `${index * 100}ms` }}
              >
                  <h2 className="font-display text-xl font-semibold text-white">{item.title}</h2>
                <p className="mt-2 text-sm leading-7 text-brand-50/72">{item.body}</p>
              </article>
            ))}
          </div>
        </section>

        <section className="glass-panel relative overflow-hidden p-7 sm:p-8">
          <div className="absolute right-6 top-6 rounded-full border border-mint-300/30 bg-mint-300/12 px-3 py-1 text-xs font-semibold uppercase tracking-[0.24em] text-mint-300">
            Review flow
          </div>

          <div className="space-y-6">
            <div>
              <p className="section-label">What you get</p>
              <h2 className="mt-3 font-display text-3xl font-semibold text-white">
                Prioritized findings from the files most likely to matter.
              </h2>
            </div>

            <div className="space-y-4">
              <div className="glass-panel-soft animate-float p-5">
                <p className="text-sm font-semibold text-brand-100/80">Selection engine</p>
                <p className="mt-2 text-sm leading-7 text-brand-50/75">
                  Ranks repository files and selects relevant lines from pull request diffs.
                </p>
              </div>

              <div className="glass-panel-soft p-5">
                <p className="text-sm font-semibold text-coral-300">Review output</p>
                <p className="mt-2 text-sm leading-7 text-brand-50/75">
                  Shows critical, high, medium, and low findings with snippets, explanations, and suggested
                  fixes.
                </p>
              </div>

              <div className="glass-panel-soft p-5">
                <p className="text-sm font-semibold text-mint-300">Helpful tools</p>
                <p className="mt-2 text-sm leading-7 text-brand-50/75">
                  Includes severity filters, copy-fix actions, downloadable JSON, and a repo score.
                </p>
              </div>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
