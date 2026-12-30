import { useColorScheme } from 'react-native';

const light = {
  bg: '#ffffff',
  card: '#ffffff',
  ink: '#1d1418',
  mute: '#6d5f66',
  line: '#eadfe4',
  soft: '#f6edf1',
  brand: '#4B1531',
  accent: '#F0B429',
  accentInk: '#2a1a00',
  verseNum: '#4B1531',
};

const dark: typeof light = {
  bg: '#140c10',
  card: '#1c1117',
  ink: '#f2eaee',
  mute: '#b5a5ad',
  line: '#33222a',
  soft: '#26141c',
  brand: '#4B1531',
  accent: '#F0B429',
  accentInk: '#2a1a00',
  verseNum: '#F0B429',
};

export type Theme = typeof light;

export function useTheme(): Theme {
  return useColorScheme() === 'dark' ? dark : light;
}

export const serif = 'Georgia';
