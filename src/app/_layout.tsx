import { Link, Tabs, usePathname } from 'expo-router';
import { Platform, Text, View, useWindowDimensions } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import Ionicons from '@expo/vector-icons/Ionicons';
import { AuthProvider } from '../lib/auth';
import { useTheme } from '../lib/theme';

type IconName = keyof typeof Ionicons.glyphMap;
const icon = (name: IconName) => ({ color, size }: { color: unknown; size: number }) => <Ionicons name={name} color={String(color)} size={size} />;

/** On wide web screens, repeat the tabs as links in the top bar so they're always in view. */
function TopLinks() {
  const t = useTheme();
  const path = usePathname();
  const links = [
    { href: '/', label: 'Today' },
    { href: '/read', label: 'Read' },
    { href: '/sermon', label: 'Sermon builder' },
    { href: '/account', label: 'Account' },
  ] as const;
  return (
    <View style={{ flexDirection: 'row', gap: 24, marginRight: 20 }}>
      {links.map((l) => (
        <Link key={l.href} href={l.href}>
          <Text style={{ color: path === l.href ? t.accent : '#f3dbe6', fontSize: 15, fontWeight: '600' }}>{l.label}</Text>
        </Link>
      ))}
    </View>
  );
}

export default function Layout() {
  const t = useTheme();
  const { width } = useWindowDimensions();
  const wide = Platform.OS === 'web' && width >= 900;
  return (
    <AuthProvider>
      <StatusBar style="light" />
      <Tabs
        screenOptions={{
          headerStyle: { backgroundColor: t.brand },
          headerTintColor: '#ffffff',
          headerTitleStyle: { fontFamily: 'Georgia', fontWeight: '700' },
          tabBarStyle: { backgroundColor: t.brand, borderTopColor: t.brand },
          tabBarActiveTintColor: t.accent,
          tabBarInactiveTintColor: '#f3dbe6',
          sceneStyle: { backgroundColor: t.bg },
          headerRight: wide ? () => <TopLinks /> : undefined,
        }}
      >
        <Tabs.Screen name="index" options={{ title: 'Today', headerTitle: 'SermonForge', tabBarIcon: icon('sunny-outline') }} />
        <Tabs.Screen name="read" options={{ title: 'Read', headerTitle: 'Bible', tabBarIcon: icon('book-outline') }} />
        <Tabs.Screen name="sermon" options={{ title: 'Sermon builder', tabBarIcon: icon('sparkles-outline') }} />
        <Tabs.Screen name="account" options={{ title: 'Account', tabBarIcon: icon('person-circle-outline') }} />
      </Tabs>
    </AuthProvider>
  );
}
