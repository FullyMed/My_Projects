import React from 'react';
import { Link } from 'react-router-dom';
import { analyticsAvailable, openCookieSettings } from '../utils/analytics';

const linkClass = 'hover:text-indigo-600 dark:hover:text-indigo-400 transition-colors';

/** The small links in the footer of the public pages. */
const LegalLinks: React.FC = () => (
  <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-2 text-xs xs:text-sm text-slate-500 dark:text-slate-400">
    <Link to="/terms" className={linkClass}>Terms of Use</Link>
    <Link to="/privacy" className={linkClass}>Privacy Policy</Link>
    {analyticsAvailable && (
      <button type="button" onClick={openCookieSettings} className={`${linkClass} cursor-pointer`}>
        Cookie settings
      </button>
    )}
  </div>
);

export default LegalLinks;
