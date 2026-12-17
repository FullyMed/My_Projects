import React from 'react';
import { WifiOff } from 'lucide-react';

interface OfflineNoticeProps {
  /** What the page was loading, in the plural. */
  what: 'tasks' | 'goals' | 'events';
  /** True when there's no offline copy to show either. */
  empty: boolean;
  onRetry: () => void;
}

/** Says that the server couldn't be reached, so an old or empty list isn't mistaken for the real one. */
const OfflineNotice: React.FC<OfflineNoticeProps> = ({ what, empty, onRetry }) => (
  <div
    role="alert"
    className="flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-3 bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/50 rounded-xl"
  >
    <WifiOff className="h-4 w-4 text-amber-700 dark:text-amber-300 flex-shrink-0" aria-hidden="true" />
    <p className="flex-1 min-w-[12rem] text-sm text-amber-800 dark:text-amber-200">
      {empty
        ? `We couldn't load your ${what}. Check your connection and try again.`
        : `We couldn't reach the server. These ${what} are the copy saved in this browser, so they may be out of date.`}
    </p>
    <button
      type="button"
      onClick={onRetry}
      className="inline-flex items-center px-3 min-h-[40px] text-sm font-semibold text-amber-800 dark:text-amber-200 hover:bg-amber-100 dark:hover:bg-amber-900/40 rounded-lg transition-colors cursor-pointer"
    >
      Try again
    </button>
  </div>
);

export default OfflineNotice;
