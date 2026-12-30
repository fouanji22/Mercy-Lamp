import type { Session } from '@supabase/supabase-js';
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import * as Linking from 'expo-linking';
import * as WebBrowser from 'expo-web-browser';
import { Platform } from 'react-native';
import { SUPABASE_PUBLISHABLE_KEY, SUPABASE_URL } from './config';
import { supabase } from './supabase';

WebBrowser.maybeCompleteAuthSession();

export type Provider = 'google' | 'apple';

export type Profile = { id: string; name: string; role: string; church: string; favourite_version: string };

type Auth = {
  ready: boolean;
  session: Session | null;
  profile: Profile | null;
  signUp: (email: string, password: string, name: string) => Promise<string | null>;
  signIn: (email: string, password: string) => Promise<string | null>;
  signOut: () => Promise<void>;
  /** Which outside sign-ins are switched on in Supabase (checked live, so no rebuild is needed). */
  providers: Provider[];
  signInWith: (provider: Provider) => Promise<string | null>;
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
  if (m.includes('provider is not enabled') || m.includes('unsupported provider')) return 'That sign-in option isn’t switched on yet. Use email for now.';
  if (m.includes('fetch') || m.includes('network')) return 'Can’t reach the server. Check your connection.';
  return message;
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [providers, setProviders] = useState<Provider[]>([]);

  useEffect(() => {
    fetch(`${SUPABASE_URL}/auth/v1/settings`, { headers: { apikey: SUPABASE_PUBLISHABLE_KEY } })
      .then((r) => r.json())
      .then((j: { external?: Record<string, boolean> }) =>
        setProviders((['google', 'apple'] as Provider[]).filter((p) => j.external?.[p])),
      )
      .catch(() => setProviders([]));
  }, []);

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
    providers,
    async signInWith(provider) {
      if (Platform.OS === 'web') {
        // The browser leaves for Google/Apple and comes back to /account, where the session is picked up.
        const { error } = await supabase.auth.signInWithOAuth({ provider, options: { redirectTo: backTo() } });
        return error ? friendly(error.message) : null;
      }
      // Phone: open the sign-in page in a secure browser sheet, then trade the returned code for a session.
      const redirectTo = Linking.createURL('account');
      const { data, error } = await supabase.auth.signInWithOAuth({ provider, options: { redirectTo, skipBrowserRedirect: true } });
      if (error || !data.url) return friendly(error?.message ?? 'Couldn’t start sign-in.');
      const result = await WebBrowser.openAuthSessionAsync(data.url, redirectTo);
      if (result.type !== 'success') return null; // they closed the sheet
      const { queryParams } = Linking.parse(result.url);
      const code = typeof queryParams?.code === 'string' ? queryParams.code : null;
      if (!code) return typeof queryParams?.error_description === 'string' ? friendly(queryParams.error_description) : 'Sign-in didn’t finish. Try again.';
      const { error: ex } = await supabase.auth.exchangeCodeForSession(code);
      return ex ? friendly(ex.message) : null;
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
