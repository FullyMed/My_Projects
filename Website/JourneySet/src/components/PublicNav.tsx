import React from 'react';
import { Link } from 'react-router-dom';
import { Compass } from 'lucide-react';

/** The bar on the public pages around the landing page, in the same style as its own. */
const PublicNav: React.FC<{ children?: React.ReactNode }> = ({ children }) => (
  <nav aria-label="Main" className="land-nav sticky top-0 z-40 pt-safe">
    <div className="pl-safe pr-safe">
      <div className="land-gutter flex items-center justify-between gap-3 h-16 lg:h-[72px]">
        <Link to="/" className="flex items-center gap-2 min-w-0 min-h-[44px]">
          <Compass className="h-7 w-7 flex-shrink-0" aria-hidden="true" />
          <span className="font-display text-xl xs:text-2xl font-extrabold tracking-tight truncate">JourneySet</span>
        </Link>
        {children}
      </div>
    </div>
  </nav>
);

export default PublicNav;
