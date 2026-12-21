import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Eye, EyeOff, Loader2, Home } from 'lucide-react';
import PublicNav from '../components/PublicNav';
import { useAuth } from '../hooks/useAuth';
import { usePageMeta } from '../hooks/usePageMeta';
import { initialUrlHash } from '../utils/supabaseClient';

/**
 * Landing page for the password-reset email link. Supabase turns the link's
 * URL hash into a short-lived recovery session (AuthContext sees the
 * PASSWORD_RECOVERY event and App routes here); the user then picks a new
 * password. An expired/used link arrives with `#error_description=...` instead.
 */
const linkError = (() => {
  const params = new URLSearchParams(initialUrlHash.replace(/^#/, ''));
  return params.get('error_description')?.replace(/\+/g, ' ') ?? null;
})();

const ResetPasswordPage: React.FC = () => {
  usePageMeta('Reset password | JourneySet', 'Choose a new password for your JourneySet account.');
  const { user, updatePassword } = useAuth();
  const navigate = useNavigate();
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (password.length < 8) {
      setError('Your password needs at least 8 characters.');
      return;
    }
    if (password !== confirm) {
      setError("The two passwords don't match.");
      return;
    }
    setSaving(true);
    const result = await updatePassword(password);
    setSaving(false);
    if (!result.success) {
      setError(result.error || "We couldn't update your password. Try again in a moment.");
      return;
    }
    navigate('/app/planner', { replace: true });
  };

  const inputClass = 'land-field text-base sm:text-sm focus:outline-none transition-colors';

  return (
    <div className="landing min-h-dvh bg-land-bg text-land-ink flex flex-col">
      <PublicNav />

      <main className="flex-1 flex items-center justify-center px-4 xs:px-6 py-12">
        <div className="w-full max-w-md land-panel rounded-3xl p-6 xs:p-9">
          {user ? (
            <>
              <h1 className="font-display text-2xl xs:text-[1.75rem] leading-tight font-extrabold tracking-tight text-center mb-1.5">
                Choose a new password
              </h1>
              <p className="text-center text-base mb-6 break-all">
                for {user.email}
              </p>
              <form onSubmit={handleSubmit} className="space-y-4">
                <div>
                  <label htmlFor="new-password" className="block text-sm font-semibold mb-1.5">
                    New password
                  </label>
                  <div className="relative">
                    <input
                      id="new-password"
                      type={showPassword ? 'text' : 'password'}
                      value={password}
                      onChange={e => setPassword(e.target.value)}
                      className={`${inputClass} pr-12`}
                      placeholder="At least 8 characters"
                      autoComplete="new-password"
                      minLength={8}
                      required
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      className="absolute right-0 top-0 bottom-0 min-w-[48px] flex items-center justify-center rounded-xl cursor-pointer"
                    >
                      {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </div>
                <div>
                  <label htmlFor="confirm-password" className="block text-sm font-semibold mb-1.5">
                    Confirm new password
                  </label>
                  <input
                    id="confirm-password"
                    type={showPassword ? 'text' : 'password'}
                    value={confirm}
                    onChange={e => setConfirm(e.target.value)}
                    className={inputClass}
                    autoComplete="new-password"
                    required
                  />
                </div>

                {error && (
                  <div role="alert" className="bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/60 rounded-lg px-4 py-3">
                    <p className="text-rose-600 dark:text-rose-400 text-sm">{error}</p>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={saving}
                  className="w-full min-h-[52px] inline-flex items-center justify-center gap-2 bg-land-ink text-land-bg hover:opacity-90 disabled:opacity-60 rounded-full font-bold text-base transition duration-200 cursor-pointer"
                >
                  {saving && <Loader2 className="h-4 w-4 animate-spin" />}
                  {saving ? 'Saving…' : 'Update password'}
                </button>
              </form>
            </>
          ) : (
            <div className="text-center">
              <h1 className="font-display text-2xl xs:text-[1.75rem] leading-tight font-extrabold tracking-tight mb-2">
                This reset link isn't valid
              </h1>
              <p className="text-base mb-6 leading-relaxed">
                {linkError ? `${linkError}. ` : 'It may have expired or already been used. '}
                Request a new one from <strong>Sign in → Forgot password?</strong>
              </p>
              <Link
                to="/"
                className="inline-flex items-center justify-center gap-2 px-6 min-h-[48px] bg-land-ink text-land-bg hover:opacity-90 rounded-full font-bold text-base transition duration-200"
              >
                <Home className="h-4 w-4" />
                Back to home
              </Link>
            </div>
          )}
        </div>
      </main>
    </div>
  );
};

export default ResetPasswordPage;
