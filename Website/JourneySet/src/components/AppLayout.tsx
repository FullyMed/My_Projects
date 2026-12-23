import React, { useState, useEffect } from 'react';
import { Link, useLocation } from 'react-router-dom';
import {
  Calendar,
  Target,
  CheckSquare,
  LogOut,
  Palette,
  Compass,
  Menu,
  X,
  Settings,
  Maximize2,
  Minimize2,
  Loader2,
} from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import { useTheme } from '../hooks/useTheme';
import { useCompactMode } from '../hooks/useCompactMode';
import { useMediaQuery } from '../hooks/useMediaQuery';
import { useModalFocus } from '../hooks/useModalFocus';
import QuoteDisplay from './QuoteDisplay';

interface AppLayoutProps {
  children: React.ReactNode;
}

const AppLayout: React.FC<AppLayoutProps> = ({ children }) => {
  const [menuOpen, setMenuOpen] = useState(false);
  const { user, logout, signingOut } = useAuth();
  const { theme, setTheme, themes } = useTheme();
  const { isCompact, toggleCompact } = useCompactMode();
  // Below this the sidebar is a drawer (`lg` in tailwind.config.js, `.drawer` in index.css).
  const isWide = useMediaQuery('(min-width: 1024px)');
  const drawerOpen = menuOpen && !isWide;
  // The narrow sidebar makes room beside the page. A drawer lies on top of it, so it keeps its words.
  const isNarrow = isCompact && isWide;
  const location = useLocation();
  const closeMenu = () => setMenuOpen(false);
  const { modalRef: drawerRef } = useModalFocus<HTMLElement>(drawerOpen, closeMenu);

  // Turning a tablet sideways puts the sidebar back in the page. The drawer
  // shouldn't pop up again when it's turned back.
  useEffect(() => {
    if (isWide) setMenuOpen(false);
  }, [isWide]);

  const currentTheme = themes.find((t) => t.id === theme);
  const cycleTheme = () => {
    const idx = themes.findIndex((t) => t.id === theme);
    setTheme(themes[(idx + 1) % themes.length].id);
  };

  const navigation = [
    { path: '/app/planner', name: 'Weekly planner', icon: CheckSquare },
    { path: '/app/goals', name: 'Goal tracker', icon: Target },
    { path: '/app/calendar', name: 'Event calendar', icon: Calendar },
    { path: '/app/settings', name: 'Settings', icon: Settings },
  ];

  const isActive = (path: string) => location.pathname === path;

  const sidebarWidth = isNarrow ? 'w-[76px]' : 'w-[272px]';
  const mainOffset = isCompact ? 'lg:ml-[76px]' : 'lg:ml-[272px]';
  const rowClass = `w-full flex items-center rounded-full text-[0.9375rem] font-semibold min-h-[44px] transition duration-150 cursor-pointer ${
    isNarrow ? 'justify-center' : 'px-4 gap-3'
  }`;

  return (
    <div className="app-shell min-h-dvh">
      <a
        href="#main"
        className="btn btn-solid sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[70] focus:px-5 focus:py-2.5"
      >
        Skip to content
      </a>

      {/* Behind the open drawer */}
      <div
        className={`drawer-shade fixed inset-0 bg-black/50 lg:hidden z-[45] ${drawerOpen ? 'is-open' : ''}`}
        onClick={closeMenu}
        aria-hidden="true"
      />

      {/* ── Sidebar: part of the page on wide screens, a drawer below lg ── */}
      <aside
        ref={drawerRef}
        id="app-sidebar"
        aria-label="Main"
        className={`drawer fixed inset-y-0 left-0 max-w-[calc(100vw-3.5rem)] bg-land-bg shadow-2xl lg:shadow-none z-50 pt-safe ${sidebarWidth} ${
          drawerOpen ? 'is-open' : ''
        }`}
      >
        <div className={`h-full flex flex-col ${isNarrow ? 'px-3 py-5' : 'px-4 py-5'}`}>
          {/* Logo */}
          <div className={`flex items-center ${isNarrow ? 'justify-center' : 'justify-between pl-4'}`}>
            <Link to="/app/planner" onClick={closeMenu} className={`flex items-center min-h-[44px] hover:opacity-80 transition-opacity ${isNarrow ? '' : 'gap-2.5'}`}>
              <Compass className="h-6 w-6 flex-shrink-0" aria-hidden="true" />
              <span className={isNarrow ? 'sr-only' : 'font-display text-[1.375rem] font-extrabold tracking-tight'}>
                JourneySet
              </span>
            </Link>
            {!isNarrow && (
              <button onClick={closeMenu} aria-label="Close menu" className="icon-btn lg:hidden">
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            )}
          </div>

          <div className="flex-1 min-h-0 overflow-y-auto scrollbar-hide -mx-1 px-1 mt-5 flex flex-col">
            <nav aria-label="Pages">
              <ul className="space-y-1 py-1">
                {navigation.map((item) => {
                  const active = isActive(item.path);
                  return (
                    <li key={item.path} title={isNarrow ? item.name : undefined}>
                      <Link
                        to={item.path}
                        onClick={closeMenu}
                        data-autofocus={active || undefined}
                        aria-current={active ? 'page' : undefined}
                        aria-label={isNarrow ? item.name : undefined}
                        className={`${rowClass} ${active ? 'bg-fg text-on-fg' : 'hover:bg-fg/10'}`}
                      >
                        <item.icon className="h-5 w-5 flex-shrink-0" aria-hidden="true" />
                        {!isNarrow && item.name}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </nav>
            {/* The narrow sidebar has no room for it. */}
            {!isNarrow && <QuoteDisplay />}
          </div>

          {/* Theme, compact mode and the account */}
          <div className="pt-3 space-y-1 pb-safe">
            {isNarrow ? (
              <button
                onClick={cycleTheme}
                title={`Theme: ${currentTheme?.label ?? ''}`}
                aria-label="Change theme"
                className={`${rowClass} hover:bg-fg/10`}
              >
                <Palette className="h-5 w-5 flex-shrink-0" aria-hidden="true" />
              </button>
            ) : (
              <div role="group" aria-label="Theme" className="flex items-center justify-between px-1.5">
                {themes.map((t) => (
                  <button
                    key={t.id}
                    onClick={() => setTheme(t.id)}
                    title={t.label}
                    aria-label={`${t.label} theme`}
                    aria-pressed={theme === t.id}
                    className="group/swatch w-11 h-11 rounded-full flex items-center justify-center cursor-pointer"
                  >
                    <span
                      className={`w-6 h-6 rounded-full ring-2 ring-offset-2 ring-offset-land-bg transition-shadow ${
                        theme === t.id ? 'ring-fg' : 'ring-fg/25 group-hover/swatch:ring-fg/60'
                      }`}
                      style={{ background: `linear-gradient(135deg, ${t.base} 50%, ${t.swatch} 50%)` }}
                    />
                  </button>
                ))}
              </div>
            )}

            <button
              onClick={toggleCompact}
              title={`Toggle ${isCompact ? 'normal' : 'compact'} mode`}
              aria-label={isNarrow ? 'Turn off compact mode' : undefined}
              aria-pressed={isCompact}
              className={`${rowClass} hover:bg-fg/10`}
            >
              {isNarrow ? (
                <Maximize2 className="h-5 w-5 flex-shrink-0" aria-hidden="true" />
              ) : (
                <Minimize2 className="h-5 w-5 flex-shrink-0" aria-hidden="true" />
              )}
              {!isNarrow && 'Compact mode'}
            </button>

            <button
              onClick={logout}
              aria-disabled={signingOut}
              aria-label={isNarrow ? 'Sign out' : undefined}
              title={isNarrow ? 'Sign out' : undefined}
              className={`${rowClass} hover:bg-fg/10`}
            >
              {signingOut ? (
                <Loader2 className="h-5 w-5 flex-shrink-0 animate-spin" aria-hidden="true" />
              ) : (
                <LogOut className="h-5 w-5 flex-shrink-0" aria-hidden="true" />
              )}
              {!isNarrow && (signingOut ? 'Signing out…' : 'Sign out')}
            </button>

            {!isNarrow && (
              <div className="px-4 pt-2 leading-snug">
                <p className="text-sm font-bold truncate">{user?.name}</p>
                <p className="text-[0.8125rem] text-fg/80 truncate">{user?.email}</p>
              </div>
            )}
          </div>
        </div>
      </aside>

      {/* ── Main content ── */}
      <div className={`${mainOffset} flex flex-col min-h-dvh`} {...(drawerOpen ? { inert: '' } : {})}>
        {/* Phones and tablets: the sidebar is hidden, so the menu and the name go here */}
        <header className="land-nav lg:hidden sticky top-0 z-40 pt-safe">
          <div className="flex items-center gap-1 px-3 xs:px-4 h-14">
            <button
              onClick={() => setMenuOpen(true)}
              className="icon-btn"
              aria-label="Open menu"
              aria-expanded={drawerOpen}
              aria-controls="app-sidebar"
            >
              <Menu className="h-5 w-5" aria-hidden="true" />
            </button>
            <Link to="/app/planner" className="flex items-center gap-2 min-w-0 min-h-[44px] px-1">
              <Compass className="h-5 w-5 flex-shrink-0" aria-hidden="true" />
              <span className="font-display text-xl font-extrabold tracking-tight">JourneySet</span>
            </Link>
          </div>
        </header>

        {/* Page content */}
        <main id="main" tabIndex={-1} className="flex-1 pb-safe focus:outline-none">
          <div className={isCompact ? 'p-3 xs:p-4 lg:p-5' : 'px-4 pt-4 pb-8 xs:px-5 sm:px-6 lg:pl-4 lg:pr-8 lg:pt-8'}>
            {children}
          </div>
        </main>
      </div>
    </div>
  );
};

export default AppLayout;
