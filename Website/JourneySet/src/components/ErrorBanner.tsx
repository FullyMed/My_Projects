import React from 'react';
import { AlertCircle, X } from 'lucide-react';

interface ErrorBannerProps {
  message: string | null;
  onDismiss: () => void;
}

/** Inline, dismissible error shown when a save/delete against Supabase fails. */
const ErrorBanner: React.FC<ErrorBannerProps> = ({ message, onDismiss }) => {
  if (!message) return null;

  return (
    <div
      role="alert"
      className="sheet flex items-center gap-3 pl-4 pr-2 py-2 rounded-[1.25rem]"
    >
      <AlertCircle className="h-5 w-5 text-danger flex-shrink-0" aria-hidden="true" />
      <p className="flex-1 text-[0.9375rem] font-medium">{message}</p>
      <button
        onClick={onDismiss}
        aria-label="Dismiss"
        className="icon-btn"
      >
        <X className="h-4 w-4" aria-hidden="true" />
      </button>
    </div>
  );
};

export default ErrorBanner;
