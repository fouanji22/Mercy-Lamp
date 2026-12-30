import type { Session } from '@supabase/supabase-js';
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { supabase } from './supabase';

export type Profile = { id: string; name: string; role: string; church: string; favourite_version: string };

type Auth = {
  ready: boolean;
  session: Session | null;
  profile: Profile | null;
  signUp: (email: string, password: string, name: string) => Promise<string | null>;
  signIn: (email: string, password: string) => Promise<string | null>;
  signOut: () => Promise<void>;
  resetPassword: (email: string) => Promise<string | null>;
  saveProfile: (p: Omit<Profile, 'id'>) => Promise<string | null>;
};

const Ctx = createContext<Auth | null>(null);

/** Turns Supabase errors into plain words people can act on. */
function friendly(message: string): string {
  const m = message.toLowerCase();
  if (m.includes('invalid login')) return 'That email and password don’t match. Try again or reset your password.';
  if (m.includes('already registered')) return 'An account with that email already exists. Sign in instead.';
  if (m.includes('password should be')) return 'Use a password of at least 8 characters.';
  if (m.includes('email not confirmed')) return 'Check your email and tap the confirmation link first.';
  if (m.includes('fetch') || m.includes('network')) return 'Can’t reach the server. Check your connection.';
  return message;
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);

  const loadProfile = useCallback(async (uid: string | undefined) => {
    if (!uid) {
      setProfile(null);
      return;
    }
    const { data } = await supabase.from('profiles').select('*').eq('id', uid).maybeSingle();
    setProfile((data as Profile | null) ?? null);
  }, []);

  useEffect(() => {
    supabase.auth
      .getSession()
      .then(({ data }) => {
        setSession(data.session);
        return loadProfile(data.session?.user.id);
      })
      .finally(() => setReady(true));
    const { data: sub } = supabase.auth.onAuthStateChange((_event, s) => {
      setSession(s);
      loadProfile(s?.user.id);
    });
    return () => sub.subscription.unsubscribe();
  }, [loadProfile]);

  const value: Auth = {
    ready,
    session,
    profile,
    async signUp(email, password, name) {
      const { error } = await supabase.auth.signUp({ email, password, options: { data: { name }, emailRedirectTo: backTo() } });
      return error ? friendly(error.message) : null;
    },
    async signIn(email, password) {
      const { error } = await supabase.auth.signInWithPassword({ email, password });
      return error ? friendly(error.message) : null;
    },
    async signOut() {
      await supabase.auth.signOut();
    },
    async resetPassword(email) {
      const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: backTo() });
      return error ? friendly(error.message) : null;
    },
    async saveProfile(p) {
      const uid = session?.user.id;
      if (!uid) return 'Sign in first.';
      const { data, error } = await supabase.from('profiles').upsert({ id: uid, ...p }).select().single();
      if (error) return friendly(error.message);
      setProfile(data as Profile);
      return null;
    },
  };

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useAuth(): Auth {
  const v = useContext(Ctx);
  if (!v) throw new Error('useAuth must be used inside AuthProvider');
  return v;
}

/** Where email links (confirm, reset) send people back to: the site they signed up on. */
function backTo(): string | undefined {
  return typeof window !== 'undefined' && window.location ? `${window.location.origin}/account` : undefined;
}
