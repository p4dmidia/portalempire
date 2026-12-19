import { revalidatePath } from "next/cache";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import { calcularSituacaoVencimento, obterHojeBRT } from "@/lib/colunista/cobranca-datas";

export interface ConfirmarPagamentoManualParams {
  colunistaId?: string;
  assinaturaId?: string;
  adminId?: string | null;
  formaPagamento?: string;
  comprovante?: string | null;
  origem?: string;
  diasValidade?: number;
}

export interface ConfirmarPagamentoManualResult {
  assinaturaId: string;
  colunistaId: string;
  proximoVencimento: string;
  ultimoPagamento: string;
  valorMensal: number;
  formaPagamento: string;
}

function somarDiasEmDataBRT(dataYYYYMMDD: string, dias: number): string {
  const base = new Date(`${dataYYYYMMDD}T12:00:00.000Z`);
  return new Date(base.getTime() + dias * 24 * 60 * 60 * 1000)
    .toISOString()
    .slice(0, 10);
}

/**
 * Confirma manualmente o pagamento de mensalidade de um colunista ("pago por fora"),
 * renova o vencimento por 30 dias, reativa a assinatura e desbloqueia todas as colunas/perfil.
 */
export async function confirmarPagamentoManualAssinatura(
  params: ConfirmarPagamentoManualParams
): Promise<ConfirmarPagamentoManualResult> {
  const supabase = getSupabaseAdmin();
  const hojeBRT = obterHojeBRT();
  const agoraIso = new Date().toISOString();
  const diasValidade = params.diasValidade ?? 30;
  const formaPagamento = params.formaPagamento?.trim() || "manual";
  const mpPaymentId = params.comprovante?.trim() || `manual_${Date.now()}`;

  let assinaturaExistente: {
    id: string;
    portal_id: string;
    colunista_id: string;
    valor_mensal: number | null;
    proximo_vencimento: string | null;
  } | null = null;

  if (params.assinaturaId) {
    const { data } = await supabase
      .from("assinaturas_colunistas")
      .select("id, portal_id, colunista_id, valor_mensal, proximo_vencimento")
      .eq("id", params.assinaturaId)
      .maybeSingle();
    assinaturaExistente = data;
  }

  const colunistaId = params.colunistaId || assinaturaExistente?.colunista_id;
  if (!colunistaId) {
    throw new Error("Assinatura ou colunista não identificado.");
  }

  if (!assinaturaExistente) {
    const { data } = await supabase
      .from("assinaturas_colunistas")
      .select("id, portal_id, colunista_id, valor_mensal, proximo_vencimento")
      .eq("colunista_id", colunistaId)
      .maybeSingle();
    assinaturaExistente = data;
  }

  const { data: configValor } = await supabase
    .from("configuracoes")
    .select("valor")
    .eq("chave", "colunista_mensalidade_valor")
    .maybeSingle();

  const valorCfg = Number(configValor?.valor ?? 250);
  const valorPadrao = !valorCfg || valorCfg === 97 ? 250 : valorCfg;
  const valorAss = Number(assinaturaExistente?.valor_mensal ?? 0);
  const valorMensal = valorAss > 0 && valorAss !== 97 ? valorAss : valorPadrao;

  // Se ainda não venceu, preserva os dias restantes; se já venceu ou é hoje, conta 30 dias a partir de hoje
  const situacao = calcularSituacaoVencimento(assinaturaExistente?.proximo_vencimento);
  const dataBase =
    assinaturaExistente?.proximo_vencimento && situacao.diasAtraso < 0
      ? assinaturaExistente.proximo_vencimento.slice(0, 10)
      : hojeBRT;
  const proximoVencimento = somarDiasEmDataBRT(dataBase, diasValidade);

  let finalAssinaturaId = assinaturaExistente?.id || "";

  if (assinaturaExistente) {
    const { error: upErr } = await supabase
      .from("assinaturas_colunistas")
      .update({
        status: "ativa",
        valor_mensal: valorMensal,
        forma_pagamento: formaPagamento,
        mp_payment_id: mpPaymentId,
        proximo_vencimento: proximoVencimento,
        ultimo_pagamento: agoraIso,
        updated_at: agoraIso,
      })
      .eq("id", assinaturaExistente.id);

    if (upErr) throw new Error(upErr.message);
  } else {
    const { data: portalDefault } = await supabase
      .from("portais")
      .select("id")
      .limit(1)
      .maybeSingle();

    const portalId = portalDefault?.id;
    if (!portalId) {
      throw new Error("Portal padrão não encontrado para criar assinatura.");
    }

    const { data: novaAss, error: insErr } = await supabase
      .from("assinaturas_colunistas")
      .insert({
        portal_id: portalId,
        colunista_id: colunistaId,
        valor_mensal: valorMensal,
        mp_payment_id: mpPaymentId,
        status: "ativa",
        forma_pagamento: formaPagamento,
        proximo_vencimento: proximoVencimento,
        ultimo_pagamento: agoraIso,
      })
      .select("id")
      .single();

    if (insErr || !novaAss) throw new Error(insErr?.message || "Falha ao criar assinatura.");
    finalAssinaturaId = novaAss.id;
  }

  // Garantir desbloqueio completo do perfil e de todas as colunas do colunista
  await Promise.all([
    supabase
      .from("profiles")
      .update({ status: "ativo" })
      .eq("id", colunistaId),
    supabase
      .from("colunas")
      .update({ status: "ativa" })
      .eq("dono_id", colunistaId)
      .in("status", ["suspensa", "pendente"]),
  ]);

  await supabase
    .from("auditoria")
    .insert({
      usuario_id: params.adminId || null,
      acao: "CONFIRMAR_MENSALIDADE_MANUAL",
      entidade: "assinaturas_colunistas",
      entidade_id: finalAssinaturaId,
      dados: {
        colunista_id: colunistaId,
        valor_mensal: valorMensal,
        forma_pagamento: formaPagamento,
        proximo_vencimento: proximoVencimento,
        origem: params.origem || "painel_admin",
      },
    })
    .then(() => undefined, () => undefined);

  try {
    revalidatePath("/");
    revalidatePath("/colunas");
    revalidatePath("/painel/admin/financeiro");
    revalidatePath("/painel/admin/colunas");
    revalidatePath("/painel/colunista/dashboard");
    revalidatePath("/painel/colunista/artigos/novo");
    revalidatePath("/painel/colunista/assinatura");
  } catch {
    // ignora fora de runtime Next
  }

  return {
    assinaturaId: finalAssinaturaId,
    colunistaId,
    proximoVencimento,
    ultimoPagamento: agoraIso,
    valorMensal,
    formaPagamento,
  };
}
