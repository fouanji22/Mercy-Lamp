import * as Clipboard from 'expo-clipboard';
import { Link } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Linking, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { PickerSheet } from '../components/PickerSheet';
import { useAuth } from '../lib/auth';
import { VERSIONS } from '../lib/bible';
import { makeDocx, makePdf, MIME } from '../lib/export';
import { saveFile } from '../lib/saveFile';
import {
  AUDIENCES, buildSermon, deleteSermon, fileBase, IDEAS, LENGTHS, listSermons, passage, saveSermon, SERMON_VERSIONS,
  sermonBlocks, sermonText, smsLink, STYLES, summary, waLink,
  type Passage, type SavedSermon, type Sermon,
} from '../lib/sermon';
import { serif, useTheme, type Theme } from '../lib/theme';

type Sheet = null | 'aud' | 'len' | 'style' | 'ver';

export default function SermonScreen() {
  const t = useTheme();
  const auth = useAuth();
  const [topic, setTopic] = useState('');
  const [aud, setAud] = useState(AUDIENCES[0]);
  const [len, setLen] = useState(30);
  const [style, setStyle] = useState(STYLES[0]);
  const [ver, setVer] = useState('kjv');
  const [sheet, setSheet] = useState<Sheet>(null);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<{ text: string; bad?: boolean } | null>(null);
  const [current, setCurrent] = useState<{ sermon: Sermon; id?: string } | null>(null);
  const [saved, setSaved] = useState<SavedSermon[]>([]);

  const fav = auth.profile?.favourite_version;
  useEffect(() => {
    if (fav && SERMON_VERSIONS.some((v) => v.id === fav)) setVer(fav);
  }, [fav]);

  const signedIn = !!auth.session;
  const refresh = useCallback(() => {
    if (signedIn) listSermons().then(setSaved);
    else setSaved([]);
  }, [signedIn]);
  useEffect(refresh, [refresh]);

  const build = async () => {
    const tp = topic.trim();
    if (!tp) return setStatus({ text: 'Type a topic or passage first.', bad: true });
    setBusy(true);
    setCurrent(null);
    setStatus({ text: 'Praying it through… drafting usually takes 30 to 60 seconds.' });
    const r = await buildSermon({ topic: tp, aud, len, style, ver, role: auth.profile?.role });
    setBusy(false);
    if (!r.sermon) return setStatus({ text: r.error ?? 'Something went wrong. Please try again.', bad: true });
    setCurrent({ sermon: r.sermon });
    const left = r.limit != null && r.used != null ? r.limit - r.used : null;
    setStatus({ text: `Done. Save it to keep it in My sermons.${left != null ? ` You can build ${left} more today.` : ''}` });
  };

  if (!auth.ready) return <ActivityIndicator color={t.accent} style={{ marginTop: 40 }} />;

  const opt = (list: string[]) => list.map((x) => ({ value: x, label: x }));
  return (
    <ScrollView contentContainerStyle={s.page} keyboardShouldPersistTaps="handled">
      <Text style={[s.h1, { color: t.ink }]}>Sermon builder</Text>
      <Text style={[s.p, { color: t.mute }]}>
        Type a topic or passage. You get a full outline with a big idea, main points, illustrations, application, a closing prayer and group questions. Scripture is quoted from public-domain Bibles.
      </Text>

      {!signedIn ? (
        <View style={[s.card, { borderColor: t.line, backgroundColor: t.soft }]}>
          <Text style={[s.p, { color: t.ink }]}>Sign in to build and save sermons.</Text>
          <Link href="/account" asChild>
            <Pressable style={StyleSheet.flatten([s.btn, { backgroundColor: t.accent }])} accessibilityRole="button">
              <Text style={[s.btnText, { color: t.accentInk }]}>Sign in or create an account</Text>
            </Pressable>
          </Link>
        </View>
      ) : (
        <View style={s.form}>
          <Text style={[s.label, { color: t.ink }]}>Topic or passage</Text>
          <TextInput
            value={topic}
            onChangeText={setTopic}
            placeholder="Hope in hard seasons"
            placeholderTextColor={t.mute}
            multiline
            maxLength={300}
            style={[s.input, s.area, { borderColor: t.line, color: t.ink, backgroundColor: t.card }]}
          />
          <View style={s.chips}>
            {IDEAS.map((i) => (
              <Pressable key={i} onPress={() => setTopic(i)} style={[s.chip, { borderColor: t.line }]}>
                <Text style={{ color: t.ink, fontSize: 13 }}>{i}</Text>
              </Pressable>
            ))}
          </View>
          <View style={s.row}>
            <Choice label="Audience" value={aud} onPress={() => setSheet('aud')} t={t} />
            <Choice label="Length" value={`${len} minutes`} onPress={() => setSheet('len')} t={t} />
            <Choice label="Style" value={style} onPress={() => setSheet('style')} t={t} />
            <Choice label="Quote from" value={VERSIONS.find((v) => v.id === ver)?.short ?? 'KJV'} onPress={() => setSheet('ver')} t={t} />
          </View>
          <Pressable disabled={busy} onPress={build} style={[s.btn, { backgroundColor: t.accent, opacity: busy ? 0.6 : 1 }]} accessibilityRole="button">
            <Text style={[s.btnText, { color: t.accentInk }]}>{busy ? 'Writing your sermon…' : 'Build my sermon'}</Text>
          </Pressable>
          {status ? <Text style={[s.p, { color: status.bad ? '#c0254a' : t.mute }]} accessibilityLiveRegion="polite">{status.text}</Text> : null}
          {busy ? <ActivityIndicator color={t.accent} /> : null}
        </View>
      )}

      {current ? (
        <SermonView
          sermon={current.sermon}
          savedId={current.id}
          onSave={async () => {
            const uid = auth.session?.user.id;
            if (!uid) return;
            const r = await saveSermon(uid, current.sermon);
            if (typeof r === 'string') return setStatus({ text: r, bad: true });
            setCurrent({ sermon: current.sermon, id: r.id });
            setStatus({ text: 'Saved to My sermons.' });
            refresh();
          }}
          onDelete={async () => {
            if (current.id && (await deleteSermon(current.id))) {
              setCurrent(null);
              setStatus({ text: 'Sermon deleted.' });
              refresh();
            }
          }}
          onStatus={(text, bad) => setStatus({ text, bad })}
        />
      ) : null}

      {signedIn && saved.length ? (
        <View style={{ marginTop: 32 }}>
          <Text style={[s.h2, { color: t.ink }]}>My sermons</Text>
          {saved.map((x) => (
            <Pressable
              key={x.id}
              onPress={() => setCurrent({ sermon: x.body, id: x.id })}
              style={[s.savedRow, { borderColor: t.line, backgroundColor: current?.id === x.id ? t.soft : 'transparent' }]}
            >
              <Text style={{ color: t.ink, fontWeight: '600', fontSize: 16 }}>{x.title}</Text>
              <Text style={{ color: t.mute, fontSize: 13 }}>
                {x.topic} · {new Date(x.created_at).toLocaleDateString()}
              </Text>
            </Pressable>
          ))}
        </View>
      ) : null}

      <PickerSheet title="Audience" visible={sheet === 'aud'} options={opt(AUDIENCES)} selected={aud} onPick={(v) => { setAud(v); setSheet(null); }} onClose={() => setSheet(null)} />
      <PickerSheet
        title="Length"
        visible={sheet === 'len'}
        options={LENGTHS.map((l) => ({ value: String(l), label: `${l} minutes`, detail: l <= 5 ? '1 point, devotional' : l <= 10 ? '2 points' : '3 points' }))}
        selected={String(len)}
        onPick={(v) => { setLen(Number(v)); setSheet(null); }}
        onClose={() => setSheet(null)}
      />
      <PickerSheet title="Style" visible={sheet === 'style'} options={opt(STYLES)} selected={style} onPick={(v) => { setStyle(v); setSheet(null); }} onClose={() => setSheet(null)} />
      <PickerSheet
        title="Quote scripture from"
        visible={sheet === 'ver'}
        options={VERSIONS.map((v) => ({ value: v.id, label: `${v.short} · ${v.name}`, detail: v.available ? undefined : 'Not available for sermons', disabled: !v.available }))}
        selected={ver}
        onPick={(v) => { setVer(v); setSheet(null); }}
        onClose={() => setSheet(null)}
      />
    </ScrollView>
  );
}

function Choice({ label, value, onPress, t }: { label: string; value: string; onPress: () => void; t: Theme }) {
  return (
    <Pressable onPress={onPress} style={[s.choice, { borderColor: t.line, backgroundColor: t.card }]} accessibilityRole="button" accessibilityLabel={`${label}: ${value}`}>
      <Text style={{ color: t.mute, fontSize: 12 }}>{label}</Text>
      <Text style={{ color: t.ink, fontSize: 15, fontWeight: '600' }} numberOfLines={1}>{value} ▾</Text>
    </Pressable>
  );
}

function Paras({ text, t, italic }: { text?: string; t: Theme; italic?: boolean }) {
  return (
    <>
      {String(text || '').split(/\n\s*\n/).filter(Boolean).map((p, i) => (
        <Text key={i} style={[s.body, { color: t.ink, fontStyle: italic ? 'italic' : 'normal' }]}>{p.trim()}</Text>
      ))}
    </>
  );
}

function PassageBox({ ver, refText, t }: { ver: string; refText: string; t: Theme }) {
  const [p, setP] = useState<Passage | null | undefined>(undefined);
  useEffect(() => {
    let live = true;
    passage(ver, refText).then((x) => live && setP(x)).catch(() => live && setP(null));
    return () => { live = false; };
  }, [ver, refText]);
  if (!refText) return null;
  const short = VERSIONS.find((v) => v.id === ver)?.short ?? '';
  return (
    <View style={[s.passage, { backgroundColor: t.soft, borderLeftColor: t.accent }]}>
      <Text style={{ color: t.verseNum, fontWeight: '700', marginBottom: 4 }}>{p ? `${p.label} (${short})` : refText}</Text>
      {p === undefined ? <Text style={{ color: t.mute }}>Loading…</Text> : null}
      {p === null ? <Text style={{ color: t.mute, fontSize: 13 }}>Reference not found in this version. Check it.</Text> : null}
      {p ? (
        <Text style={{ color: t.ink, fontFamily: serif, fontSize: 17, lineHeight: 27 }}>
          {p.verses.map((x) => (
            <Text key={x.v}>
              <Text style={{ fontSize: 11, color: t.verseNum, fontWeight: '700' }}>{x.v} </Text>
              {x.t}{' '}
            </Text>
          ))}
        </Text>
      ) : null}
    </View>
  );
}

function SermonView({ sermon: sm, savedId, onSave, onDelete, onStatus }: {
  sermon: Sermon; savedId?: string; onSave: () => void; onDelete: () => void; onStatus: (t: string, bad?: boolean) => void;
}) {
  const t = useTheme();
  const ver = sm.ver || 'kjv';
  const vname = VERSIONS.find((v) => v.id === ver)?.name ?? '';
  const download = async (kind: 'pdf' | 'docx') => {
    try {
      const blocks = await sermonBlocks(sm);
      await saveFile(`${fileBase(sm)}.${kind}`, kind === 'pdf' ? makePdf(blocks) : makeDocx(blocks), MIME[kind]);
    } catch {
      onStatus('Couldn’t create the file. Try again.', true);
    }
  };
  const copy = async (full: boolean) => {
    await Clipboard.setStringAsync(full ? await sermonText(sm) : summary(sm).replace(/\*/g, ''));
    onStatus(full ? 'Full sermon copied.' : 'Message copied. Paste it into any chat.');
  };
  const Btn = ({ label, onPress, solid, color }: { label: string; onPress: () => void; solid?: boolean; color?: string }) => (
    <Pressable onPress={onPress} style={[s.small, solid ? { backgroundColor: color ?? t.brand, borderColor: color ?? t.brand } : { borderColor: t.line }]} accessibilityRole="button">
      <Text style={{ color: solid ? '#fff' : t.ink, fontWeight: '600' }}>{label}</Text>
    </Pressable>
  );
  return (
    <View style={[s.sermon, { borderColor: t.line }]}>
      <Text style={{ color: t.mute, fontSize: 13 }}>{[sm.topic, sm.aud, `${sm.len} min`, sm.style].filter(Boolean).join(' · ')}</Text>
      <Text style={[s.h1, { color: t.ink, marginTop: 6 }]}>{sm.title}</Text>
      <Text style={[s.big, { color: t.ink, borderLeftColor: t.accent }]}>{sm.big_idea}</Text>

      <View style={s.acts}>
        {savedId ? <Btn label="Delete" onPress={onDelete} /> : <Btn label="Save sermon" onPress={onSave} solid />}
        <Btn label="Download PDF" onPress={() => download('pdf')} />
        <Btn label="Download Word" onPress={() => download('docx')} />
      </View>
      <View style={s.acts}>
        <Btn label="WhatsApp" onPress={() => Linking.openURL(waLink(sm))} solid color="#1f8f4e" />
        <Btn label="Text message" onPress={() => Linking.openURL(smsLink(sm))} />
        <Btn label="Copy message" onPress={() => copy(false)} />
        <Btn label="Copy full sermon" onPress={() => copy(true)} />
      </View>
      <Text style={{ color: t.mute, fontSize: 13, marginBottom: 12 }}>
        WhatsApp and Text message send a short summary. To share the whole sermon, download the PDF or Word file{Platform.OS === 'web' ? ' and attach it' : ''}, or copy the full sermon.
      </Text>

      <Text style={[s.lbl, { color: t.verseNum }]}>Key passage</Text>
      <PassageBox ver={ver} refText={sm.key_passage} t={t} />
      <Text style={[s.lbl, { color: t.verseNum }]}>Introduction</Text>
      <Paras text={sm.introduction} t={t} />

      {(sm.points || []).map((p, i) => (
        <View key={i} style={[s.point, { borderTopColor: t.line }]}>
          <Text style={[s.h2, { color: t.ink }]}>{i + 1}. {p.heading}</Text>
          <PassageBox ver={ver} refText={p.passage} t={t} />
          <Paras text={p.explanation} t={t} />
          <Text style={[s.lbl, { color: t.verseNum }]}>Illustration</Text>
          <Paras text={p.illustration} t={t} />
          <Text style={[s.lbl, { color: t.verseNum }]}>Application</Text>
          <Paras text={p.application} t={t} />
        </View>
      ))}

      <View style={[s.point, { borderTopColor: t.line }]}>
        <Text style={[s.h2, { color: t.ink }]}>Conclusion</Text>
        <Paras text={sm.conclusion} t={t} />
        {sm.call_to_response ? (<><Text style={[s.lbl, { color: t.verseNum }]}>Call to response</Text><Paras text={sm.call_to_response} t={t} /></>) : null}
        {sm.closing_prayer ? (<><Text style={[s.lbl, { color: t.verseNum }]}>Closing prayer</Text><Paras text={sm.closing_prayer} t={t} italic /></>) : null}
      </View>

      {sm.supporting_passages?.length ? (
        <View style={[s.point, { borderTopColor: t.line }]}>
          <Text style={[s.h2, { color: t.ink }]}>More passages to study</Text>
          {sm.supporting_passages.map((x, i) => (
            <Text key={i} style={[s.body, { color: t.ink }]}><Text style={{ fontWeight: '700' }}>{x.ref}</Text> {x.note}</Text>
          ))}
        </View>
      ) : null}
      {sm.discussion_questions?.length ? (
        <View style={[s.point, { borderTopColor: t.line }]}>
          <Text style={[s.h2, { color: t.ink }]}>Small group questions</Text>
          {sm.discussion_questions.map((q, i) => <Text key={i} style={[s.body, { color: t.ink }]}>{i + 1}. {q}</Text>)}
        </View>
      ) : null}
      <Text style={{ color: t.mute, fontSize: 12, marginTop: 20 }}>
        Drafted by AI from your topic. Scripture text is inserted from the {vname}. Read, pray over and adapt it before you preach.
      </Text>
    </View>
  );
}

const s = StyleSheet.create({
  page: { padding: 20, paddingBottom: 80, maxWidth: 760, width: '100%', alignSelf: 'center' },
  h1: { fontFamily: serif, fontSize: 30, fontWeight: '700', marginBottom: 6 },
  h2: { fontFamily: serif, fontSize: 21, fontWeight: '700', marginBottom: 8 },
  p: { fontSize: 15, lineHeight: 22 },
  body: { fontSize: 16, lineHeight: 25, marginBottom: 10 },
  big: { fontFamily: serif, fontSize: 19, fontStyle: 'italic', lineHeight: 28, borderLeftWidth: 4, paddingLeft: 12, marginVertical: 12 },
  lbl: { fontSize: 12, fontWeight: '800', letterSpacing: 1, textTransform: 'uppercase', marginTop: 14, marginBottom: 6 },
  card: { borderWidth: 1, borderRadius: 14, padding: 16, gap: 12, marginTop: 16 },
  form: { gap: 10, marginTop: 16 },
  label: { fontSize: 14, fontWeight: '600' },
  input: { borderWidth: 1.5, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 10, fontSize: 16 },
  area: { minHeight: 80, textAlignVertical: 'top' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { borderWidth: 1, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 6 },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 4 },
  choice: { flexGrow: 1, flexBasis: 150, borderWidth: 1.5, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 8 },
  btn: { borderRadius: 12, minHeight: 50, alignItems: 'center', justifyContent: 'center', marginTop: 6, paddingHorizontal: 16 },
  btnText: { fontSize: 16, fontWeight: '700' },
  sermon: { marginTop: 24, borderTopWidth: 1, paddingTop: 20 },
  acts: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 10 },
  small: { borderWidth: 1.5, borderRadius: 10, paddingHorizontal: 14, paddingVertical: 9 },
  passage: { borderLeftWidth: 3, borderRadius: 8, padding: 12, marginBottom: 12 },
  point: { borderTopWidth: 1, marginTop: 18, paddingTop: 16 },
  savedRow: { borderWidth: 1, borderRadius: 12, padding: 12, marginBottom: 8, gap: 2 },
});
