import { useDeferredValue, useState } from 'react';
import IssueCard from '../components/IssueCard.jsx';
import RepoScore from '../components/RepoScore.jsx';
import SeverityFilter from '../components/SeverityFilter.jsx';
import SummaryCards from '../components/SummaryCards.jsx';

function downloadReport(analysis) {
  const blob = new Blob([JSON.stringify(analysis, null, 2)], {
    type: 'application/json',
  });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = `${analysis.repo.name}-review-report.json`;
  anchor.click();
  URL.revokeObjectURL(url);
}

export default function ResultsPage({ analysis, onAnalyze, onReset }) {
  const isPull = analysis.source === 'github-pr';
  const scanned = analysis.selection.readableFiles ?? analysis.analyzedFiles.length;
  const [severity, setSeverity] = useState('all');
  const [repoUrl, setRepoUrl] = useState(analysis.repo.url || '');
  const deferredSeverity = useDeferredValue(severity);

  const filteredIssues =
    deferredSeverity === 'all'
      ? analysis.issues
      : analysis.issues.filter((issue) => issue.severity === deferredSeverity);

  function handleReanalyze(event) {
    event.preventDefault();
    onAnalyze(repoUrl.trim());
  }

  return (
    <div className="space-y-6 py-2">
      <header className="glass-panel overflow-hidden p-6 sm:p-7">
        <div className="grid gap-6 xl:grid-cols-[1.2fr_0.8fr]">
          <div className="space-y-5">
            <div className="flex flex-wrap items-center gap-3">
              <span className="pill border-white/10 bg-white/10 text-brand-50/80">{analysis.source === 'synthetic' ? 'Synthetic benchmark fixture' : analysis.repo.branch}</span>
              <span className="pill border-white/10 bg-white/10 text-brand-50/80">
                {analysis.review?.mode === 'adaptive' ? 'Adaptive review' : analysis.ai.mode === 'openai' ? 'OpenAI enhanced' : 'Rule-based analysis'}
              </span>
              <span className="pill border-white/10 bg-white/10 text-brand-50/80">
                {scanned} {scanned === 1 ? 'file' : 'files'} scanned
              </span>
            </div>

            <div>
              <p className="section-label">Review dashboard</p>
              <h1 className="mt-3 font-display text-4xl font-semibold text-white sm:text-5xl">
                {analysis.repo.fullName}
              </h1>
              <p className="mt-3 max-w-3xl text-base leading-8 text-brand-50/78">
                {analysis.repo.description || analysis.reviewSummary}
              </p>
            </div>

            <div className="glass-panel-soft p-4">
              <p className="text-xs font-semibold uppercase tracking-[0.24em] text-brand-100/60">Review narrative</p>
              <p className="mt-3 text-sm leading-7 text-brand-50/78">{analysis.reviewSummary}</p>
            </div>

            <form className="flex flex-col gap-3 sm:flex-row" onSubmit={handleReanalyze}>
              {analysis.source !== "synthetic" && <>
              <input
                type="url"
                value={repoUrl}
                onChange={(event) => setRepoUrl(event.target.value)}
                className="min-h-12 flex-1 rounded-2xl border border-white/10 bg-ink/70 px-4 text-white placeholder:text-brand-100/35"
              />
              <button
                type="submit"
                className="rounded-2xl bg-gradient-to-r from-brand-500 to-coral-500 px-5 py-3 font-semibold text-white"
              >
                Re-analyze
              </button>
              </>}
              <button
                type="button"
                onClick={onReset}
                className="rounded-2xl border border-white/10 bg-white/5 px-5 py-3 font-semibold text-brand-50/80"
              >
                New repo
              </button>
            </form>
          </div>

          <RepoScore score={analysis.score} incomplete={analysis.review?.complete === false} />
        </div>
      </header>

      <SummaryCards summary={analysis.summary} />
      <section className="glass-panel p-5">
        <h2 className="font-display text-2xl font-semibold text-white">Review coverage and context</h2>
        <p className="mt-2 text-sm text-brand-50/70">These are heuristic findings, not a comprehensive code quality or security audit. The score summarizes only scanned files.</p>
        {isPull ? <div className="mt-4 space-y-2 text-sm text-brand-50/85">
          <p>{analysis.selection.readableFiles} of {analysis.selection.totalRepositoryFiles} changed files reviewed.</p>
          {analysis.review.mode === 'adaptive' && <p>{analysis.review.calls} model {analysis.review.calls === 1 ? 'call' : 'calls'} · {analysis.review.budget.toLocaleString()} token budget</p>}
          {analysis.review.trace.map(call => <p key={call.role}>
            {call.role} · {call.status} · {call.additions ?? 0} added lines in context
            {call.called && call.input != null && <> · {call.input + call.output} tokens</>}
          </p>)}
        </div> : <div className="mt-4 grid gap-3 sm:grid-cols-3">
          <div className="glass-panel-soft p-4"><p className="text-sm text-brand-50/70">Scanned / eligible files</p><p className="mt-2 text-2xl font-semibold text-white">{analysis.selection.readableFiles} / {analysis.selection.eligibleFiles}</p></div>
          <div className="glass-panel-soft p-4"><p className="text-sm text-brand-50/70">Selected source JSON</p><p className="mt-2 text-2xl font-semibold text-white">{analysis.context?.selectedSourceTokens?.toLocaleString() ?? '—'} tokens</p></div>
          <div className="glass-panel-soft p-4"><p className="text-sm text-brand-50/70">Focused finding JSON</p><p className="mt-2 text-2xl font-semibold text-white">{analysis.context?.focusedContextTokens?.toLocaleString() ?? '—'} tokens</p></div>
        </div>}
        {analysis.context && <p className="mt-3 text-sm text-brand-50/70">Context change: {analysis.context.reductionPercent}% reduction. {analysis.context.scope}</p>}
        {analysis.ai.usage && <p className="mt-3 text-sm text-brand-50/70">Actual provider usage: {analysis.ai.usage.inputTokens} input + {analysis.ai.usage.outputTokens} output tokens.</p>}
        {analysis.ai.reason && <p className="mt-2 text-sm text-brand-50/70">AI status: {analysis.ai.reason.replaceAll('-', ' ')}.</p>}
        {analysis.review?.complete === false && <p role="alert" className="mt-2 text-sm text-coral-300">
          Partial review. Check each reviewer’s status and coverage before relying on these findings.
        </p>}
        {analysis.selection.skippedSelectedFiles?.length > 0 && <p className="mt-2 text-sm text-coral-300">Some selected files could not be scanned: {analysis.selection.skippedSelectedFiles.map(file=>file.path).join(', ')}.</p>}
        {analysis.repo.baseCommit && <p className="mt-2 break-all text-xs text-brand-50/60">Base: {analysis.repo.baseCommit}</p>}
        {analysis.repo.commit && <p className="mt-2 break-all text-xs text-brand-50/60">Commit: {analysis.repo.commit}</p>}
      </section>

      <section className="grid gap-6 xl:grid-cols-[1.15fr_0.85fr]">
        <div className="space-y-5">
          <div className="glass-panel p-5">
            <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
              <div>
                <p className="section-label">Findings</p>
                <h2 className="mt-2 font-display text-2xl font-semibold text-white">
                  Reviewer-style issues
                </h2>
              </div>
              <button
                type="button"
                onClick={() => downloadReport(analysis)}
                className="pill border-white/10 bg-white/5 text-brand-50/80 hover:bg-white/10"
              >
                Download report
              </button>
            </div>

            <div className="mt-4">
              <SeverityFilter active={severity} counts={analysis.summary} onChange={setSeverity} />
            </div>
          </div>

          <div className="space-y-4">
            {filteredIssues.length > 0 ? (
              filteredIssues.map((issue, index) => <IssueCard key={issue.id} issue={issue} index={index} />)
            ) : (
              <div className="glass-panel-soft p-8">
                <h3 className="font-display text-2xl font-semibold text-white">No issues in this filter</h3>
                <p className="mt-3 max-w-2xl text-sm leading-7 text-brand-50/72">
                  Try another severity level or re-run the analysis on a different repository to populate more
                  review comments.
                </p>
              </div>
            )}
          </div>
        </div>

        <aside className="space-y-5">
          <section className="glass-panel p-5">
            <p className="section-label">Selected files</p>
            <h2 className="mt-2 font-display text-2xl font-semibold text-white">Hotspots analyzed</h2>
            <div className="mt-5 space-y-3">
              {analysis.selection.selectedFiles.map((file) => (
                <div key={file.path} className="glass-panel-soft flex items-center justify-between gap-4 p-4">
                  <div>
                    <p className="text-sm font-semibold text-white">{file.path}</p>
                    <p className="mt-1 text-xs text-brand-50/60">{file.language}</p>
                  </div>
                  <span className="pill border-white/10 bg-white/5 text-brand-50/70">{isPull ? '+' + file.added + ' −' + file.removed : 'Score ' + file.score}</span>
                </div>
              ))}
            </div>
          </section>

          <section className="glass-panel p-5">
            <p className="section-label">Selection logic</p>
            <h2 className="mt-2 font-display text-2xl font-semibold text-white">Why these files</h2>
            <div className="mt-5 space-y-3">
              {analysis.selection.strategy.map((item) => (
                <div key={item} className="glass-panel-soft p-4 text-sm leading-7 text-brand-50/76">
                  {item}
                </div>
              ))}
            </div>
          </section>

          <section className="glass-panel p-5">
            <p className="section-label">Run details</p>
            <h2 className="mt-2 font-display text-2xl font-semibold text-white">Metadata</h2>
            <div className="mt-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-1">
              <div className="glass-panel-soft p-4">
                <p className="text-xs font-semibold uppercase tracking-[0.24em] text-brand-100/60">{isPull ? 'Changed files' : 'Repo files'}</p>
                <p className="mt-3 text-2xl font-display font-bold text-white">
                  {analysis.selection.totalRepositoryFiles}
                </p>
              </div>

              <div className="glass-panel-soft p-4">
                <p className="text-xs font-semibold uppercase tracking-[0.24em] text-brand-100/60">Duration</p>
                <p className="mt-3 text-2xl font-display font-bold text-white">
                  {(analysis.durationMs / 1000).toFixed(1)}s
                </p>
              </div>
            </div>
          </section>
        </aside>
      </section>
    </div>
  );
}
