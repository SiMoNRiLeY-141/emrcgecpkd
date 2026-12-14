import { createClient } from "@supabase/supabase-js";

// Server-only Supabase client. It uses the service_role key, which bypasses
// Row Level Security, so it must never be imported into client-side code.
const supabaseUrl =
  process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL;
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

let adminClient = null;

if (typeof window === "undefined" && supabaseUrl && serviceRoleKey) {
  adminClient = createClient(supabaseUrl, serviceRoleKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });
}

export function getSupabaseAdmin() {
  if (typeof window !== "undefined") {
    throw new Error("supabaseAdmin must only be used on the server.");
  }
  if (!adminClient) {
    throw new Error("Supabase admin client is not configured.");
  }
  return adminClient;
}

export const isSupabaseAdminConfigured = Boolean(adminClient);

export default getSupabaseAdmin;
