import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { X, Eye, EyeOff, Compass, Loader2, MailCheck } from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import { useModalFocus } from '../hooks/useModalFocus';
import { useBackdropClose } from '../hooks/useBackdropClose';
import { MAX_NAME } from '../constants/limits';

interface AuthModalProps {
  mode: 'login' | 'register';
  onClose: () => void;
  onSwitchMode: () => void;
}

const AuthModal: React.FC<AuthModalProps> = ({ mode, onClose, onSwitchMode }) => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [confirmationSentTo, setConfirmationSentTo] = useState<string | null>(null);
  // "Forgot password?" is a sub-step of login mode, not a third mode prop.
  const [forgot, setForgot] = useState(false);
  const [resetSentTo, setResetSentTo] = useState<string | null>(null);
  const { login, register, requestPasswordReset } = useAuth();
  const { modalRef } = useModalFocus(true, onClose);
  const backdrop = useBackdropClose(onClose);

  // The modal stays mounted when switching between sign-in and sign-up, so
  // clear any message left over from the other mode.
  useEffect(() => {
    setError('');
    setConfirmationSentTo(null);
    setForgot(false);
    setResetSentTo(null);
  }, [mode]);

  const showForgot = (value: boolean) => {
    setForgot(value);
    setError('');
    setResetSentTo(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    try {
      if (mode === 'login' && forgot) {
        const result = await requestPasswordReset(email.trim());
        if (!result.success) {
          setError(result.error || "We couldn't send the reset email. Try again in a moment.");
        } else {
          setResetSentTo(email.trim());
        }
      } else if (mode === 'login') {
        const result = await login(email.trim(), password);
        if (!result.success) {
          setError(result.error || "That email and password don't match. Check them and try again.");
        } else {
          onClose();
        }
      } else {
        if (name.trim().length < 2) {
          setError('Your name needs at least 2 characters.');
          setLoading(false);
          return;
        }
        const result = await register(email.trim(), password, name.trim());
        if (!result.success) {
          setError(result.error || "We couldn't create your account. Try again in a moment.");
        } else if (result.needsConfirmation) {
          setConfirmationSentTo(email.trim());
        } else {
          onClose();
        }
      }
    } catch {
      setError('Something went wrong. Try again in a moment.');
    } finally {
      setLoading(false);
    }
  };

  const inputClass = 'land-field text-base sm:text-sm focus:outline-none transition-colors';

  return (
    /*
     * On mobile   → items-end  = sheet slides up from bottom
     * On sm+      → items-center = centred card
     */
    <div
      className="backdrop-enter fixed inset-0 bg-black/50 backdrop-blur-sm flex items-end xs:items-center justify-center xs:p-4 z-50 pb-safe"
      role="presentation"
      {...backdrop}
    >
      <div
        ref={modalRef}
        className={[
          'landing land-panel w-full xs:max-w-md relative shadow-2xl shadow-black/25',
          /* Mobile: full-width rounded top corners + sheet animation */
          'rounded-t-3xl xs:rounded-3xl',
          'sheet-enter',
          /* Let tall content scroll on small phones */
          'max-h-[92dvh] overflow-y-auto',
        ].join(' ')}
        role="dialog"
        aria-modal="true"
        aria-labelledby="auth-modal-title"
      >
        {/* Drag handle on mobile */}
        <div className="flex justify-center pt-3 pb-1 xs:hidden">
          <div className="w-10 h-1 rounded-full bg-land-ink/30" />
        </div>

        <div className="px-6 xs:px-8 pt-4 xs:pt-8 pb-6 xs:pb-8">
          <button
            onClick={onClose}
            aria-label="Close"
            className="absolute top-4 right-4 min-w-[44px] min-h-[44px] flex items-center justify-center hover:bg-land-ink/10 rounded-full transition-colors cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>

          <div className="flex items-center justify-center mb-5 xs:mb-6">
            <Compass className="h-7 w-7 mr-2" aria-hidden="true" />
            <span className="font-display text-xl font-extrabold tracking-tight">JourneySet</span>
          </div>

          <h2
            className="font-display text-2xl xs:text-[1.75rem] leading-tight font-extrabold tracking-tight text-center mb-1.5"
            id="auth-modal-title"
          >
            {forgot ? 'Reset your password' : mode === 'login' ? 'Welcome back' : 'Create your account'}
          </h2>
          <p className="text-center text-balance text-sm xs:text-base mb-5 xs:mb-7">
            {forgot
              ? "Enter your email and we'll send you a link to set a new one."
              : mode === 'login'
              ? 'Sign in to see your week.'
              : "It's free, and you can delete your account at any time."}
          </p>

          {resetSentTo ? (
            <div className="text-center space-y-3 py-2" role="status">
              <div className="w-12 h-12 mx-auto rounded-full bg-land-ink text-land-bg flex items-center justify-center">
                <MailCheck className="h-6 w-6" aria-hidden="true" />
              </div>
              <p className="text-base font-semibold">Check your email</p>
              <p className="text-sm leading-relaxed">
                If an account exists for <span className="font-semibold break-all">{resetSentTo}</span>,
                you'll get a link to set a new password. It can take a few minutes, so check your spam folder too.
              </p>
            </div>
          ) : confirmationSentTo ? (
            <div className="text-center space-y-3 py-2" role="status">
              <div className="w-12 h-12 mx-auto rounded-full bg-land-ink text-land-bg flex items-center justify-center">
                <MailCheck className="h-6 w-6" aria-hidden="true" />
              </div>
              <p className="text-base font-semibold">Check your email</p>
              <p className="text-sm leading-relaxed">
                We sent a confirmation link to <span className="font-semibold break-all">{confirmationSentTo}</span>.
                Open it to activate your account, then sign in.
              </p>
            </div>
          ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            {mode === 'register' && (
              <div>
                <label htmlFor="name-input" className="block text-sm font-semibold mb-1.5">
                  Your name
                </label>
                <input
                  id="name-input"
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className={inputClass}
                  placeholder="e.g. Alex"
                  required
                  maxLength={MAX_NAME}
                  autoComplete="name"
                />
              </div>
            )}

            <div>
              <label htmlFor="email-input" className="block text-sm font-semibold mb-1.5">
                Email address
              </label>
              <input
                id="email-input"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className={inputClass}
                placeholder="you@example.com"
                required
                autoComplete="email"
                inputMode="email"
              />
            </div>

            {!forgot && (
            <div>
              <label htmlFor="password-input" className="block text-sm font-semibold mb-1.5">
                Password
              </label>
              <div className="relative">
                <input
                  id="password-input"
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className={`${inputClass} pr-12`}
                  placeholder={mode === 'register' ? 'At least 8 characters' : 'Your password'}
                  required
                  minLength={mode === 'register' ? 8 : undefined}
                  autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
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
              {mode === 'login' && (
                <div className="mt-2 text-right">
                  <button
                    type="button"
                    onClick={() => showForgot(true)}
                    className="land-link text-sm min-h-[32px] cursor-pointer"
                  >
                    Forgot password?
                  </button>
                </div>
              )}
            </div>
            )}

            {error && (
              <div role="alert" className="bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/60 rounded-lg px-4 py-3">
                <p className="text-rose-600 dark:text-rose-400 text-sm">{error}</p>
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              aria-busy={loading}
              className="w-full min-h-[52px] inline-flex items-center justify-center gap-2 bg-land-ink text-land-bg hover:opacity-90 disabled:opacity-60 rounded-full font-bold text-base transition duration-200 cursor-pointer mt-2"
            >
              {loading && <Loader2 className="h-4 w-4 animate-spin" />}
              {loading ? 'Please wait…' : forgot ? 'Send reset link' : mode === 'login' ? 'Sign in' : 'Create account'}
            </button>

            {mode === 'register' && (
              <p className="text-center text-sm leading-relaxed">
                By creating an account, you agree to our{' '}
                <Link to="/terms" className="land-link">Terms of Use</Link>
                {' '}and{' '}
                <Link to="/privacy" className="land-link">Privacy Policy</Link>.
              </p>
            )}
          </form>
          )}

          {forgot ? (
            <p className="mt-5 xs:mt-6 text-center text-base">
              <button
                onClick={() => showForgot(false)}
                className="land-link min-h-[32px] cursor-pointer"
              >
                Back to sign in
              </button>
            </p>
          ) : (
            <p className="mt-5 xs:mt-6 text-center text-base">
              {mode === 'login' ? "Don't have an account? " : 'Already have an account? '}
              <button
                onClick={onSwitchMode}
                className="land-link min-h-[32px] cursor-pointer"
              >
                {mode === 'login' ? 'Sign up' : 'Sign in'}
              </button>
            </p>
          )}
        </div>
      </div>
    </div>
  );
};

export default AuthModal;
