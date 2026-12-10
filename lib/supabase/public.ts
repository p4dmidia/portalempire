import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { getRuntimeEnv } from "@/lib/cloudflare/env";

/**
 * Cliente Supabase Dedicado para Leitura Pública (Server Components, API Routes e Cloudflare Workers).
 *
 * IMPORTANTE: Instanciado sob demanda em tempo de requisição (não no top-level do módulo),
 * pois no Cloudflare Workers as variáveis de ambiente só estão disponíveis dentro do contexto
 * da requisição (getCloudflareContext().env / process.env em runtime).
 */
let cachedKey = "";
let cachedClient: SupabaseClient | null = null;

export function getPublicSupabase(): SupabaseClient {
  const supabaseUrl = getRuntimeEnv("NEXT_PUBLIC_SUPABASE_URL");
  const supabaseAnonKey = getRuntimeEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY");

  const key = `${supabaseUrl}|${supabaseAnonKey}`;
  if (cachedClient && cachedKey === key && supabaseUrl && supabaseAnonKey) {
    return cachedClient;
  }

  const client = createClient(supabaseUrl, supabaseAnonKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });

  if (supabaseUrl && supabaseAnonKey) {
    cachedKey = key;
    cachedClient = client;
  }

  return client;
}
