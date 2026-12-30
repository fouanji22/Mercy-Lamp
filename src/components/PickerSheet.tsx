import { FlatList, Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { useTheme } from '../lib/theme';

export type Option = { value: string; label: string; detail?: string; disabled?: boolean };

type Props = {
  title: string;
  visible: boolean;
  options: Option[];
  selected: string;
  columns?: number;
  onPick: (value: string) => void;
  onClose: () => void;
};

/** A bottom sheet list, used for picking a version, book or chapter on every platform. */
export function PickerSheet({ title, visible, options, selected, columns = 1, onPick, onClose }: Props) {
  const t = useTheme();
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={s.backdrop} onPress={onClose} accessibilityLabel="Close" />
      <View style={[s.sheet, { backgroundColor: t.card, borderColor: t.line }]}>
        <View style={s.head}>
          <Text style={[s.title, { color: t.ink }]}>{title}</Text>
          <Pressable onPress={onClose} hitSlop={12} accessibilityRole="button">
            <Text style={[s.done, { color: t.verseNum }]}>Done</Text>
          </Pressable>
        </View>
        <FlatList
          data={options}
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
    </Modal>
  );
}

const s = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.35)' },
  sheet: { maxHeight: '75%', borderTopLeftRadius: 20, borderTopRightRadius: 20, borderWidth: 1, paddingHorizontal: 16 },
  head: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 16 },
  title: { fontSize: 18, fontWeight: '700' },
  done: { fontSize: 16, fontWeight: '700' },
  row: { paddingVertical: 14, paddingHorizontal: 12, borderBottomWidth: 1, borderRadius: 10, minHeight: 48 },
  cell: { flex: 1, margin: 4, minHeight: 48, borderWidth: 1, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  label: { fontSize: 16, fontWeight: '600' },
  detail: { fontSize: 13, marginTop: 2 },
});
