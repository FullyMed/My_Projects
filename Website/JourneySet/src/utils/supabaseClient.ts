import { createClient, type User } from '@supabase/supabase-js';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

if (!supabaseUrl || !supabaseAnonKey) {
  throw new Error('Missing Supabase environment variables');
}

/**
 * The URL hash as the page first loaded, captured before supabase-js parses
 * (and clears) it. ResetPasswordPage reads `error_description` from it when a
 * password-reset link has expired.
 */
export const initialUrlHash = typeof window !== 'undefined' ? window.location.hash : '';

/** Where supabase-js keeps the session in localStorage. This is its default name, spelled out so we can read it. */
export const AUTH_STORAGE_KEY = `sb-${new URL(supabaseUrl).hostname.split('.')[0]}-auth-token`;

export const supabase = createClient(supabaseUrl, supabaseAnonKey, { auth: { storageKey: AUTH_STORAGE_KEY } });

/**
 * The user saved in this browser, even if their sign-in has expired and can't be
 * renewed right now. supabase-js reports "no session" then, but keeps the saved
 * one; it only deletes it when the server says the sign-in is no longer valid.
 */
export const getStoredAuthUser = (): User | null => {
  try {
    const session = JSON.parse(localStorage.getItem(AUTH_STORAGE_KEY) ?? 'null') as { user?: User } | null;
    return session?.user?.id ? session.user : null;
  } catch {
    return null;
  }
};

/** Removes the saved session from this browser without asking the server. */
export const removeStoredSession = () => {
  try {
    localStorage.removeItem(AUTH_STORAGE_KEY);
  } catch {
    // Storage unavailable: nothing was saved there either.
  }
};
