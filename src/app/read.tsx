import AsyncStorage from '@react-native-async-storage/async-storage';
import { useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, TextInput, View, type ScrollViewInstance } from 'react-native';
import { PickerSheet, type Option } from '../components/PickerSheet';
import { BOOKS, CHAPTERS, VERSIONS, downloadVersion, getBook, isDownloaded, parseRef } from '../lib/bible';
import { getOnlineChapter, isOnline, reportView, useOnlineVersions } from '../lib/onlineBible';
import { serif, useTheme } from '../lib/theme';

type Verse = { n: string; t: string };
type Pos = { ver: string; b: number; c: number };
const START: Pos = { ver: 'kjv', b: 42, c: 3 }; // John 3
const POS_KEY = 'mercylamp.position';

export default function ReadScreen() {
  const t = useTheme();
  const [pos, setPos] = useState<Pos>(START);
  const [verses, setVerses] = useState<Verse[] | null>(null);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [highlight, setHighlight] = useState<[number, number] | null>(null);
  const [sheet, setSheet] = useState<'ver' | 'book' | 'ch' | null>(null);
  const [goText, setGoText] = useState('');
  const [goError, setGoError] = useState('');
  const [downloaded, setDownloaded] = useState(false);
  const [progress, setProgress] = useState<number | null>(null);
  const online = useOnlineVersions();
  const scroller = useRef<ScrollViewInstance>(null);

  const params = useLocalSearchParams<{ ref?: string }>();

  // Open a passage passed in the link (from Today), otherwise restore where the reader left off.
  useEffect(() => {
    const r = params.ref ? parseRef(String(params.ref)) : null;
    if (r) {
      AsyncStorage.getItem(POS_KEY)
        .then((v) => {
          const saved = v ? { ...START, ...JSON.parse(v) } : START;
          setHighlight(r.v ? [r.v, r.c2 === r.c ? r.v2 || r.v : 999] : null);
          setPos({ ...saved, b: r.b, c: r.c });
        })
        .catch(() => setPos({ ...START, b: r.b, c: r.c }));
      return;
    }
    AsyncStorage.getItem(POS_KEY)
      .then((v) => v && setPos({ ...START, ...JSON.parse(v) }))
      .catch(() => {});
  }, [params.ref]);

  useEffect(() => {
    let live = true;
    setVerses(null);
    setError(null);
    setNotice('');
    AsyncStorage.setItem(POS_KEY, JSON.stringify(pos)).catch(() => {});
    if (isOnline(pos.ver)) {
      getOnlineChapter(pos.ver, pos.b, pos.c)
        .then((ch) => {
          if (!live) return;
          setVerses(ch.verses);
          setNotice(ch.copyright);
          reportView(ch.fumsToken);
        })
        .catch((e: Error) => live && setError(e.message));
      return () => {
        live = false;
      };
    }
    getBook(pos.ver, pos.b)
      .then((book) => live && setVerses((book[pos.c - 1] ?? []).map((v, i) => ({ n: String(i + 1), t: v }))))
      .catch(() => live && setError('This chapter could not load. Check your connection, or download this version to read offline.'));
    isDownloaded(pos.ver).then((d) => live && setDownloaded(d));
    return () => {
      live = false;
    };
  }, [pos]);

  const reading = isOnline(pos.ver);
  const version = reading
    ? (online.find((v) => v.id === pos.ver) ?? { short: 'Online', name: 'Online version' })
    : (VERSIONS.find((v) => v.id === pos.ver) ?? VERSIONS[0]);

  const step = useCallback(
    (d: number) => {
      let b = pos.b;
      let c = pos.c + d;
      if (c < 1) {
        b -= 1;
        if (b < 0) return;
        c = CHAPTERS[b];
      } else if (c > CHAPTERS[b]) {
        b += 1;
        if (b >= BOOKS.length) return;
        c = 1;
      }
      setHighlight(null);
      setPos({ ...pos, b, c });
      scroller.current?.scrollTo({ y: 0, animated: false });
    },
    [pos],
  );

  const go = () => {
    const r = parseRef(goText);
    if (!r) {
      setGoError('Try a reference like John 3:16 or Psalm 23');
      return;
    }
    setGoError('');
    setHighlight(r.v ? [r.v, r.c2 === r.c ? r.v2 || r.v : 999] : null);
    setPos({ ...pos, b: r.b, c: r.c });
  };

  const download = async () => {
    setProgress(0);
    const ok = await downloadVersion(pos.ver, setProgress);
    setProgress(null);
    setDownloaded(ok && (await isDownloaded(pos.ver)));
  };

  const verOptions: Option[] = useMemo(() => {
    const shorts = new Set(online.map((v) => v.short.toUpperCase()));
    return [
      // A "needs licence" row gives way to the online version once there is one.
      ...VERSIONS.filter((v) => v.available || !shorts.has(v.short)).map((v) => ({ value: v.id, label: `${v.short} · ${v.name}`, detail: v.available ? undefined : v.note, disabled: !v.available })),
      ...online.map((v) => ({ value: v.id, label: `${v.short} · ${v.name}`, detail: [v.language, 'Online'].filter(Boolean).join(' · ') })),
    ];
  }, [online]);
  const bookOptions: Option[] = useMemo(() => BOOKS.map((b, i) => ({ value: String(i), label: b })), []);
  const chOptions: Option[] = useMemo(
    () => Array.from({ length: CHAPTERS[pos.b] }, (_, i) => ({ value: String(i + 1), label: String(i + 1) })),
    [pos.b],
  );

  const first = pos.b === 0 && pos.c === 1;
  const last = pos.b === BOOKS.length - 1 && pos.c === CHAPTERS[BOOKS.length - 1];

  return (
    <View style={{ flex: 1, backgroundColor: t.bg }}>
      <View style={[st.toolsWrap, { borderColor: t.line, backgroundColor: t.bg }]}>
        <View style={st.tools}>
        <Chip label={version.short} onPress={() => setSheet('ver')} hint="Choose version" />
        <Chip label={BOOKS[pos.b]} onPress={() => setSheet('book')} hint="Choose book" grow />
        <Chip label={`Ch ${pos.c}`} onPress={() => setSheet('ch')} hint="Choose chapter" />
        </View>
      </View>

      <ScrollView ref={scroller} contentContainerStyle={st.page}>
        <View style={st.goRow}>
          <TextInput
            value={goText}
            onChangeText={setGoText}
            onSubmitEditing={go}
            placeholder="Go to a verse, e.g. John 3:16"
            placeholderTextColor={t.mute}
            returnKeyType="go"
            autoCorrect={false}
            accessibilityLabel="Go to a verse"
            style={[st.input, { color: t.ink, borderColor: t.line, backgroundColor: t.card }]}
          />
          <Pressable onPress={go} style={[st.btn, { backgroundColor: t.brand }]} accessibilityRole="button">
            <Text style={st.btnText}>Go</Text>
          </Pressable>
        </View>
        {goError ? <Text style={[st.small, { color: t.mute }]}>{goError}</Text> : null}

        <Text style={[st.h1, { color: t.ink }]}>
          {BOOKS[pos.b]} {pos.c}
        </Text>
        <Text style={[st.small, { color: t.mute, marginBottom: 12 }]}>{version.name}</Text>

        {error ? (
          <Text style={[st.body, { color: t.mute }]}>{error}</Text>
        ) : verses === null ? (
          <ActivityIndicator color={t.accent} style={{ marginTop: 24 }} />
        ) : (
          <Text style={[st.body, { color: t.ink }]} selectable>
            {verses.map(({ n, t: text }) => {
              const [from, to = from] = n.split('-').map(Number); // online versions may join verses, as "3-4"
              const on = highlight && to >= highlight[0] && from <= highlight[1];
              return (
                <Text key={n} style={on ? { backgroundColor: 'rgba(240,180,41,0.35)' } : undefined}>
                  <Text style={[st.num, { color: t.verseNum }]}>{` ${n} `}</Text>
                  {text}{' '}
                </Text>
              );
            })}
          </Text>
        )}

        {notice && verses ? <Text style={[st.small, { color: t.mute, marginTop: 20 }]}>{notice}</Text> : null}

        <View style={st.nav}>
          <Pressable disabled={first} onPress={() => step(-1)} style={[st.ghost, { borderColor: t.line, opacity: first ? 0.4 : 1 }]} accessibilityRole="button">
            <Text style={[st.ghostText, { color: t.ink }]}>← Previous</Text>
          </Pressable>
          <Pressable disabled={last} onPress={() => step(1)} style={[st.ghost, { borderColor: t.line, opacity: last ? 0.4 : 1 }]} accessibilityRole="button">
            <Text style={[st.ghostText, { color: t.ink }]}>Next →</Text>
          </Pressable>
        </View>

        {reading ? (
          <Text style={[st.small, { color: t.mute, marginTop: 32 }]}>This version is read online. KJV and WEB can be saved to read offline.</Text>
        ) : (
          <View style={[st.panel, { borderColor: t.line, backgroundColor: t.card }]}>
            <Text style={[st.h3, { color: t.ink }]}>Read offline</Text>
            <Text style={[st.small, { color: t.mute }]}>
              {downloaded
                ? `${version.short} is saved on this device. It opens without a connection.`
                : `Save the whole ${version.short} Bible (about 4 MB) on this device.`}
            </Text>
            {progress !== null ? (
              <View style={[st.bar, { backgroundColor: t.soft }]}>
                <View style={{ width: `${(progress / BOOKS.length) * 100}%`, height: '100%', backgroundColor: t.accent }} />
              </View>
            ) : null}
            <Pressable
              disabled={downloaded || progress !== null}
              onPress={download}
              style={[st.btn, { backgroundColor: t.brand, alignSelf: 'flex-start', marginTop: 12, opacity: downloaded ? 0.6 : 1 }]}
              accessibilityRole="button"
            >
              <Text style={st.btnText}>
                {downloaded ? `${version.short} downloaded ✓` : progress !== null ? `Downloading… ${progress} of 66 books` : `Download ${version.short}`}
              </Text>
            </Pressable>
          </View>
        )}
      </ScrollView>

      <PickerSheet title="Version" search="Search versions, e.g. NKJV or King James" visible={sheet === 'ver'} options={verOptions} selected={pos.ver} onPick={(v) => setPos({ ...pos, ver: v })} onClose={() => setSheet(null)} />
      <PickerSheet
        title="Book"
        visible={sheet === 'book'}
        options={bookOptions}
        selected={String(pos.b)}
        onPick={(v) => {
          setHighlight(null);
          setPos({ ...pos, b: Number(v), c: 1 });
        }}
        onClose={() => setSheet(null)}
      />
      <PickerSheet
        title={`${BOOKS[pos.b]} chapter`}
        visible={sheet === 'ch'}
        options={chOptions}
        selected={String(pos.c)}
        columns={5}
        onPick={(v) => {
          setHighlight(null);
          setPos({ ...pos, c: Number(v) });
        }}
        onClose={() => setSheet(null)}
      />
    </View>
  );
}

function Chip({ label, onPress, hint, grow }: { label: string; onPress: () => void; hint: string; grow?: boolean }) {
  const t = useTheme();
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityHint={hint} style={[st.chip, { borderColor: t.line, backgroundColor: t.card }, grow && { flex: 1 }]}>
      <Text numberOfLines={1} style={[st.chipText, { color: t.ink }]}>
        {label} ▾
      </Text>
    </Pressable>
  );
}

const st = StyleSheet.create({
  toolsWrap: { borderBottomWidth: 1 },
  tools: { flexDirection: 'row', gap: 8, padding: 12, maxWidth: 760, width: '100%', alignSelf: 'center' },
  chip: { borderWidth: 1.5, borderRadius: 12, paddingHorizontal: 14, minHeight: 44, justifyContent: 'center' },
  chipText: { fontSize: 16, fontWeight: '600' },
  page: { padding: 20, paddingBottom: 60, maxWidth: 760, width: '100%', alignSelf: 'center' },
  goRow: { flexDirection: 'row', gap: 8, marginBottom: 6 },
  input: { flex: 1, borderWidth: 1.5, borderRadius: 12, paddingHorizontal: 12, minHeight: 44, fontSize: 16 },
  btn: { borderRadius: 12, paddingHorizontal: 18, minHeight: 44, justifyContent: 'center' },
  btnText: { color: '#fff', fontWeight: '700', fontSize: 16 },
  h1: { fontFamily: serif, fontSize: 34, fontWeight: '700', marginTop: 16 },
  h3: { fontFamily: serif, fontSize: 20, fontWeight: '700', marginBottom: 4 },
  small: { fontSize: 14 },
  body: { fontFamily: serif, fontSize: 19, lineHeight: 33 },
  num: { fontSize: 12, fontWeight: '700' },
  nav: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 28, gap: 12 },
  ghost: { borderWidth: 1.5, borderRadius: 12, paddingHorizontal: 18, minHeight: 44, justifyContent: 'center' },
  ghostText: { fontSize: 16, fontWeight: '600' },
  panel: { borderWidth: 1, borderRadius: 16, padding: 16, marginTop: 32 },
  bar: { height: 8, borderRadius: 8, overflow: 'hidden', marginTop: 10 },
});
