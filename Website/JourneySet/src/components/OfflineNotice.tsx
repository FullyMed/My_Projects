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
    className="sheet flex flex-wrap items-center gap-x-3 gap-y-2 pl-4 pr-3 py-3 rounded-[1.25rem]"
  >
    <WifiOff className="h-5 w-5 flex-shrink-0" aria-hidden="true" />
    <p className="flex-1 min-w-[12rem] text-[0.9375rem] font-medium">
      {empty
        ? `We couldn't load your ${what}. Check your connection and try again.`
        : `We couldn't reach the server. These ${what} are the copy saved in this browser, so they may be out of date.`}
    </p>
    <button
      type="button"
      onClick={onRetry}
      className="btn btn-solid"
    >
      Try again
    </button>
  </div>
);

export default OfflineNotice;
