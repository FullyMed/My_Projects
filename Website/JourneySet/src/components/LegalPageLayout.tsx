import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import LegalLinks from './LegalLinks';
import PublicNav from './PublicNav';

interface LegalPageLayoutProps {
  title: string;
  lastUpdated: string;
  children: React.ReactNode;
}

/** Shared nav/footer chrome + prose styling for standalone legal pages (Terms, Privacy). */
const LegalPageLayout: React.FC<LegalPageLayoutProps> = ({ title, lastUpdated, children }) => {
  const { user } = useAuth();
  const homePath = user ? '/app/planner' : '/';

  return (
    <div className="landing min-h-dvh bg-land-bg text-land-ink flex flex-col">
      <PublicNav>
        <Link to={homePath} className="inline-flex items-center gap-1.5 min-h-[44px] text-base font-semibold hover:underline underline-offset-4">
          <ArrowLeft className="h-5 w-5" aria-hidden="true" />
          <span className="sr-only xs:not-sr-only">{user ? 'Back to planner' : 'Back to home'}</span>
        </Link>
      </PublicNav>

      <main className="flex-1 land-gutter w-full pt-8 lg:pt-16 pb-16 lg:pb-28">
        <h1 className="land-title">{title}</h1>
        <p className="mt-4 mb-8 lg:mb-14 text-base">Last updated: {lastUpdated}</p>

        <div className="land-panel rounded-3xl px-5 xs:px-8 lg:px-14 py-8 lg:py-14 max-w-4xl space-y-8 text-base lg:text-lg leading-relaxed [&_p]:max-w-[42rem] [&_ul]:max-w-[42rem] [&_h2]:font-display [&_h2]:text-xl [&_h2]:lg:text-2xl [&_h2]:font-extrabold [&_h2]:tracking-tight [&_h2]:mb-3 [&_p]:mb-3 [&_ul]:list-disc [&_ul]:pl-5 [&_ul]:space-y-1.5 [&_li]:leading-relaxed [&_a]:font-semibold [&_a]:underline [&_a]:underline-offset-4 [&_strong]:font-bold [&_code]:font-mono [&_code]:text-[0.85em] [&_code]:bg-land-ink/10 [&_code]:px-1.5 [&_code]:py-0.5 [&_code]:rounded">
          {children}
        </div>
      </main>

      <footer className="land-solid pb-safe">
        <div className="land-gutter py-8 flex flex-col sm:flex-row items-center justify-between gap-4">
          <p className="text-base">A free planner for your week.</p>
          <LegalLinks />
        </div>
      </footer>
    </div>
  );
};

export default LegalPageLayout;
