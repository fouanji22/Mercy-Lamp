import { Link } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Linking, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useAuth } from '../lib/auth';
import { VERSIONS } from '../lib/bible';
import { getDay, isoDate, readDays, setRead, streak } from '../lib/daily';
import { passage, type Passage } from '../lib/sermon';
import { serif, useTheme, type Theme } from '../lib/theme';

const DAY_VERSIONS = VERSIONS.filter((v) => v.available);

export default function TodayScreen() {
  const t = useTheme();
  const auth = useAuth();
  const [offset, setOffset] = useState(0);
  const [ver, setVer] = useState('kjv');
  const [p, setP] = useState<Passage | null | undefined>(undefined);
  const [read, setReadSet] = useState<Set<string>>(new Set());

  const fav = auth.profile?.favourite_version;
  useEffect(() => {
    if (fav && DAY_VERSIONS.some((v) => v.id === fav)) setVer(fav);
  }, [fav]);
  useEffect(() => { readDays().then(setReadSet); }, []);

  const date = useMemo(() => { const d = new Date(); d.setDate(d.getDate() + offset); return d; }, [offset]);
  const day = getDay(date);
  const iso = isoDate(date);

  useEffect(() => {
    let live = true;
    setP(undefined);
    if (day) passage(ver, day.ref, 40).then((x) => live && setP(x)).catch(() => live && setP(null));
    return () => { live = false; };
  }, [day, ver]);

  if (!day) return null;
  const short = VERSIONS.find((v) => v.id === ver)?.short ?? 'KJV';
  const done = read.has(iso);
  const days = streak(read);
  const share = () => {
    const text = `*${day.title}*\n${day.ref}\n\n${day.question ? day.question + '\n\n' : ''}Today's reading in SermonForge`;
    Linking.openURL('https://wa.me/?text=' + encodeURIComponent(text));
  };

  return (
    <ScrollView contentContainerStyle={s.page}>
      <View style={s.dateRow}>
        <Pressable onPress={() => setOffset(offset - 1)} hitSlop={10} accessibilityLabel="Previous day" style={[s.round, { borderColor: t.line }]}>
          <Ionicons name="chevron-back" size={20} color={t.ink} />
        </Pressable>
        <View style={{ flex: 1, alignItems: 'center' }}>
          <Text style={{ color: t.mute, fontSize: 13, fontWeight: '700', letterSpacing: 1, textTransform: 'uppercase' }}>
            {offset === 0 ? 'Today' : offset === -1 ? 'Yesterday' : offset === 1 ? 'Tomorrow' : 'Daily reading'}
          </Text>
          <Text style={{ color: t.ink, fontSize: 16, fontWeight: '600' }}>
            {date.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' })}
          </Text>
        </View>
        <Pressable onPress={() => setOffset(offset + 1)} hitSlop={10} accessibilityLabel="Next day" style={[s.round, { borderColor: t.line }]}>
          <Ionicons name="chevron-forward" size={20} color={t.ink} />
        </Pressable>
      </View>
      {offset !== 0 ? (
        <Pressable onPress={() => setOffset(0)} style={{ alignSelf: 'center', marginTop: 6 }}>
          <Text style={{ color: t.verseNum, fontWeight: '600' }}>Back to today</Text>
        </Pressable>
      ) : null}

      <Text style={[s.h1, { color: t.ink }]}>{day.title}</Text>
      <View style={s.refRow}>
        <Text style={{ color: t.verseNum, fontWeight: '700', fontSize: 15 }}>{p ? p.label : day.ref}</Text>
        <View style={s.verRow}>
          {DAY_VERSIONS.map((v) => (
            <Pressable key={v.id} onPress={() => setVer(v.id)} style={[s.verChip, { borderColor: ver === v.id ? t.brand : t.line, backgroundColor: ver === v.id ? t.brand : 'transparent' }]}>
              <Text style={{ color: ver === v.id ? '#fff' : t.ink, fontSize: 13, fontWeight: '600' }}>{v.short}</Text>
            </Pressable>
          ))}
        </View>
      </View>

      <View style={[s.passage, { backgroundColor: t.soft, borderLeftColor: t.accent }]}>
        {p === undefined ? <Text style={{ color: t.mute }}>Loading…</Text> : null}
        {p === null ? <Text style={{ color: t.mute }}>This passage couldn’t load. Check your connection.</Text> : null}
        {p ? (
          <Text style={{ color: t.ink, fontFamily: serif, fontSize: 18, lineHeight: 29 }}>
            {p.verses.map((x) => (
              <Text key={x.v}>
                <Text style={{ fontSize: 11, color: t.verseNum, fontWeight: '700' }}>{x.v} </Text>
                {x.t}{' '}
              </Text>
            ))}
          </Text>
        ) : null}
        <Text style={{ color: t.mute, fontSize: 12, marginTop: 8 }}>{short}</Text>
      </View>
      <Link href={{ pathname: '/read', params: { ref: day.ref } }} asChild>
        <Pressable style={{ alignSelf: 'flex-start', marginBottom: 8 }}>
          <Text style={{ color: t.verseNum, fontWeight: '600' }}>Read the whole chapter →</Text>
        </Pressable>
      </Link>

      {day.meditation ? (
        <>
          <Label t={t}>Meditation</Label>
          {day.meditation.split(/\n\s*\n/).map((x, i) => (
            <Text key={i} style={[s.body, { color: t.ink }]}>{x.trim()}</Text>
          ))}
          {day.question ? (
            <View style={[s.box, { borderColor: t.line }]}>
              <Label t={t}>Reflect</Label>
              <Text style={[s.body, { color: t.ink, marginBottom: 0 }]}>{day.question}</Text>
            </View>
          ) : null}
          {day.prayer ? (
            <>
              <Label t={t}>Pray</Label>
              <Text style={[s.body, { color: t.ink, fontStyle: 'italic', fontFamily: serif, fontSize: 17 }]}>{day.prayer}</Text>
            </>
          ) : null}
        </>
      ) : (
        <Text style={[s.body, { color: t.mute }]}>Read the passage slowly. What does it show you about God, and what is one thing you can do today because of it?</Text>
      )}

      <View style={s.acts}>
        <Pressable
          onPress={async () => setReadSet(await setRead(iso, !done))}
          style={[s.btn, { backgroundColor: done ? 'transparent' : t.accent, borderColor: done ? t.line : t.accent }]}
          accessibilityRole="button"
        >
          <Ionicons name={done ? 'checkmark-circle' : 'checkmark-circle-outline'} size={20} color={done ? '#1f8f4e' : t.accentInk} />
          <Text style={{ color: done ? t.ink : t.accentInk, fontWeight: '700', fontSize: 16 }}>{done ? 'Read' : 'Mark as read'}</Text>
        </Pressable>
        <Pressable onPress={share} style={[s.btn, { borderColor: t.line }]} accessibilityRole="button">
          <Ionicons name="logo-whatsapp" size={18} color="#1f8f4e" />
          <Text style={{ color: t.ink, fontWeight: '600', fontSize: 16 }}>Share</Text>
        </Pressable>
      </View>
      {days > 0 ? (
        <Text style={{ color: t.mute, textAlign: 'center', marginTop: 10 }}>
          {days === 1 ? '1 day in a row. Keep going!' : `${days} days in a row. Keep going!`}
        </Text>
      ) : null}
    </ScrollView>
  );
}

function Label({ t, children }: { t: Theme; children: string }) {
  return <Text style={[s.lbl, { color: t.verseNum }]}>{children}</Text>;
}

const s = StyleSheet.create({
  page: { padding: 20, paddingBottom: 80, maxWidth: 720, width: '100%', alignSelf: 'center' },
  dateRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  round: { width: 40, height: 40, borderRadius: 20, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  h1: { fontFamily: serif, fontSize: 30, fontWeight: '700', marginTop: 20, marginBottom: 6 },
  refRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10, gap: 10 },
  verRow: { flexDirection: 'row', gap: 6 },
  verChip: { borderWidth: 1, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 },
  passage: { borderLeftWidth: 3, borderRadius: 8, padding: 14, marginBottom: 10 },
  lbl: { fontSize: 12, fontWeight: '800', letterSpacing: 1, textTransform: 'uppercase', marginTop: 16, marginBottom: 6 },
  body: { fontSize: 17, lineHeight: 27, marginBottom: 12 },
  box: { borderWidth: 1, borderRadius: 12, padding: 14, marginTop: 6 },
  acts: { flexDirection: 'row', gap: 10, marginTop: 20, flexWrap: 'wrap' },
  btn: { flexDirection: 'row', alignItems: 'center', gap: 8, borderWidth: 1.5, borderRadius: 12, paddingHorizontal: 18, minHeight: 48, flexGrow: 1, justifyContent: 'center' },
});
