import React from 'react';
import { Link } from 'react-router-dom';
import { Home, ArrowLeft, MapPinOff } from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import { usePageMeta } from '../hooks/usePageMeta';
import PublicNav from './PublicNav';

interface NotFoundPageProps {
  /** false when rendered inside AppLayout, which already provides nav/sidebar/footer chrome */
  fullPage?: boolean;
}

const NotFoundPage: React.FC<NotFoundPageProps> = ({ fullPage = true }) => {
  usePageMeta(
    'Page not found | JourneySet',
    "We can't find that page. The link may be old, or the address may have a typo."
  );
  const { user } = useAuth();
  const homePath = user ? '/app/planner' : '/';
  const homeLabel = user ? 'Back to planner' : 'Back to home';

  // Inside the planner it looks like the rest of the planner.
  if (!fullPage) {
    return (
      <div className="min-h-[60vh] flex items-center justify-center">
        <div className="flex flex-col items-center justify-center text-center px-4 xs:px-6 py-16 xs:py-24">
          <div className="relative mb-6 xs:mb-8">
            <div className="absolute inset-0 -z-10 blur-3xl bg-gradient-to-br from-indigo-200/60 to-violet-200/40 dark:from-indigo-950/50 dark:to-violet-950/30 rounded-full" />
            <div className="w-16 h-16 xs:w-20 xs:h-20 rounded-2xl bg-gradient-to-br from-indigo-500 to-violet-600 flex items-center justify-center shadow-lg shadow-indigo-500/25">
              <MapPinOff className="h-8 w-8 xs:h-10 xs:w-10 text-on-accent" />
            </div>
          </div>

          <p className="text-6xl xs:text-7xl md:text-8xl font-extrabold bg-gradient-to-r from-indigo-600 via-violet-600 to-indigo-500 bg-clip-text text-transparent tracking-tight mb-2 xs:mb-3">
            404
          </p>
          <h1 className="text-balance text-xl xs:text-2xl md:text-3xl font-bold text-slate-900 dark:text-white mb-2 xs:mb-3 tracking-tight">
            We can't find that page
          </h1>
          <p className="text-sm xs:text-base text-slate-600 dark:text-slate-400 max-w-md mb-8 xs:mb-10">
            The link may be old, or the address may have a typo.
          </p>

          <div className="flex flex-col xs:flex-row gap-3 w-full xs:w-auto px-4 xs:px-0">
            <Link
              to={homePath}
              className="inline-flex items-center justify-center gap-2 w-full xs:w-auto px-6 min-h-[48px] bg-gradient-to-r from-indigo-600 to-violet-600 hover:from-indigo-500 hover:to-violet-500 text-on-accent rounded-xl font-semibold text-sm transition duration-200 shadow-sm shadow-indigo-500/25 cursor-pointer"
            >
              <Home className="h-4 w-4" />
              {homeLabel}
            </Link>
            <button
              onClick={() => window.history.back()}
              className="inline-flex items-center justify-center gap-2 w-full xs:w-auto px-6 min-h-[48px] bg-white dark:bg-slate-900 text-slate-900 dark:text-white border border-slate-200 dark:border-slate-700 hover:border-indigo-300 dark:hover:border-indigo-700 rounded-xl font-semibold text-sm transition duration-200 cursor-pointer"
            >
              <ArrowLeft className="h-4 w-4" />
              Go back
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="landing min-h-dvh bg-land-bg text-land-ink flex flex-col">
      <PublicNav />

      <main className="flex-1 flex items-center justify-center">
        <div className="flex flex-col items-center justify-center text-center px-4 xs:px-6 py-16 xs:py-24">
          <p className="font-display text-[34vw] sm:text-[13rem] leading-[0.85] font-extrabold tracking-tighter mb-6">404</p>
          <h1 className="text-balance font-display text-2xl xs:text-3xl font-extrabold mb-2 xs:mb-3 tracking-tight">
            We can't find that page
          </h1>
          <p className="text-base max-w-md mb-8 xs:mb-10">
            The link may be old, or the address may have a typo.
          </p>

          <div className="flex flex-col xs:flex-row gap-3 w-full xs:w-auto px-4 xs:px-0">
            <Link
              to={homePath}
              className="inline-flex items-center justify-center gap-2 w-full xs:w-auto px-6 min-h-[48px] bg-land-ink text-land-bg hover:opacity-90 rounded-full font-bold text-base transition duration-200 cursor-pointer"
            >
              <Home className="h-4 w-4" />
              {homeLabel}
            </Link>
            <button
              onClick={() => window.history.back()}
              className="inline-flex items-center justify-center gap-2 w-full xs:w-auto px-6 min-h-[48px] bg-land-ink/10 hover:bg-land-ink/20 rounded-full font-bold text-base transition duration-200 cursor-pointer"
            >
              <ArrowLeft className="h-4 w-4" />
              Go back
            </button>
          </div>
        </div>
      </main>

      <footer className="land-solid pb-safe">
        <p className="land-gutter py-8 text-base text-center">A free planner for your week.</p>
      </footer>
    </div>
  );
};

export default NotFoundPage;
