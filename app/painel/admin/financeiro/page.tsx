import { requireRole } from "@/lib/auth";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import {
  AdminFinanceiroView,
  AdminPedidoItem,
  AdminAssinaturaColunistaItem,
} from "@/components/painel/financeiro/admin-financeiro-view";
import { calcularSituacaoVencimento } from "@/lib/colunista/cobranca-datas";
import {
  gerarUrlRenovacaoColunista,
  resolverSiteUrlPublica,
} from "@/lib/colunista/cobranca-token";
import {
  gerarLinkWhatsAppWeb,
  montarMensagemCobrancaWhatsApp,
} from "@/lib/whatsapp/cobranca";

export const dynamic = "force-dynamic";

export default async function AdminFinanceiroPage() {
  await requireRole(["admin"]);
  const supabase = getSupabaseAdmin();
  const siteUrl = resolverSiteUrlPublica();

  const [{ data: pedidos }, { data: assinaturasRaw }, { data: colunasRaw }] = await Promise.all([
    supabase
      .from("pedidos")
      .select(`
        *,
        anuncio:anuncios(
          id, titulo, inicio_em, fim_em,
          anunciante:anunciantes(nome, email)
        ),
        dono:profiles!dono_id(
          id, nome, email, asaas_wallet_id
        )
      `)
      .order("created_at", { ascending: false }),

    supabase
      .from("assinaturas_colunistas")
      .select(`
        *,
        colunista:profiles!colunista_id(
          id, nome, email, telefone, created_at, status
        )
      `)
      .order("ultimo_pagamento", { ascending: false, nullsFirst: false }),

    supabase
      .from("colunas")
      .select("id, nome, slug, dono_id, status"),
  ]);

  const colunaPorDono = new Map<string, { id: string; nome: string; slug: string; status: string }>();
  for (const col of colunasRaw || []) {
    if (col.dono_id && !colunaPorDono.has(col.dono_id)) {
      colunaPorDono.set(col.dono_id, col);
    }
  }

  const assinaturas: AdminAssinaturaColunistaItem[] = (assinaturasRaw || []).map((a: any) => {
    const coluna = colunaPorDono.get(a.colunista_id) || null;
    const situacao = calcularSituacaoVencimento(a.proximo_vencimento);
    const valorMensal = Number(a.valor_mensal || 0);
    const linkRenovacao = gerarUrlRenovacaoColunista(a.colunista_id, siteUrl);
    const mensagemWhatsApp = montarMensagemCobrancaWhatsApp({
      nomeColunista: a.colunista?.nome || "Colunista",
      nomeColuna: coluna?.nome || null,
      valorMensal: valorMensal > 0 && valorMensal !== 97 ? valorMensal : 250,
      proximoVencimento: a.proximo_vencimento || null,
      linkRenovacao,
      etapa: "manual",
      diasAtraso: situacao.diasAtraso,
    });
    const whatsappWebUrl = gerarLinkWhatsAppWeb(
      a.colunista?.telefone || "",
      mensagemWhatsApp
    );

    return {
      id: a.id,
      colunista_id: a.colunista_id,
      valor_mensal: valorMensal,
      mp_payment_id: a.mp_payment_id || null,
      status: a.status || "pendente",
      forma_pagamento: a.forma_pagamento || "pix",
      proximo_vencimento: a.proximo_vencimento || null,
      ultimo_pagamento: a.ultimo_pagamento || null,
      created_at: a.created_at,
      colunista: a.colunista || null,
      coluna,
      diasAtraso: situacao.diasAtraso,
      diasParaVencimento: situacao.diasParaVencimento,
      suspenderPublicacao: situacao.suspenderPublicacao || coluna?.status === "suspensa",
      linkRenovacao,
      whatsappWebUrl,
    };
  });

  return (
    <AdminFinanceiroView
      initialPedidos={(pedidos as unknown as AdminPedidoItem[]) || []}
      initialAssinaturas={assinaturas}
    />
  );
}
