import { requireRole } from "@/lib/auth";
import { PainelShell } from "@/components/painel/painel-shell";
import { getRuntimeEnv } from "@/lib/cloudflare/env";

export default async function PainelLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const profile = await requireRole(["admin", "editor", "colunista", "anunciante"]);
  const supabaseUrl = getRuntimeEnv("NEXT_PUBLIC_SUPABASE_URL");
  const supabaseAnonKey = getRuntimeEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY");

  return (
    <PainelShell
      profile={profile}
      supabaseUrl={supabaseUrl}
      supabaseAnonKey={supabaseAnonKey}
    >
      {children}
    </PainelShell>
  );
}
