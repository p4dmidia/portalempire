import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { getCidades } from "@/lib/portal/queries";
import { AdminUsuariosClient } from "@/components/painel/admin-usuarios-client";
import type { Profile } from "@/lib/auth/types";

export const dynamic = "force-dynamic";

export default async function AdminUsuariosPage() {
  const currentAdmin = await requireRole(["admin"]);

  const supabase = await createClient();
  const [cidades, { data: profiles, error }, { data: colunas }] = await Promise.all([
    getCidades(),
    supabase
      .from("profiles")
      .select("*")
      .order("created_at", { ascending: false }),
    supabase
      .from("colunas")
      .select("id, nome, slug, status, dono_id"),
  ]);

  if (error) {
    throw new Error(`Erro ao carregar lista de usuários: ${error.message}`);
  }

  return (
    <AdminUsuariosClient
      initialProfiles={(profiles || []) as Profile[]}
      currentAdminId={currentAdmin.id}
      cidades={cidades}
      initialColunas={(colunas || []) as Array<{ id: string; nome: string; slug: string; status: string; dono_id: string }>}
    />
  );
}
