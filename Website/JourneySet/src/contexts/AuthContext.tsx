import React, { createContext, useState, useEffect, useRef, ReactNode } from 'react';
import type { User as AuthUser } from '@supabase/supabase-js';
import { User } from '../types';
import { supabase, AUTH_STORAGE_KEY, getStoredAuthUser, removeStoredSession } from '../utils/supabaseClient';
import { storage } from '../utils/storage';
import { withTimeout } from '../utils/withTimeout';
import { clearLastSync } from '../api/plannerApi';
import { saveProfileName } from '../api/accountApi';
import { trackSignUp } from '../utils/analytics';

interface AuthContextType {
  user: User | null;
  login: (email: string, password: string) => Promise<{ success: boolean; error?: string }>;
  register: (
    email: string,
    password: string,
    name: string
  ) => Promise<{ success: boolean; error?: string; needsConfirmation?: boolean }>;
  /** Signs out of this browser only. */
  logout: () => Promise<void>;
  /** True while logout() waits for the server, which can take a few seconds. */
  signingOut: boolean;
  /** Signs out of every browser and device. Fails, and keeps you signed in, when the server can't be reached. */
  logoutEverywhere: () => Promise<{ success: boolean; error?: string }>;
  /** Sends a password-reset email whose link lands on /reset-password. */
  requestPasswordReset: (email: string) => Promise<{ success: boolean; error?: string }>;
  /** Sets a new password for the signed-in (or recovery-session) user. */
  updatePassword: (password: string) => Promise<{ success: boolean; error?: string }>;
  /** Changes the name shown in the app. */
  updateName: (name: string) => Promise<boolean>;
  /** True after the user arrived via a password-reset email link, until they set a new password. */
  passwordRecovery: boolean;
  /** Permanently deletes the signed-in user's account and all their data. */
  deleteAccount: () => Promise<{ success: boolean; error?: string }>;
  loading: boolean;
  isLoading: boolean;
}

const NO_ANSWER = "We couldn't reach the server. Check your connection and try again.";

/** How long sign-in, sign-up and the other account requests wait for an answer. */
const AUTH_TIMEOUT_MS = 15000;

/**
 * Supabase Auth returns short technical messages ("Invalid login credentials").
 * Turn the common ones into plain sentences; pass anything else through.
 */
const friendlyAuthError = (message: string): string => {
  const m = message.toLowerCase();
  if (m.includes('invalid login credentials')) return "That email and password don't match. Check them and try again.";
  if (m.includes('email not confirmed')) return 'Confirm your email first. Open the link we sent you, then sign in.';
  if (m.includes('already registered')) return 'There is already an account with that email. Try signing in instead.';
  if (m.includes('rate limit') || m.includes('for security purposes')) return "You've asked for that too many times. Wait a few minutes and try again.";
  if (m.includes('should be different from the old password')) return 'Pick a password you haven\'t used for this account before.';
  if (m.includes('weak') || m.includes('easy to guess')) return 'That password is too easy to guess. Try a longer one.';
  if (m.includes('invalid format')) return "That email address doesn't look right.";
  if (m.includes('session missing') || m.includes('jwt expired')) return 'Your sign-in has ended. Sign in again and retry.';
  if (m.includes('failed to fetch') || m.includes('network')) return NO_ANSWER;
  return message;
};

/**
 * Sends one request to Supabase Auth and turns whatever goes wrong into a
 * sentence. It gives up after a while: a paused project never answers, and the
 * button would spin for ever.
 */
const ask = async <T extends { error: { message: string } | null }>(
  request: PromiseLike<T>
): Promise<{ answer: T; error?: undefined } | { answer?: undefined; error: string }> => {
  try {
    const answer = await withTimeout(Promise.resolve(request), AUTH_TIMEOUT_MS);
    return answer.error ? { error: friendlyAuthError(answer.error.message) } : { answer };
  } catch {
    return { error: NO_ANSWER };
  }
};

/** How long signing out waits for the server before it ends the session on this device anyway. */
const SIGN_OUT_WAIT_MS = 4000;

const SIGN_OUT_EVERYWHERE_ERROR = "We couldn't reach the server, so you're still signed in on all your devices. Check your connection and try again.";

export const AuthContext = createContext<AuthContextType | undefined>(undefined);

interface AuthProviderProps {
  children: ReactNode;
}

export const AuthProvider: React.FC<AuthProviderProps> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [passwordRecovery, setPasswordRecovery] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const currentUserId = useRef<string | null>(null);

  useEffect(() => {
    let settled = false;

    const resolve = () => {
      if (!settled) {
        settled = true;
        setLoading(false);
      }
    };

    const loadProfileName = (userId: string, email: string, metadataName: string) => {
      supabase
        .from('profiles')
        .select('name')
        .eq('user_id', userId)
        .maybeSingle()
        .then(({ data: profile, error }) => {
          // A failed read isn't a missing profile, so don't write over it.
          if (error) return;
          if (profile?.name) {
            setUser(prev => (prev && prev.id === userId ? { ...prev, name: profile.name } : prev));
          } else {
            supabase
              .from('profiles')
              .upsert({ user_id: userId, email, name: metadataName }, { onConflict: 'user_id' })
              .then(() => {
                setUser(prev => (prev && prev.id === userId ? { ...prev, name: metadataName } : prev));
              });
          }
        });
    };

    const showUser = (authUser: AuthUser) => {
      // Token refreshes and tab re-focus fire the auth callback with the same
      // user, so keep the existing object so data-loading effects keyed on
      // the user don't refetch (and flash their spinners) every time.
      if (authUser.id === currentUserId.current) return;
      currentUserId.current = authUser.id;
      const tempName = authUser.email?.split('@')[0] ?? 'User';
      const metadataName = (authUser.user_metadata?.name as string | undefined) || tempName;
      setUser({
        id: authUser.id,
        email: authUser.email ?? '',
        name: metadataName,
        createdAt: authUser.created_at,
      });

      // Supabase advises against calling other supabase methods inside the
      // auth callback (it runs while the auth lock is held), so defer.
      const { id, email } = authUser;
      setTimeout(() => loadProfileName(id, email ?? '', metadataName), 0);
    };

    // Offline with an expired sign-in, supabase-js retries for up to 30s and
    // then reports no session. The saved user is still signed in, so show them
    // their offline copy instead of the landing page.
    const showStoredUser = () => {
      const stored = getStoredAuthUser();
      if (stored) showUser(stored);
    };

    const timer = setTimeout(() => {
      showStoredUser();
      resolve();
    }, 5000);

    const { data: { subscription } } = supabase.auth.onAuthStateChange(
      (event, session) => {
        if (session?.user) {
          showUser(session.user);
        } else if (event === 'INITIAL_SESSION') {
          showStoredUser();
        } else {
          currentUserId.current = null;
          setUser(null);
        }

        // Fired when the page loads from a password-reset email link. The
        // user then has a short-lived session that is only good for setting a
        // new password, so App routes them to /reset-password.
        if (event === 'PASSWORD_RECOVERY') setPasswordRecovery(true);
        if (event === 'SIGNED_OUT') setPasswordRecovery(false);

        if (event === 'INITIAL_SESSION') {
          clearTimeout(timer);
          resolve();
        }
      }
    );

    // Signing out without a connection only removes the saved session, so the
    // other open tabs find out from the storage change.
    const onStorage = (e: StorageEvent) => {
      if (e.key !== null && e.key !== AUTH_STORAGE_KEY) return;
      if (currentUserId.current && !getStoredAuthUser()) {
        currentUserId.current = null;
        setUser(null);
      }
    };
    window.addEventListener('storage', onStorage);

    return () => {
      settled = true;
      clearTimeout(timer);
      window.removeEventListener('storage', onStorage);
      subscription.unsubscribe();
    };
  }, []);

  const login = async (email: string, password: string) => {
    const { error } = await ask(supabase.auth.signInWithPassword({ email, password }));
    return { success: !error, error };
  };

  const register = async (email: string, password: string, name: string) => {
    const { answer, error } = await ask(
      supabase.auth.signUp({
        email,
        password,
        options: { data: { name }, emailRedirectTo: window.location.origin },
      })
    );
    if (!answer) return { success: false, error };
    // For an email that already has an account, Supabase answers the same way but with no identities.
    if (answer.data.user?.identities?.length) trackSignUp();
    // With email confirmation enabled, signUp succeeds without a session.
    return { success: true, needsConfirmation: !answer.data.session };
  };

  const requestPasswordReset = async (email: string) => {
    const { error } = await ask(
      supabase.auth.resetPasswordForEmail(email, { redirectTo: `${window.location.origin}/reset-password` })
    );
    return { success: !error, error };
  };

  const updatePassword = async (password: string) => {
    const { error } = await ask(supabase.auth.updateUser({ password }));
    if (!error) setPasswordRecovery(false);
    return { success: !error, error };
  };

  const updateName = async (name: string): Promise<boolean> => {
    if (!user || !(await saveProfileName(user.id, user.email, name))) return false;
    setUser(prev => (prev && prev.id === user.id ? { ...prev, name } : prev));
    // The profile is what counts. The sign-in keeps a copy, which shows first on
    // the next visit, so the old name would flash if this one stayed behind.
    void ask(supabase.auth.updateUser({ data: { name } }));
    return true;
  };

  /** Ends the session on this device. Works offline, because it never asks the server. */
  const endLocalSession = (userId: string | undefined) => {
    removeStoredSession();
    // Don't leave this user's cached data readable on a shared device.
    if (userId) storage.clearUserData(userId);
    clearLastSync();
    currentUserId.current = null;
    setUser(null);
  };

  const logout = async () => {
    if (signingOut) return;
    setSigningOut(true);
    // 'local' ends this browser's session and leaves other devices signed in
    // (the default is every session). When the server can't be reached, signOut()
    // returns an error and keeps the saved session, so it's always removed by
    // hand as well.
    try {
      await withTimeout(supabase.auth.signOut({ scope: 'local' }), SIGN_OUT_WAIT_MS);
    } catch (err) {
      console.error('Logout error:', err);
    }
    endLocalSession(user?.id);
    setSigningOut(false);
  };

  const logoutEverywhere = async (): Promise<{ success: boolean; error?: string }> => {
    const userId = user?.id;
    try {
      // Without a session signOut() says it worked but never asks the server.
      const { data, error: sessionError } = await withTimeout(supabase.auth.getSession(), AUTH_TIMEOUT_MS);
      if (sessionError || !data.session) return { success: false, error: SIGN_OUT_EVERYWHERE_ERROR };
      const { error } = await withTimeout(supabase.auth.signOut({ scope: 'global' }), AUTH_TIMEOUT_MS);
      if (error) return { success: false, error: SIGN_OUT_EVERYWHERE_ERROR };
    } catch {
      return { success: false, error: SIGN_OUT_EVERYWHERE_ERROR };
    }
    endLocalSession(userId);
    return { success: true };
  };

  const deleteAccount = async (): Promise<{ success: boolean; error?: string }> => {
    const userId = user?.id;
    // SECURITY DEFINER function (migration 20261006...): deletes the auth.users
    // row for auth.uid(); every table cascades from it. Safe to try again.
    const { error } = await ask(supabase.rpc('delete_my_account'));
    if (error) return { success: false, error };
    // The account (and so its server-side sessions) is gone; end it locally.
    await withTimeout(supabase.auth.signOut({ scope: 'local' }), SIGN_OUT_WAIT_MS).catch(() => undefined);
    endLocalSession(userId);
    return { success: true };
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        login,
        register,
        logout,
        signingOut,
        logoutEverywhere,
        requestPasswordReset,
        updatePassword,
        updateName,
        passwordRecovery,
        deleteAccount,
        loading,
        isLoading: loading,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};
