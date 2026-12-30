import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { PickerSheet } from '../components/PickerSheet';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useAuth, type Provider } from '../lib/auth';
import { VERSIONS } from '../lib/bible';
import { serif, useTheme } from '../lib/theme';

const ROLES = ['Pastor', 'Preacher / evangelist', 'Teacher / small group leader', 'Student', 'Personal study'];
type Mode = 'signin' | 'signup' | 'reset';

export default function AccountScreen() {
  const t = useTheme();
  const auth = useAuth();

  if (!auth.ready) return <ActivityIndicator color={t.accent} style={{ marginTop: 40 }} />;
  return (
    <ScrollView contentContainerStyle={s.page} keyboardShouldPersistTaps="handled">
      {auth.session ? <ProfileForm /> : <SignInForm />}
    </ScrollView>
  );
}

function SignInForm() {
  const t = useTheme();
  const auth = useAuth();
  const [mode, setMode] = useState<Mode>('signup');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ text: string; ok?: boolean } | null>(null);

  const submit = async () => {
    setMsg(null);
    const e = email.trim();
    if (!/^\S+@\S+\.\S+$/.test(e)) return setMsg({ text: 'Enter a valid email address.' });
    if (mode !== 'reset' && password.length < 8) return setMsg({ text: 'Use a password of at least 8 characters.' });
    if (mode === 'signup' && !name.trim()) return setMsg({ text: 'Enter your name.' });
    setBusy(true);
    let err: string | null = null;
    if (mode === 'signup') err = await auth.signUp(e, password, name.trim());
    if (mode === 'signin') err = await auth.signIn(e, password);
    if (mode === 'reset') err = await auth.resetPassword(e);
    setBusy(false);
    if (err) return setMsg({ text: err });
    if (mode === 'reset') setMsg({ text: 'If that email has an account, a reset link is on its way.', ok: true });
    if (mode === 'signup') setMsg({ text: 'Account created. If asked, confirm your email, then sign in.', ok: true });
  };

  const title = mode === 'signup' ? 'Create your account' : mode === 'signin' ? 'Welcome back' : 'Reset your password';
  return (
    <View style={s.form}>
      <Text style={[s.h1, { color: t.ink }]}>{title}</Text>
      <Text style={[s.p, { color: t.mute }]}>
        Save sermons, highlights and notes, and pick up where you left off on any device.
      </Text>
      {mode !== 'reset' && auth.providers.length ? <OutsideSignIn /> : null}
      {mode === 'signup' ? <Field label="Your name" value={name} onChange={setName} autoComplete="name" /> : null}
      <Field label="Email" value={email} onChange={setEmail} autoComplete="email" keyboard="email-address" />
      {mode !== 'reset' ? (
        <Field label="Password" value={password} onChange={setPassword} autoComplete={mode === 'signup' ? 'new-password' : 'current-password'} secure />
      ) : null}
      {msg ? <Text style={[s.p, { color: msg.ok ? t.ink : '#c0254a' }]}>{msg.text}</Text> : null}
      <Pressable disabled={busy} onPress={submit} style={[s.btn, { backgroundColor: t.accent, opacity: busy ? 0.6 : 1 }]} accessibilityRole="button">
        <Text style={[s.btnText, { color: t.accentInk }]}>
          {busy ? 'Please wait…' : mode === 'signup' ? 'Create account' : mode === 'signin' ? 'Sign in' : 'Send reset link'}
        </Text>
      </Pressable>
      <View style={s.links}>
        {mode !== 'signin' ? <Link text="I already have an account" onPress={() => setMode('signin')} /> : null}
        {mode !== 'signup' ? <Link text="Create an account" onPress={() => setMode('signup')} /> : null}
        {mode === 'signin' ? <Link text="Forgot password?" onPress={() => setMode('reset')} /> : null}
      </View>
    </View>
  );
}

function OutsideSignIn() {
  const t = useTheme();
  const auth = useAuth();
  const [busy, setBusy] = useState<Provider | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const go = async (p: Provider) => {
    setErr(null);
    setBusy(p);
    const e = await auth.signInWith(p);
    setBusy(null);
    if (e) setErr(e);
  };
  return (
    <View style={{ gap: 10 }}>
      {auth.providers.includes('apple') ? (
        <Pressable onPress={() => go('apple')} disabled={!!busy} style={[s.oauth, { backgroundColor: '#000', borderColor: '#000' }]} accessibilityRole="button">
          <Ionicons name="logo-apple" size={20} color="#fff" />
          <Text style={[s.oauthText, { color: '#fff' }]}>{busy === 'apple' ? 'Opening Apple…' : 'Continue with Apple'}</Text>
        </Pressable>
      ) : null}
      {auth.providers.includes('google') ? (
        <Pressable onPress={() => go('google')} disabled={!!busy} style={[s.oauth, { backgroundColor: '#fff', borderColor: '#dadce0' }]} accessibilityRole="button">
          <Ionicons name="logo-google" size={18} color="#4285F4" />
          <Text style={[s.oauthText, { color: '#1f1f1f' }]}>{busy === 'google' ? 'Opening Google…' : 'Continue with Google'}</Text>
        </Pressable>
      ) : null}
      {err ? <Text style={[s.p, { color: '#c0254a' }]}>{err}</Text> : null}
      <View style={s.orRow}>
        <View style={[s.orLine, { backgroundColor: t.line }]} />
        <Text style={{ color: t.mute }}>or use email</Text>
        <View style={[s.orLine, { backgroundColor: t.line }]} />
      </View>
    </View>
  );
}

function ProfileForm() {
  const t = useTheme();
  const auth = useAuth();
  const [name, setName] = useState('');
  const [role, setRole] = useState(ROLES[0]);
  const [church, setChurch] = useState('');
  const [ver, setVer] = useState('kjv');
  const [sheet, setSheet] = useState<'role' | 'ver' | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!auth.profile) return;
    setName(auth.profile.name);
    setRole(auth.profile.role);
    setChurch(auth.profile.church);
    setVer(auth.profile.favourite_version);
  }, [auth.profile]);

  const save = async () => {
    setBusy(true);
    const err = await auth.saveProfile({ name: name.trim(), role, church: church.trim(), favourite_version: ver });
    setBusy(false);
    setMsg(err ?? 'Saved');
  };

  const verName = VERSIONS.find((v) => v.id === ver)?.name ?? ver;
  return (
    <View style={s.form}>
      <Text style={[s.h1, { color: t.ink }]}>Your account</Text>
      <Text style={[s.p, { color: t.mute }]}>Signed in as {auth.session?.user.email}</Text>
      <Field label="Your name" value={name} onChange={setName} autoComplete="name" />
      <Select label="I am a" value={role} onPress={() => setSheet('role')} />
      <Field label="Church or ministry (optional)" value={church} onChange={setChurch} />
      <Select label="Favourite version" value={verName} onPress={() => setSheet('ver')} />
      {msg ? <Text style={[s.p, { color: t.ink }]}>{msg}</Text> : null}
      <Pressable disabled={busy} onPress={save} style={[s.btn, { backgroundColor: t.accent, opacity: busy ? 0.6 : 1 }]} accessibilityRole="button">
        <Text style={[s.btnText, { color: t.accentInk }]}>{busy ? 'Saving…' : 'Save'}</Text>
      </Pressable>
      <Pressable onPress={auth.signOut} style={[s.btn, s.ghost, { borderColor: t.line }]} accessibilityRole="button">
        <Text style={[s.btnText, { color: t.ink }]}>Sign out</Text>
      </Pressable>
      <PickerSheet title="I am a" visible={sheet === 'role'} options={ROLES.map((r) => ({ value: r, label: r }))} selected={role} onPick={setRole} onClose={() => setSheet(null)} />
      <PickerSheet
        title="Favourite version"
        visible={sheet === 'ver'}
        options={VERSIONS.filter((v) => v.available).map((v) => ({ value: v.id, label: `${v.short} · ${v.name}` }))}
        selected={ver}
        onPick={setVer}
        onClose={() => setSheet(null)}
      />
    </View>
  );
}

type FieldProps = {
  label: string;
  value: string;
  onChange: (v: string) => void;
  autoComplete?: 'name' | 'email' | 'new-password' | 'current-password';
  keyboard?: 'email-address';
  secure?: boolean;
};

function Field({ label, value, onChange, autoComplete, keyboard, secure }: FieldProps) {
  const t = useTheme();
  return (
    <View style={{ gap: 6 }}>
      <Text style={[s.label, { color: t.ink }]}>{label}</Text>
      <TextInput
        value={value}
        onChangeText={onChange}
        autoComplete={autoComplete}
        keyboardType={keyboard}
        secureTextEntry={secure}
        autoCapitalize={keyboard || secure ? 'none' : 'words'}
        accessibilityLabel={label}
        style={[s.input, { color: t.ink, borderColor: t.line, backgroundColor: t.card }]}
      />
    </View>
  );
}

function Select({ label, value, onPress }: { label: string; value: string; onPress: () => void }) {
  const t = useTheme();
  return (
    <View style={{ gap: 6 }}>
      <Text style={[s.label, { color: t.ink }]}>{label}</Text>
      <Pressable onPress={onPress} accessibilityRole="button" style={[s.input, { borderColor: t.line, backgroundColor: t.card, justifyContent: 'center' }]}>
        <Text style={{ color: t.ink, fontSize: 16 }}>{value} ▾</Text>
      </Pressable>
    </View>
  );
}

function Link({ text, onPress }: { text: string; onPress: () => void }) {
  const t = useTheme();
  return (
    <Pressable onPress={onPress} hitSlop={8} accessibilityRole="link">
      <Text style={{ color: t.verseNum, fontSize: 15, fontWeight: '600' }}>{text}</Text>
    </Pressable>
  );
}

const s = StyleSheet.create({
  oauth: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10, height: 48, borderRadius: 12, borderWidth: 1 },
  oauthText: { fontSize: 16, fontWeight: '600' },
  orRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginVertical: 4 },
  orLine: { flex: 1, height: 1 },
  page: { padding: 20, paddingBottom: 60, maxWidth: 520, width: '100%', alignSelf: 'center' },
  form: { gap: 14 },
  h1: { fontFamily: serif, fontSize: 32, fontWeight: '700' },
  p: { fontSize: 15, lineHeight: 22 },
  label: { fontSize: 14, fontWeight: '600' },
  input: { borderWidth: 1.5, borderRadius: 12, paddingHorizontal: 12, minHeight: 46, fontSize: 16 },
  btn: { borderRadius: 12, minHeight: 48, alignItems: 'center', justifyContent: 'center', marginTop: 4 },
  ghost: { borderWidth: 1.5, backgroundColor: 'transparent' },
  btnText: { fontSize: 16, fontWeight: '700' },
  links: { flexDirection: 'row', flexWrap: 'wrap', gap: 18, marginTop: 6 },
});
