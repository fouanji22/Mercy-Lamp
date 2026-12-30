import { ScrollView, StyleSheet, Text } from 'react-native';
import { serif, useTheme } from '../lib/theme';

// Phase 2 adds sign-up and sign-in here (email, Apple, Google) with Supabase.
export default function AccountScreen() {
  const t = useTheme();
  return (
    <ScrollView contentContainerStyle={s.page}>
      <Text style={[s.h1, { color: t.ink }]}>Your account</Text>
      <Text style={[s.p, { color: t.mute }]}>
        Coming in the next build: sign up with email, Apple or Google so your sermons, highlights and notes follow you to every device.
      </Text>
    </ScrollView>
  );
}

const s = StyleSheet.create({
  page: { padding: 20, maxWidth: 760, width: '100%', alignSelf: 'center' },
  h1: { fontFamily: serif, fontSize: 32, fontWeight: '700', marginBottom: 8 },
  p: { fontSize: 16, lineHeight: 24 },
});
