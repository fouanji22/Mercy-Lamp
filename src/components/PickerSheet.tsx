import { useEffect, useState } from 'react';
import { FlatList, KeyboardAvoidingView, Modal, Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { filterOptions } from '../lib/filterOptions';
import { useTheme } from '../lib/theme';

export type Option = { value: string; label: string; detail?: string; disabled?: boolean };

type Props = {
  title: string;
  visible: boolean;
  options: Option[];
  selected: string;
  columns?: number;
  /** Shows a search box with this hint above the list. */
  search?: string;
  onPick: (value: string) => void;
  onClose: () => void;
};

/** A bottom sheet list, used for picking a version, book or chapter on every platform. */
export function PickerSheet({ title, visible, options, selected, columns = 1, search, onPick, onClose }: Props) {
  const t = useTheme();
  const [query, setQuery] = useState('');
  useEffect(() => {
    if (!visible) setQuery('');
  }, [visible]);
  const shown = search ? filterOptions(options, query) : options;
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <Pressable style={s.backdrop} onPress={onClose} accessibilityLabel="Close" />
        <View style={[s.sheet, search ? s.tall : null, { backgroundColor: t.card, borderColor: t.line }]}>
          <View style={s.head}>
            <Text style={[s.title, { color: t.ink }]}>{title}</Text>
            <Pressable onPress={onClose} hitSlop={12} accessibilityRole="button">
              <Text style={[s.done, { color: t.verseNum }]}>Done</Text>
            </Pressable>
          </View>
          {search ? (
            <View style={[s.search, { borderColor: t.line, backgroundColor: t.bg }]}>
              <TextInput
                value={query}
                onChangeText={setQuery}
                placeholder={search}
                placeholderTextColor={t.mute}
                autoCorrect={false}
                autoCapitalize="none"
                returnKeyType="search"
                accessibilityLabel={search}
                style={[s.input, { color: t.ink }]}
              />
              {query ? (
                <Pressable onPress={() => setQuery('')} accessibilityRole="button" accessibilityLabel="Clear search" style={s.clear}>
                  <Text style={{ color: t.mute, fontSize: 18 }}>✕</Text>
                </Pressable>
              ) : null}
            </View>
          ) : null}
          <FlatList
            data={shown}
            keyboardShouldPersistTaps="handled"
            ListEmptyComponent={search && query ? <Text style={[s.empty, { color: t.mute }]}>Nothing matches “{query.trim()}”. Try an abbreviation, a name or a language.</Text> : undefined}
            key={columns}
            numColumns={columns}
            keyExtractor={(o) => o.value}
            contentContainerStyle={{ paddingBottom: 32 }}
            renderItem={({ item }) => {
              const on = item.value === selected;
              return (
                <Pressable
                  disabled={item.disabled}
                  onPress={() => {
                    onPick(item.value);
                    onClose();
                  }}
                  accessibilityRole="button"
                  accessibilityState={{ selected: on, disabled: item.disabled }}
                  style={[
                    columns > 1 ? s.cell : s.row,
                    { borderColor: t.line, backgroundColor: on ? t.accent : 'transparent', opacity: item.disabled ? 0.45 : 1 },
                  ]}
                >
                  <Text style={[s.label, { color: on ? t.accentInk : t.ink }]}>{item.label}</Text>
                  {item.detail ? <Text style={[s.detail, { color: on ? t.accentInk : t.mute }]}>{item.detail}</Text> : null}
                </Pressable>
              );
            }}
          />
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const s = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.35)' },
  sheet: { maxHeight: '75%', borderTopLeftRadius: 20, borderTopRightRadius: 20, borderWidth: 1, paddingHorizontal: 16 },
  tall: { height: '85%', maxHeight: '85%' }, // stays put while the list gets shorter
  search: { flexDirection: 'row', alignItems: 'center', borderWidth: 1.5, borderRadius: 12, marginBottom: 8 },
  input: { flex: 1, minWidth: 0, minHeight: 44, paddingHorizontal: 12, fontSize: 16 },
  clear: { width: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  empty: { fontSize: 15, padding: 12 },
  head: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 16 },
  title: { fontSize: 18, fontWeight: '700' },
  done: { fontSize: 16, fontWeight: '700' },
  row: { paddingVertical: 14, paddingHorizontal: 12, borderBottomWidth: 1, borderRadius: 10, minHeight: 48 },
  cell: { flex: 1, margin: 4, minHeight: 48, borderWidth: 1, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  label: { fontSize: 16, fontWeight: '600' },
  detail: { fontSize: 13, marginTop: 2 },
});
