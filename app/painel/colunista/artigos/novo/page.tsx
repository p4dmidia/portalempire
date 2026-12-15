import Link from "next/link";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { getCategorias, getCidades } from "@/lib/portal/queries";
import { MateriaForm } from "@/components/painel/materia-form";
import type { ColunaData } from "@/lib/portal/queries";
import { verificarPermissaoPublicacaoColunista } from "@/lib/colunista/verificar-publicacao";
import { gerarTokenRenovacaoColunista } from "@/lib/colunista/cobranca-token";
import { formatarDataBR } from "@/lib/colunista/cobranca-datas";
import { Button } from "@/components/ui/button";
import { AlertTriangle, CreditCard, Lock } from "lucide-react";

export default async function ColunistaNovoArtigoPage() {
  const profile = await requireRole(["colunista", "admin"]);
  const supabase = await createClient();

  const [categorias, cidades, { data: colunas }, permissao] = await Promise.all([
    getCategorias(),
    getCidades(),
    supabase
      .from("colunas")
      .select(`
        *,
        cidade:cidades(id, nome, slug, uf)
      `)
      .eq("dono_id", profile.id)
      .eq("status", "ativa")
      .order("nome", { ascending: true }),
    profile.role === "colunista"
      ? verificarPermissaoPublicacaoColunista(profile.id)
      : Promise.resolve(null),
  ]);

  const tokenRenovacao = gerarTokenRenovacaoColunista(profile.id);
  const urlRenovacao = `/renovar-assinatura?token=${encodeURIComponent(tokenRenovacao)}`;
  const bloqueado = Boolean(permissao && !permissao.permitido);
  const emAtrasoTolerancia = Boolean(
    permissao && permissao.permitido && permissao.situacao.diasAtraso > 0
  );

  return (
    <div className="space-y-6 max-w-6xl mx-auto">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
          Escrever Artigo de Coluna
        </h1>
        <p className="text-sm text-slate-500">
          Redija sua análise, crônica ou opinião e vincule a uma de suas colunas ativas.
        </p>
      </div>

      {bloqueado && permissao ? (
        <div className="rounded-2xl border border-red-200 bg-red-50 dark:bg-red-950/30 dark:border-red-900/50 p-6 sm:p-8 space-y-4">
          <div className="flex items-start gap-4">
            <div className="p-3 rounded-xl bg-red-100 dark:bg-red-900/50 text-red-600 dark:text-red-300 shrink-0">
              <Lock className="w-6 h-6" />
            </div>
            <div className="space-y-1.5">
              <h2 className="text-lg font-bold text-red-900 dark:text-red-100">
                Publicação Temporariamente Suspensa
              </h2>
              <p className="text-sm text-red-800 dark:text-red-200 leading-relaxed">
                {permissao.motivo}
              </p>
              {permissao.assinatura?.proximo_vencimento && (
                <p className="text-xs text-red-700 dark:text-red-300 font-medium">
                  Vencimento original: {formatarDataBR(permissao.assinatura.proximo_vencimento)} •{" "}
                  {permissao.situacao.diasAtraso} dia(s) em atraso.
                </p>
              )}
            </div>
          </div>

          <div className="flex flex-wrap gap-3 pt-2">
            <Link href={urlRenovacao}>
              <Button className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold gap-2">
                <CreditCard className="w-4 h-4" />
                Pagar via PIX Agora (Liberação Imediata)
              </Button>
            </Link>
            <Link href="/painel/colunista/assinatura">
              <Button variant="outline">Ver Detalhes da Assinatura</Button>
            </Link>
          </div>
        </div>
      ) : (
        <>
          {emAtrasoTolerancia && permissao && (
            <div className="rounded-2xl border border-amber-300 bg-amber-50 dark:bg-amber-950/30 dark:border-amber-800 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-start gap-3">
                <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
                <div className="text-xs sm:text-sm text-amber-900 dark:text-amber-100">
                  <strong>Mensalidade vencida há {permissao.situacao.diasAtraso} dia(s):</strong>{" "}
                  você ainda pode publicar hoje, mas após 3 dias de atraso o sistema suspende novas publicações automaticamente.
                </div>
              </div>
              <Link href={urlRenovacao} className="shrink-0">
                <Button size="sm" className="bg-amber-600 hover:bg-amber-700 text-white font-semibold">
                  Renovar Agora
                </Button>
              </Link>
            </div>
          )}

          <MateriaForm
            categorias={categorias}
            cidades={cidades}
            colunas={(colunas || []) as unknown as ColunaData[]}
            userId={profile.id}
            userRole={profile.role}
          />
        </>
      )}
    </div>
  );
}
