import { getSupabaseAdmin } from "@/lib/supabase/admin";
import {
  calcularSituacaoVencimento,
  DIAS_TOLERANCIA_SUSPENSAO,
  type SituacaoVencimento,
} from "@/lib/colunista/cobranca-datas";

export interface ResultadoPermissaoPublicacao {
  permitido: boolean;
  motivo?: string;
  colunaSuspensa: boolean;
  situacao: SituacaoVencimento;
  assinatura: {
    id: string;
    status: string;
    proximo_vencimento: string | null;
    valor_mensal: number;
  } | null;
}

/**
 * Verifica se o colunista está apto a publicar/agendar novas matérias.
 * Bloqueia automaticamente quando a coluna está suspensa ou há >= 3 dias de atraso na mensalidade.
 */
export async function verificarPermissaoPublicacaoColunista(
  colunistaId: string
): Promise<ResultadoPermissaoPublicacao> {
  const supabase = getSupabaseAdmin();

  const [{ data: assinatura }, { data: colunas }] = await Promise.all([
    supabase
      .from("assinaturas_colunistas")
      .select("id, status, proximo_vencimento, valor_mensal")
      .eq("colunista_id", colunistaId)
      .maybeSingle(),
    supabase
      .from("colunas")
      .select("id, status")
      .eq("dono_id", colunistaId),
  ]);

  const situacao = calcularSituacaoVencimento(assinatura?.proximo_vencimento);
  const colunaSuspensa = (colunas || []).some((c) => c.status === "suspensa");
  const atrasoBloqueante =
    Boolean(assinatura) &&
    assinatura?.status !== "cancelada" &&
    situacao.diasAtraso >= DIAS_TOLERANCIA_SUSPENSAO;

  if (colunaSuspensa || atrasoBloqueante) {
    const diasTexto =
      situacao.diasAtraso > 0
        ? `em atraso há ${situacao.diasAtraso} dia(s)`
        : "temporariamente suspensa";
    return {
      permitido: false,
      motivo: `Sua publicação está suspensa porque a assinatura encontra-se ${diasTexto} (limite de tolerância: ${DIAS_TOLERANCIA_SUSPENSAO} dias). Regularize sua mensalidade em "Minha Assinatura" ou pelo link recebido no WhatsApp para liberar imediatamente.`,
      colunaSuspensa: true,
      situacao,
      assinatura: assinatura || null,
    };
  }

  return {
    permitido: true,
    colunaSuspensa: false,
    situacao,
    assinatura: assinatura || null,
  };
}
