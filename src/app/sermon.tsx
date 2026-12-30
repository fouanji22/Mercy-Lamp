import { ScrollView, StyleSheet, Text } from 'react-native';
import { serif, useTheme } from '../lib/theme';

// Phase 3 builds the sermon builder here (server-side Claude call, daily limit, save, share, PDF and Word).
export default function SermonScreen() {
  const t = useTheme();
  return (
    <ScrollView contentContainerStyle={s.page}>
      <Text style={[s.h1, { color: t.ink }]}>Sermon builder</Text>
      <Text style={[s.p, { color: t.mute }]}>
        Coming in the next build. Type a topic and get a full sermon outline with real scripture, then save, share or download it.
      </Text>
    </ScrollView>
  );
}

const s = StyleSheet.create({
  page: { padding: 20, maxWidth: 760, width: '100%', alignSelf: 'center' },
  h1: { fontFamily: serif, fontSize: 32, fontWeight: '700', marginBottom: 8 },
  p: { fontSize: 16, lineHeight: 24 },
});
