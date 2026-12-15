import { createBrowserClient } from "@supabase/ssr";
import { supabaseConfig } from "./config";

export { isSupabaseConfigured } from "./config";

/**
 * Browser Supabase client.
 *
 * Created lazily so the landing page and CI builds work without credentials.
 * Auth features call this only from client components.
 */
export function createClient() {
  const config = supabaseConfig();

  if (!config) {
    throw new Error(
      "Supabase is not configured. Set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY.",
    );
  }

  return createBrowserClient(config.url, config.anonKey);
}
