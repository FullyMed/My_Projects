import React from 'react';
import { Link } from 'react-router-dom';
import { analyticsAvailable, openCookieSettings } from '../utils/analytics';

const linkClass = 'inline-flex items-center min-h-[32px] hover:underline underline-offset-4';

/** The small links in the footer of the public pages. */
const LegalLinks: React.FC = () => (
  <div className="flex flex-wrap items-center justify-center gap-x-5 gap-y-1 text-sm">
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
