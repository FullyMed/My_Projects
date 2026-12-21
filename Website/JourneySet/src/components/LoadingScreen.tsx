import React from 'react';
import { Compass, Loader2 } from 'lucide-react';

/** Full-viewport loading state shown while auth is being resolved (initial mount, protected routes). */
const LoadingScreen: React.FC = () => (
  <div className="min-h-dvh bg-land-bg text-land-ink flex flex-col items-center justify-center gap-4">
    <Compass className="h-10 w-10" aria-hidden="true" />
    <Loader2 className="h-6 w-6 animate-spin" aria-hidden="true" />
  </div>
);

export default LoadingScreen;
