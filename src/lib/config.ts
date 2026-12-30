// Public settings that ship inside the app. Each can be overridden at build time with an
// EXPO_PUBLIC_* environment variable. Only public values belong here: the Supabase project
// URL and publishable key are designed to be public, and Row Level Security protects the data.
// Never put the Supabase secret / service_role key or the Claude API key in this file.
export const SUPABASE_URL = process.env.EXPO_PUBLIC_SUPABASE_URL ?? 'https://oolyojhhfkzbtourzgud.supabase.co';
export const SUPABASE_PUBLISHABLE_KEY =
  process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? 'sb_publishable_2uAcj8SQqwBLEDfYOQFGUQ_K-vCZ2wC';

// Where phones download Bible books from. The website serves them from /bible/...
// Set this to the live website address before building for the app stores.
export const BIBLE_BASE_URL = process.env.EXPO_PUBLIC_BIBLE_BASE_URL ?? '';
