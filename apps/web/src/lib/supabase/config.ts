export interface SupabaseConfig {
  url: string;
  anonKey: string;
}

/**
 * Returns the Supabase browser-safe config, or null when the project has not
 * been configured yet. Keeps every client lazy so builds and the landing page
 * work without credentials.
 */
export function supabaseConfig(): SupabaseConfig | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!url || !anonKey) return null;
  return { url, anonKey };
}

export function isSupabaseConfigured(): boolean {
  return supabaseConfig() !== null;
}
