export default function LoadingScreen({repoUrl}) {
  return <main className="flex min-h-[calc(100vh-4rem)] items-center justify-center">
    <section className="glass-panel w-full max-w-xl p-8 sm:p-12" role="status" aria-live="polite">
      <div className="mb-6 h-12 w-12 animate-spin rounded-full border-4 border-white/15 border-t-mint-300"/>
      <h1 className="font-display text-4xl font-semibold text-white">Review in progress</h1>
      <p className="mt-4 break-all text-brand-50/80">{repoUrl || 'Local synthetic research fixture'}</p>
      <p className="mt-4 text-sm leading-7 text-brand-50/70">The server is selecting readable files and running code checks. Results will appear once the analysis is complete.</p>
    </section>
  </main>;
}
