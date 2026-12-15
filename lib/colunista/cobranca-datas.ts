/**
 * Helpers compartilhados de data (fuso America/Sao_Paulo) e status da régua de cobrança dos colunistas.
 */

export const DIAS_TOLERANCIA_SUSPENSAO = 3;

export interface SituacaoVencimento {
  hojeBRT: string;
  proximoVencimento: string | null;
  /** Diferença em dias inteiros: < 0 = faltam dias; 0 = vence hoje; > 0 = dias em atraso */
  diasAtraso: number;
  /** Dias restantes até o vencimento (>= 0 quando não venceu) */
  diasParaVencimento: number;
  suspenderPublicacao: boolean;
}

/**
 * Retorna a data YYYY-MM-DD atual no fuso horário America/Sao_Paulo.
 */
export function obterHojeBRT(referencia: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Sao_Paulo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(referencia);
}

/**
 * Calcula a diferença em dias entre hoje (BRT) e proximo_vencimento (YYYY-MM-DD).
 */
export function calcularSituacaoVencimento(
  proximoVencimento?: string | null,
  referencia: Date = new Date()
): SituacaoVencimento {
  const hojeBRT = obterHojeBRT(referencia);

  if (!proximoVencimento) {
    return {
      hojeBRT,
      proximoVencimento: null,
      diasAtraso: 0,
      diasParaVencimento: 0,
      suspenderPublicacao: false,
    };
  }

  const vencStr = proximoVencimento.slice(0, 10);
  const hojeUtc = Date.parse(`${hojeBRT}T12:00:00.000Z`);
  const vencUtc = Date.parse(`${vencStr}T12:00:00.000Z`);

  if (isNaN(hojeUtc) || isNaN(vencUtc)) {
    return {
      hojeBRT,
      proximoVencimento: vencStr,
      diasAtraso: 0,
      diasParaVencimento: 0,
      suspenderPublicacao: false,
    };
  }

  const diffDias = Math.round((hojeUtc - vencUtc) / (24 * 60 * 60 * 1000));
  return {
    hojeBRT,
    proximoVencimento: vencStr,
    diasAtraso: diffDias,
    diasParaVencimento: diffDias <= 0 ? Math.abs(diffDias) : 0,
    suspenderPublicacao: diffDias >= DIAS_TOLERANCIA_SUSPENSAO,
  };
}

export function formatarDataBR(dataIso?: string | null): string {
  if (!dataIso) return "—";
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(dataIso);
  if (match) {
    return `${match[3]}/${match[2]}/${match[1]}`;
  }
  const d = new Date(dataIso);
  if (isNaN(d.getTime())) return "—";
  return d.toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" });
}
