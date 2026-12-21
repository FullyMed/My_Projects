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
      <div role="alert" className="bg-land-bg text-land-ink min-h-[70vh] flex flex-col items-center justify-center text-center px-4 py-16">
        <h1 className="font-display text-2xl xs:text-3xl font-extrabold tracking-tight mb-2">We couldn't open this page</h1>
        <p className="text-balance text-base max-w-md mb-6">
          Everything you've saved is safe. Check your connection, then reload the page.
        </p>
        <button
          onClick={() => window.location.reload()}
          className="btn btn-solid px-6"
        >
          <RotateCw className="h-4 w-4" aria-hidden="true" />
          Reload the page
        </button>
      </div>
    );
  }
}

export default ErrorBoundary;
