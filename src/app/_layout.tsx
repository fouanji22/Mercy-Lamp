import { Tabs } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import Ionicons from '@expo/vector-icons/Ionicons';
import { AuthProvider } from '../lib/auth';
import { useTheme } from '../lib/theme';

type IconName = keyof typeof Ionicons.glyphMap;
const icon = (name: IconName) => ({ color, size }: { color: unknown; size: number }) => <Ionicons name={name} color={String(color)} size={size} />;

export default function Layout() {
  const t = useTheme();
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
        }}
      >
        <Tabs.Screen name="index" options={{ title: 'Read', headerTitle: 'Mercy Lamp', tabBarIcon: icon('book-outline') }} />
        <Tabs.Screen name="sermon" options={{ title: 'Sermon builder', tabBarIcon: icon('sparkles-outline') }} />
        <Tabs.Screen name="account" options={{ title: 'Account', tabBarIcon: icon('person-circle-outline') }} />
      </Tabs>
    </AuthProvider>
  );
}
