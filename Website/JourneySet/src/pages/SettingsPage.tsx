import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { Check, Loader2 } from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import { useTheme } from '../hooks/useTheme';
import { useCompactMode } from '../hooks/useCompactMode';
import { storage } from '../utils/storage';
import { getLastSync } from '../api/plannerApi';
import { getAllMyData } from '../api/accountApi';
import { downloadFile } from '../utils/downloadFile';
import { format, formatDistanceToNow } from 'date-fns';
import { usePageMeta } from '../hooks/usePageMeta';
import ConfirmDialog from '../components/ConfirmDialog';
import ChangeNameModal from '../components/ChangeNameModal';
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
  hint?: string;
  /** The button, if there is one. */
  children?: React.ReactNode;
}

const SettingsRow: React.FC<SettingsRowProps> = ({ label, hint, children }) => (
  <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
    <div className="flex-1 min-w-[min(15rem,100%)] max-w-prose">
      <p className="text-base font-bold">{label}</p>
      <p className="text-[0.9375rem] text-fg/80 leading-snug break-words">{hint}</p>
    </div>
    {children}
  </div>
);

interface Note {
  text: string;
  isError?: boolean;
}

/** What happened after a button was pressed. The empty box is always there, so screen readers announce what goes in. */
const NoteLine: React.FC<{ note: Note | null }> = ({ note }) => (
  <div role="status" className="!mt-3 empty:!mt-0">
    {note && <p className={`max-w-prose text-[0.9375rem] font-semibold ${note.isError ? 'text-danger' : ''}`}>{note.text}</p>}
  </div>
);

const Spinner = () => <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />;

const SettingsPage: React.FC = () => {
  usePageMeta(
    'Settings | JourneySet',
    'Change your theme, name or password, download your data, or delete your account.'
  );
  const { user, logout, signingOut, logoutEverywhere, requestPasswordReset } = useAuth();
  const { theme, setTheme, themes } = useTheme();
  const { isCompact, toggleCompact } = useCompactMode();
  const [dialog, setDialog] = useState<'name' | 'offline-copy' | 'account' | null>(null);
  /** The button that's waiting for the server. */
  const [busy, setBusy] = useState<'password' | 'everywhere' | 'download' | null>(null);
  const [passwordNote, setPasswordNote] = useState<Note | null>(null);
  const [signOutNote, setSignOutNote] = useState<Note | null>(null);
  const [dataNote, setDataNote] = useState<Note | null>(null);
  const [lastSync, setLastSync] = useState<string | null>(null);
  const closeDialog = () => setDialog(null);

  const emailPasswordLink = async () => {
    if (!user || busy) return;
    setBusy('password');
    setPasswordNote(null);
    const { success, error } = await requestPasswordReset(user.email);
    setPasswordNote(
      success
        ? { text: `We sent a link to ${user.email}. It can take a few minutes, so check your spam folder too.` }
        : { text: error ?? '', isError: true }
    );
    setBusy(null);
  };

  const signOutEverywhere = async () => {
    if (busy) return;
    setBusy('everywhere');
    setSignOutNote(null);
    const { success, error } = await logoutEverywhere();
    // On success the app has already gone back to the landing page.
    if (!success) {
      setSignOutNote({ text: error ?? '', isError: true });
      setBusy(null);
    }
  };

  const downloadMyData = async () => {
    if (!user || busy) return;
    setBusy('download');
    setDataNote(null);
    try {
      const data = await getAllMyData(user.id);
      const now = new Date();
      const file = { name: user.name, email: user.email, downloaded_at: now.toISOString(), ...data };
      downloadFile(`journeyset-${format(now, 'yyyy-MM-dd')}.json`, JSON.stringify(file, null, 2), 'application/json');
      setDataNote({ text: 'Your download has started.' });
    } catch (err) {
      console.error('Error downloading the data:', err);
      setDataNote({ text: "We couldn't get your data. Check your connection and try again.", isError: true });
    }
    setBusy(null);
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
          <SettingsRow label="Name" hint={user?.name}>
            <button onClick={() => setDialog('name')} className="btn btn-soft">Change name</button>
          </SettingsRow>
          <SettingsRow label="Email" hint={user?.email} />
          <SettingsRow label="Password" hint="We'll email you a link to set a new one.">
            <button onClick={emailPasswordLink} aria-disabled={busy !== null} className="btn btn-soft">
              {busy === 'password' && <Spinner />}
              Email me a link
            </button>
          </SettingsRow>
          <NoteLine note={passwordNote} />
        </SettingsSection>

        <SettingsSection title="Signing out">
          <SettingsRow label="This browser" hint="Your other devices stay signed in.">
            <button onClick={logout} aria-disabled={signingOut} className="btn btn-soft">
              {signingOut && <Spinner />}
              {signingOut ? 'Signing out…' : 'Sign out'}
            </button>
          </SettingsRow>
          <SettingsRow
            label="Every device"
            hint="Use this if you lost a device or left yourself signed in somewhere. Your other devices can take up to an hour to sign out."
          >
            <button onClick={signOutEverywhere} aria-disabled={busy !== null} className="btn btn-soft">
              {busy === 'everywhere' && <Spinner />}
              Sign out on all devices
            </button>
          </SettingsRow>
          <NoteLine note={signOutNote} />
        </SettingsSection>

        <SettingsSection title="Your data">
          <SettingsRow
            label="Last saved"
            hint={
              lastSync
                ? `${formatDistanceToNow(new Date(lastSync), { addSuffix: true })}, from this browser`
                : 'Nothing yet in this browser. Your changes save as you make them.'
            }
          />
          <SettingsRow label="A copy to keep" hint="All your tasks, goals and events in one file (JSON).">
            <button onClick={downloadMyData} aria-disabled={busy !== null} className="btn btn-soft">
              {busy === 'download' && <Spinner />}
              Download my data
            </button>
          </SettingsRow>
          <NoteLine note={dataNote} />
          <SettingsRow label="Offline copy" hint="The copy of your tasks, goals and events kept in this browser.">
            <button onClick={() => setDialog('offline-copy')} className="btn btn-soft">Clear offline copy</button>
          </SettingsRow>
          <SettingsRow label="Your account" hint="Deletes your account and all your tasks, goals and events for good.">
            <button onClick={() => setDialog('account')} className="btn btn-danger">Delete account</button>
          </SettingsRow>
        </SettingsSection>

        <p className="flex flex-wrap gap-x-6 text-[0.9375rem]">
          <Link to="/terms" className="land-link min-h-[44px] inline-flex items-center">Terms of Use</Link>
          <Link to="/privacy" className="land-link min-h-[44px] inline-flex items-center">Privacy Policy</Link>
        </p>
      </div>

      {dialog === 'name' && <ChangeNameModal onClose={closeDialog} />}
      {dialog === 'account' && <DeleteAccountDialog onClose={closeDialog} />}
      {dialog === 'offline-copy' && (
        <ConfirmDialog
          title="Clear the offline copy?"
          message="This removes the copy of your tasks, goals and events kept in this browser. Everything in your account stays as it is."
          confirmLabel="Clear"
          onConfirm={async () => {
            if (user) storage.clearUserCache(user.id);
            return null;
          }}
          onClose={closeDialog}
        />
      )}
    </>
  );
};

export default SettingsPage;
