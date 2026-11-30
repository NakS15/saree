import React from 'react';
import { reportError } from '../../utils/errorTracking';

// Catches a crash in any page so the visitor sees a way forward instead of a blank screen.
// After a deploy, an open tab may ask for page files that no longer exist; one automatic reload fixes that.
export default class ErrorBoundary extends React.Component {
  state = { error: null };

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidCatch(error, info) {
    const staleChunk = error?.name === 'ChunkLoadError' || /Loading (CSS )?chunk \d+ failed/.test(error?.message || '');
    if (staleChunk && !sessionStorage.getItem('reloadedForChunk')) {
      sessionStorage.setItem('reloadedForChunk', '1');
      window.location.reload();
      return;
    }
    reportError(error, { componentStack: info?.componentStack });
  }

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div role="alert" className="min-h-screen flex items-center justify-center bg-ethnic-cream px-4">
        <div className="max-w-md text-center">
          <h1 className="font-serif text-3xl text-ink mb-3">Something went wrong</h1>
          <p className="text-gray-600 mb-6">Sorry, this page hit a problem. We have been told about it. Your cart and account are safe.</p>
          <div className="flex justify-center gap-3">
            <button type="button" onClick={() => window.location.reload()} className="btn-primary px-6">Try again</button>
            <a href="/" className="btn-outline px-6">Go to home page</a>
          </div>
        </div>
      </div>
    );
  }
}
