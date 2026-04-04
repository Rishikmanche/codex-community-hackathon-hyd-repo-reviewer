import { startTransition, useState } from 'react';
import { analyzeRepository } from './lib/api.js';
import LoadingScreen from './components/LoadingScreen.jsx';
import LandingPage from './pages/LandingPage.jsx';
import ResultsPage from './pages/ResultsPage.jsx';

const MIN_LOADING_MS = 2400;

function BackgroundOrbs() {
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden">
      <div className="absolute -left-24 top-12 h-72 w-72 rounded-full bg-brand-500/25 blur-3xl" />
      <div className="absolute right-0 top-24 h-96 w-96 rounded-full bg-coral-500/20 blur-3xl" />
      <div className="absolute bottom-0 left-1/3 h-80 w-80 rounded-full bg-mint-500/10 blur-3xl" />
      <div className="soft-grid absolute inset-0 opacity-30" />
    </div>
  );
}

export default function App() {
  const [screen, setScreen] = useState('landing');
  const [repoUrl, setRepoUrl] = useState('');
  const [analysis, setAnalysis] = useState(null);
  const [error, setError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function handleAnalyze(nextRepoUrl) {
    if (!nextRepoUrl || isSubmitting) {
      return;
    }

    setRepoUrl(nextRepoUrl);
    setError('');
    setIsSubmitting(true);
    setScreen('loading');

    try {
      const [result] = await Promise.all([
        analyzeRepository(nextRepoUrl),
        new Promise((resolve) => setTimeout(resolve, MIN_LOADING_MS)),
      ]);

      startTransition(() => {
        setAnalysis(result);
        setScreen('results');
      });
    } catch (requestError) {
      setError(requestError.message || 'Analysis failed.');
      setScreen('landing');
    } finally {
      setIsSubmitting(false);
    }
  }

  function handleReset() {
    setAnalysis(null);
    setError('');
    setScreen('landing');
  }

  return (
    <div className="relative min-h-screen overflow-hidden px-4 py-6 sm:px-6 lg:px-8">
      <BackgroundOrbs />
      <div className="relative mx-auto flex min-h-[calc(100vh-3rem)] w-full max-w-7xl flex-col">
        {screen === 'landing' && (
          <LandingPage
            error={error}
            initialRepoUrl={repoUrl}
            isSubmitting={isSubmitting}
            onAnalyze={handleAnalyze}
          />
        )}

        {screen === 'loading' && <LoadingScreen repoUrl={repoUrl} />}

        {screen === 'results' && analysis && (
          <ResultsPage analysis={analysis} onAnalyze={handleAnalyze} onReset={handleReset} />
        )}
      </div>
    </div>
  );
}
