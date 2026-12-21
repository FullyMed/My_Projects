import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { Check, Loader2 } from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import { useTheme } from '../hooks/useTheme';
import { useCompactMode } from '../hooks/useCompactMode';
import { storage } from '../utils/storage';
import { getLastSync } from '../api/plannerApi';
import { formatDistanceToNow } from 'date-fns';
import { usePageMeta } from '../hooks/usePageMeta';
import { useModalFocus } from '../hooks/useModalFocus';
import { useBackdropClose } from '../hooks/useBackdropClose';
import DeleteAccountDialog from '../components/DeleteAccountDialog';

/** Heading on the left, settings on the right; stacked on small screens. */
const SettingsSection: React.FC<{ title: string; children: React.ReactNode }> = ({ title, children }) => (
  <section className="grid lg:grid-cols-[13rem_minmax(0,1fr)] gap-x-8 gap-y-4">
    <h2 className="font-display text-2xl leading-tight font-extrabold tracking-tight">{title}</h2>
    <div className="space-y-6">{children}</div>
  </section>
);

interface SettingsRowProps {
  label: string;
  hint: string;
  hintId?: string;
  /** The button. */
  children: React.ReactNode;
}

const SettingsRow: React.FC<SettingsRowProps> = ({ label, hint, hintId, children }) => (
  <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
    <div className="flex-1 min-w-[15rem] max-w-prose">
      <p className="text-base font-bold">{label}</p>
      <p id={hintId} className="text-[0.9375rem] text-fg/80 leading-snug">{hint}</p>
    </div>
    {children}
  </div>
);

const SettingsPage: React.FC = () => {
  usePageMeta(
    'Settings | JourneySet',
    'Change your theme, see when your changes were last saved, or delete your account.'
  );
  const { user, logout, logoutEverywhere } = useAuth();
  const { theme, setTheme, themes } = useTheme();
  const { isCompact, toggleCompact } = useCompactMode();
  const [showResetModal, setShowResetModal] = useState(false);
  const [showDeleteAccount, setShowDeleteAccount] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [signOutError, setSignOutError] = useState('');
  const [lastSync, setLastSync] = useState<string | null>(null);
  const { modalRef: resetModalRef } = useModalFocus(showResetModal, () => setShowResetModal(false));
  const resetBackdrop = useBackdropClose(() => setShowResetModal(false));

  const handleResetData = () => {
    if (user) {
      storage.clearUserCache(user.id);
      setShowResetModal(false);
    }
  };

  const handleSignOutEverywhere = async () => {
    if (signingOut) return;
    setSigningOut(true);
    setSignOutError('');
    const { success, error } = await logoutEverywhere();
    // On success the app has already gone back to the landing page.
    if (!success) {
      setSignOutError(error ?? '');
      setSigningOut(false);
    }
  };

  useEffect(() => {
    setLastSync(getLastSync());
    const interval = setInterval(() => setLastSync(getLastSync()), 5000);
    return () => clearInterval(interval);
  }, []);

  return (
    <>
      <h1 className="app-title mb-8 lg:mb-12">Settings</h1>

      <div className="max-w-5xl space-y-12 lg:space-y-16">
        <SettingsSection title="Theme">
          <div className="grid grid-cols-6 sm:grid-cols-5 gap-2.5" role="group" aria-label="Colour theme">
            {themes.map((t) => (
              <button
                key={t.id}
                onClick={() => setTheme(t.id)}
                aria-pressed={theme === t.id}
                // data-theme gives each button its own theme's colours
                data-theme={t.id}
                className={`theme-pane col-span-2 [&:nth-child(n+4)]:col-span-3 sm:!col-span-1 ${theme === t.id ? 'is-chosen' : ''}`}
              >
                <span className="theme-pane-sun" aria-hidden="true" />
                <span className="relative flex items-center gap-1.5">
                  {t.label}
                  {theme === t.id && <Check className="h-5 w-5" strokeWidth={3} aria-hidden="true" />}
                </span>
              </button>
            ))}
          </div>
        </SettingsSection>

        <SettingsSection title="Layout">
          <SettingsRow label="Compact mode" hint="A narrower sidebar and tighter spacing">
            <button onClick={toggleCompact} className="btn btn-soft" aria-label={`${isCompact ? 'Turn off' : 'Turn on'} compact mode`}>
              {isCompact ? 'Turn off' : 'Turn on'}
            </button>
          </SettingsRow>
        </SettingsSection>

        <SettingsSection title="Account">
          <dl className="grid sm:grid-cols-3 gap-x-6 gap-y-4">
            {[
              { label: 'Name', value: user?.name },
              { label: 'Email', value: user?.email },
              {
                label: lastSync ? 'Last saved' : 'Nothing saved yet',
                value: lastSync
                  ? formatDistanceToNow(new Date(lastSync), { addSuffix: true })
                  : 'Your changes save as you make them.',
              },
            ].map(({ label, value }) => (
              <div key={label} className="min-w-0">
                <dt className="text-sm text-fg/80">{label}</dt>
                <dd className="text-base font-bold break-words">{value}</dd>
              </div>
            ))}
          </dl>
        </SettingsSection>

        <SettingsSection title="Signing out">
          <SettingsRow label="This browser" hint="Your other devices stay signed in.">
            <button onClick={logout} className="btn btn-soft">Sign out</button>
          </SettingsRow>
          <SettingsRow
            label="Every device"
            hintId="sign-out-everywhere-hint"
            hint="Use this if you lost a device or left yourself signed in somewhere. Your other devices can take up to an hour to sign out."
          >
            <button
              onClick={handleSignOutEverywhere}
              disabled={signingOut}
              aria-describedby="sign-out-everywhere-hint"
              className="btn btn-soft"
            >
              {signingOut && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
              Sign out on all devices
            </button>
          </SettingsRow>
          {signOutError && (
            <p role="alert" className="text-[0.9375rem] font-semibold text-danger">{signOutError}</p>
          )}
        </SettingsSection>

        <SettingsSection title="Your data">
          <SettingsRow label="Offline copy" hint="The copy of your tasks, goals and events kept in this browser.">
            <button onClick={() => setShowResetModal(true)} className="btn btn-soft">Clear offline copy</button>
          </SettingsRow>
          <SettingsRow label="Your account" hint="Deletes your account and all your tasks, goals and events for good.">
            <button onClick={() => setShowDeleteAccount(true)} className="btn btn-danger">Delete account</button>
          </SettingsRow>
        </SettingsSection>

        <p className="flex flex-wrap gap-x-6 text-[0.9375rem]">
          <Link to="/terms" className="land-link min-h-[44px] inline-flex items-center">Terms of Use</Link>
          <Link to="/privacy" className="land-link min-h-[44px] inline-flex items-center">Privacy Policy</Link>
        </p>
      </div>

      {showDeleteAccount && <DeleteAccountDialog onClose={() => setShowDeleteAccount(false)} />}

      {/* Reset Confirmation Modal */}
      {showResetModal && (
        <div
          className="backdrop-enter fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50"
          role="presentation"
          {...resetBackdrop}
        >
          <div
            ref={resetModalRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby="reset-modal-title"
            className="modal-pop sheet rounded-[1.75rem] p-6 w-full max-w-sm shadow-2xl"
          >
            <h3 id="reset-modal-title" className="font-display text-2xl leading-tight font-extrabold tracking-tight mb-2">
              Clear the offline copy?
            </h3>
            <p className="text-[0.9375rem] leading-relaxed mb-6">
              This removes the copy of your tasks, goals and events kept in this browser. Everything in your account stays as it is.
            </p>
            <div className="flex gap-2">
              <button
                onClick={() => setShowResetModal(false)}
                className="btn btn-soft flex-1"
              >
                Cancel
              </button>
              <button
                onClick={handleResetData}
                className="btn btn-danger flex-1"
              >
                Clear
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};

export default SettingsPage;
