import { createBrowserClient } from "@supabase/ssr";

interface RuntimePublicSupabase {
  url?: string;
  anonKey?: string;
}

declare global {
  interface Window {
    __EMPIRE_SUPABASE_RUNTIME__?: RuntimePublicSupabase;
  }
}

let memoryRuntimeConfig: RuntimePublicSupabase = {};

export function setSupabaseRuntimeConfig(config: RuntimePublicSupabase) {
  if (config.url) memoryRuntimeConfig.url = config.url;
  if (config.anonKey) memoryRuntimeConfig.anonKey = config.anonKey;
  if (typeof window !== "undefined") {
    window.__EMPIRE_SUPABASE_RUNTIME__ = {
      ...(window.__EMPIRE_SUPABASE_RUNTIME__ || {}),
      ...memoryRuntimeConfig,
    };
  }
}

function isValidSupabaseHost(url?: string): boolean {
  if (!url) return false;
  const trimmed = url.trim();
  if (!trimmed.startsWith("http")) return false;
  // Evita usar o domínio público do portal se NEXT_PUBLIC_SUPABASE_URL foi definido incorretamente no build
  if (trimmed.includes("empirecidades.com.br")) return false;
  return true;
}

export function createClient() {
  const winConfig =
    typeof window !== "undefined" ? window.__EMPIRE_SUPABASE_RUNTIME__ : undefined;

  const runtimeUrl = winConfig?.url || memoryRuntimeConfig.url || "";
  const runtimeKey = winConfig?.anonKey || memoryRuntimeConfig.anonKey || "";

  const buildUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || "";
  const buildKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || "";

  const supabaseUrl = isValidSupabaseHost(runtimeUrl)
    ? runtimeUrl
    : isValidSupabaseHost(buildUrl)
    ? buildUrl
    : runtimeUrl || buildUrl;

  const supabaseAnonKey = runtimeKey || buildKey;

  return createBrowserClient(supabaseUrl, supabaseAnonKey);
}
