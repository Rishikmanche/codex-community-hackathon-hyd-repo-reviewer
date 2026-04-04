import { useState } from 'react';

const severityStyles = {
  critical: 'border-danger-300/40 bg-danger-500/15 text-danger-300',
  high: 'border-coral-300/40 bg-coral-500/15 text-coral-300',
  medium: 'border-gold-300/40 bg-gold-500/15 text-gold-300',
  low: 'border-mint-300/40 bg-mint-500/15 text-mint-300',
};

export default function IssueCard({ issue, index }) {
  const [expanded, setExpanded] = useState(index === 0);
  const [copied, setCopied] = useState(false);

  async function handleCopyFix() {
    try {
      await navigator.clipboard.writeText(issue.fix);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch (error) {
      setCopied(false);
    }
  }

  return (
    <article
      className="glass-panel-soft animate-appear overflow-hidden"
      style={{ animationDelay: `${Math.min(index * 70, 300)}ms` }}
    >
      <button
        type="button"
        onClick={() => setExpanded((current) => !current)}
        className="flex w-full flex-col gap-4 p-5 text-left sm:flex-row sm:items-start sm:justify-between"
      >
        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-3">
            <span className={`pill ${severityStyles[issue.severity]}`}>{issue.severity}</span>
            <span className="text-xs font-semibold uppercase tracking-[0.24em] text-brand-100/60">
              {issue.category}
            </span>
            <span className="text-xs text-brand-50/55">
              {issue.file}:{issue.lineStart}
            </span>
          </div>

          <div>
            <h3 className="font-display text-xl font-semibold text-white">{issue.problem}</h3>
            <p className="mt-2 max-w-3xl text-sm leading-7 text-brand-50/72">{issue.explanation}</p>
          </div>
        </div>

        <span className="text-sm font-semibold text-brand-100/75">{expanded ? 'Collapse' : 'Expand'}</span>
      </button>

      {expanded ? (
        <div className="border-t border-white/10 px-5 pb-5 pt-4">
          <div className="grid gap-4 xl:grid-cols-[1.1fr_0.9fr]">
            <div className="glass-panel-soft overflow-hidden">
              <div className="border-b border-white/10 px-4 py-3 text-xs font-semibold uppercase tracking-[0.24em] text-brand-100/60">
                Code snippet
              </div>
              <pre className="overflow-x-auto px-4 py-4 text-sm leading-7 text-brand-50/85">
                <code>{issue.snippet}</code>
              </pre>
            </div>

            <div className="space-y-4">
              <div className="glass-panel-soft p-4">
                <p className="text-xs font-semibold uppercase tracking-[0.24em] text-brand-100/60">Why it matters</p>
                <p className="mt-3 text-sm leading-7 text-brand-50/78">{issue.explanation}</p>
              </div>

              <div className="glass-panel-soft p-4">
                <div className="flex items-center justify-between gap-3">
                  <p className="text-xs font-semibold uppercase tracking-[0.24em] text-brand-100/60">
                    Suggested fix
                  </p>
                  <button
                    type="button"
                    onClick={handleCopyFix}
                    className="pill border-white/10 bg-white/5 text-brand-50/75 hover:bg-white/10"
                  >
                    {copied ? 'Copied' : 'Copy fix'}
                  </button>
                </div>
                <p className="mt-3 text-sm leading-7 text-brand-50/78">{issue.fix}</p>
              </div>
            </div>
          </div>
        </div>
      ) : null}
    </article>
  );
}
