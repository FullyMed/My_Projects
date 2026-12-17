import React from 'react';
import { RotateCw } from 'lucide-react';
import LoadingScreen from './LoadingScreen';
import { isReloading } from '../utils/staleChunk';

interface ErrorBoundaryProps {
  children: React.ReactNode;
  /** Clears the error when it changes (the current path, so another page can still open). */
  resetKey?: string;
}

/** Shows a message instead of a blank page when a page crashes or can't be downloaded. */
class ErrorBoundary extends React.Component<ErrorBoundaryProps, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error: unknown) {
    console.error('Page failed to render:', error);
  }

  componentDidUpdate(previous: ErrorBoundaryProps) {
    if (this.state.failed && previous.resetKey !== this.props.resetKey) this.setState({ failed: false });
  }

  render() {
    if (!this.state.failed) return this.props.children;
    if (isReloading()) return <LoadingScreen />;

    return (
      <div role="alert" className="min-h-[60vh] flex flex-col items-center justify-center text-center px-4 py-16">
        <h1 className="text-xl xs:text-2xl font-bold text-slate-900 dark:text-white mb-2">We couldn't open this page</h1>
        <p className="text-balance text-sm text-slate-600 dark:text-slate-400 max-w-md mb-6">
          Everything you've saved is safe. Check your connection, then reload the page.
        </p>
        <button
          onClick={() => window.location.reload()}
          className="inline-flex items-center justify-center gap-2 px-6 min-h-[48px] bg-gradient-to-r from-indigo-600 to-violet-600 hover:from-indigo-500 hover:to-violet-500 text-on-accent rounded-xl font-semibold text-sm transition duration-200 cursor-pointer"
        >
          <RotateCw className="h-4 w-4" aria-hidden="true" />
          Reload the page
        </button>
      </div>
    );
  }
}

export default ErrorBoundary;
