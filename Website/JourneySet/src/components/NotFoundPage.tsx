import React from 'react';
import { Link } from 'react-router-dom';
import { Home, ArrowLeft } from 'lucide-react';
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

  const message = (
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
  );

  if (!fullPage) return <div className="min-h-[70vh] flex items-center justify-center">{message}</div>;

  return (
    <div className="landing min-h-dvh bg-land-bg text-land-ink flex flex-col">
      <PublicNav />

      <main className="flex-1 flex items-center justify-center">
        {message}
      </main>

      <footer className="land-solid pb-safe">
        <p className="land-gutter py-8 text-base text-center">A free planner for your week.</p>
      </footer>
    </div>
  );
};

export default NotFoundPage;
