import "server-only";

import { createClient } from "@supabase/supabase-js";
import { supabaseConfig } from "./config";

/**
 * Service-role Supabase client. Server-only: it bypasses RLS, so never import
 * this from a client component.
 */
export function createAdminSupabaseClient() {
  const config = supabaseConfig();
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!config || !serviceKey) {
    throw new Error(
      "Supabase admin credentials are missing. Set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY.",
    );
  }

  return createClient(config.url, serviceKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}
