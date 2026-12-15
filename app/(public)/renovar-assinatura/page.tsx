import { getSupabaseAdmin } from "@/lib/supabase/admin";
import { validarTokenRenovacaoColunista } from "@/lib/colunista/cobranca-token";
import { calcularSituacaoVencimento } from "@/lib/colunista/cobranca-datas";
import { RenovarAssinaturaClient } from "@/components/portal/RenovarAssinaturaClient";

export const dynamic = "force-dynamic";

export default async function RenovarAssinaturaPage(props: {
  searchParams: Promise<{
    token?: string;
    pagamento?: string;
    payment_id?: string;
    collection_id?: string;
  }>;
}) {
  const sp = await props.searchParams;
  const token = sp.token || "";
  const validacao = validarTokenRenovacaoColunista(token);

  let initialData = null;
  let initialError: string | null = null;

  if (!validacao.valido || !validacao.colunistaId) {
    initialError = validacao.error || "Link de cobrança inválido.";
  } else {
    const supabase = getSupabaseAdmin();
    const [{ data: profile }, { data: assinatura }, { data: coluna }, { data: configValor }] =
      await Promise.all([
        supabase
          .from("profiles")
          .select("id, nome, email, cpf_cnpj, status")
          .eq("id", validacao.colunistaId)
          .maybeSingle(),
        supabase
          .from("assinaturas_colunistas")
          .select("id, status, valor_mensal, proximo_vencimento, ultimo_pagamento, forma_pagamento")
          .eq("colunista_id", validacao.colunistaId)
          .maybeSingle(),
        supabase
          .from("colunas")
          .select("id, nome, slug, status")
          .eq("dono_id", validacao.colunistaId)
          .limit(1)
          .maybeSingle(),
        supabase
          .from("configuracoes")
          .select("valor")
          .eq("chave", "colunista_mensalidade_valor")
          .maybeSingle(),
      ]);

    if (!profile) {
      initialError = "Colunista não encontrado.";
    } else {
      const configBruto = Number(configValor?.valor ?? 250);
      const valorPadrao = !configBruto || configBruto === 97 ? 250 : configBruto;
      const valorAss = Number(assinatura?.valor_mensal ?? 0);
      const valorMensalidade = valorAss > 0 && valorAss !== 97 ? valorAss : valorPadrao;

      initialData = {
        colunista: {
          id: profile.id,
          nome: profile.nome,
          email: profile.email,
          temCpfCnpj: Boolean(profile.cpf_cnpj),
          status: profile.status,
        },
        coluna: coluna || null,
        assinatura: assinatura || null,
        valorMensalidade,
        situacao: calcularSituacaoVencimento(assinatura?.proximo_vencimento),
      };
    }
  }

  return (
    <main className="min-h-[75vh] bg-slate-50 py-10 px-4 sm:px-6">
      <RenovarAssinaturaClient
        token={token}
        initialData={initialData}
        initialError={initialError}
        retornoStatus={sp.pagamento || null}
        retornoPaymentId={sp.payment_id || sp.collection_id || null}
      />
    </main>
  );
}
