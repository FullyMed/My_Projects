import React, { createContext, useState, useEffect, useRef, ReactNode } from 'react';
import type { User as AuthUser } from '@supabase/supabase-js';
import { User } from '../types';
import { supabase, getStoredAuthUser, removeStoredSession } from '../utils/supabaseClient';
import { storage } from '../utils/storage';
import { clearLastSync } from '../api/plannerApi';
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
  /** Signs out of every browser and device. Fails, and keeps you signed in, when the server can't be reached. */
  logoutEverywhere: () => Promise<{ success: boolean; error?: string }>;
  /** Sends a password-reset email whose link lands on /reset-password. */
  requestPasswordReset: (email: string) => Promise<{ success: boolean; error?: string }>;
  /** Sets a new password for the signed-in (or recovery-session) user. */
  updatePassword: (password: string) => Promise<{ success: boolean; error?: string }>;
  /** True after the user arrived via a password-reset email link, until they set a new password. */
  passwordRecovery: boolean;
  /** Permanently deletes the signed-in user's account and all their data. */
  deleteAccount: () => Promise<{ success: boolean; error?: string }>;
  loading: boolean;
  isLoading: boolean;
}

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
  if (m.includes('failed to fetch') || m.includes('network')) return "We couldn't reach the server. Check your connection and try again.";
  return message;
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

    return () => {
      settled = true;
      clearTimeout(timer);
      subscription.unsubscribe();
    };
  }, []);

  const login = async (
    email: string,
    password: string,
  ): Promise<{ success: boolean; error?: string }> => {
    try {
      const { error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) return { success: false, error: friendlyAuthError(error.message) };
      return { success: true };
    } catch {
      return { success: false, error: 'Something went wrong. Try again in a moment.' };
    }
  };

  const register = async (
    email: string,
    password: string,
    name: string,
  ): Promise<{ success: boolean; error?: string; needsConfirmation?: boolean }> => {
    try {
      const { data, error } = await supabase.auth.signUp({
        email,
        password,
        options: { data: { name }, emailRedirectTo: window.location.origin },
      });
      if (error) return { success: false, error: friendlyAuthError(error.message) };
      // For an email that already has an account, Supabase answers the same way but with no identities.
      if (data.user?.identities?.length) trackSignUp();
      // With email confirmation enabled, signUp succeeds without a session.
      return { success: true, needsConfirmation: !data.session };
    } catch {
      return { success: false, error: 'Something went wrong. Try again in a moment.' };
    }
  };

  const requestPasswordReset = async (email: string): Promise<{ success: boolean; error?: string }> => {
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(email, {
        redirectTo: `${window.location.origin}/reset-password`,
      });
      if (error) return { success: false, error: friendlyAuthError(error.message) };
      return { success: true };
    } catch {
      return { success: false, error: 'Something went wrong. Try again in a moment.' };
    }
  };

  const updatePassword = async (password: string): Promise<{ success: boolean; error?: string }> => {
    try {
      const { error } = await supabase.auth.updateUser({ password });
      if (error) return { success: false, error: friendlyAuthError(error.message) };
      setPasswordRecovery(false);
      return { success: true };
    } catch {
      return { success: false, error: 'Something went wrong. Try again in a moment.' };
    }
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
    // 'local' ends this browser's session and leaves other devices signed in
    // (the default is every session). When the server can't be reached, signOut()
    // returns an error and keeps the saved session, so it's always removed by
    // hand as well.
    try {
      await Promise.race([
        supabase.auth.signOut({ scope: 'local' }),
        new Promise(done => setTimeout(done, SIGN_OUT_WAIT_MS)),
      ]);
    } catch (err) {
      console.error('Logout error:', err);
    }
    endLocalSession(user?.id);
  };

  const logoutEverywhere = async (): Promise<{ success: boolean; error?: string }> => {
    const userId = user?.id;
    try {
      // Without a session signOut() says it worked but never asks the server.
      const { data, error: sessionError } = await supabase.auth.getSession();
      if (sessionError || !data.session) return { success: false, error: SIGN_OUT_EVERYWHERE_ERROR };
      const { error } = await supabase.auth.signOut({ scope: 'global' });
      if (error) return { success: false, error: SIGN_OUT_EVERYWHERE_ERROR };
    } catch {
      return { success: false, error: SIGN_OUT_EVERYWHERE_ERROR };
    }
    endLocalSession(userId);
    return { success: true };
  };

  const deleteAccount = async (): Promise<{ success: boolean; error?: string }> => {
    const userId = user?.id;
    try {
      // SECURITY DEFINER function (migration 20261006...): deletes auth.users
      // row for auth.uid(); every table cascades from it.
      const { error } = await supabase.rpc('delete_my_account');
      if (error) return { success: false, error: friendlyAuthError(error.message) };
    } catch {
      return { success: false, error: 'Something went wrong. Try again in a moment.' };
    }
    // The account (and so its server-side sessions) is gone; end it locally.
    await supabase.auth.signOut({ scope: 'local' }).catch(() => undefined);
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
        logoutEverywhere,
        requestPasswordReset,
        updatePassword,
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
