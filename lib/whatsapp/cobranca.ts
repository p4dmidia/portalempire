import { getRuntimeEnv } from "@/lib/cloudflare/env";
import { formatarDataBR } from "@/lib/colunista/cobranca-datas";
import {
  enviarMensagemZApi,
  normalizarTelefoneWhatsApp,
} from "@/lib/whatsapp/zapi";

export type EtapaCobrancaColunista = "D-3" | "D0" | "D+3" | "D+7" | "manual";

export interface CredenciaisWhatsAppConfig {
  provider?: "zapi" | "evolution" | "auto";
  zapiInstanceId?: string;
  zapiToken?: string;
  zapiClientToken?: string;
  evolutionUrl?: string;
  evolutionApiKey?: string;
  evolutionInstance?: string;
}

export interface ParamsMensagemCobranca {
  nomeColunista: string;
  nomeColuna?: string | null;
  valorMensal: number;
  proximoVencimento?: string | null;
  linkRenovacao: string;
  etapa: EtapaCobrancaColunista;
  diasAtraso?: number;
}

export function montarMensagemCobrancaWhatsApp(
  params: ParamsMensagemCobranca
): string {
  const primeiroNome = (params.nomeColunista || "Colunista").trim().split(/\s+/)[0];
  const colunaNome = params.nomeColuna ? `*${params.nomeColuna}*` : "sua coluna oficial";
  const valorFormatado = Number(params.valorMensal || 250)
    .toFixed(2)
    .replace(".", ",");
  const dataVencimento = formatarDataBR(params.proximoVencimento);

  switch (params.etapa) {
    case "D-3":
      return (
        `Olá, *${primeiroNome}*! 👋\n\n` +
        `Passando para lembrar que a mensalidade de ${colunaNome} no *Empire Cidades* ` +
        `vence em *3 dias (${dataVencimento})* — valor de *R$ ${valorFormatado}*.\n\n` +
        `Para renovar em 1 clique via PIX ou Cartão sem perder nenhum dia da sua vigência, acesse:\n` +
        `👉 ${params.linkRenovacao}`
      );

    case "D0":
      return (
        `Olá, *${primeiroNome}*! 📅\n\n` +
        `A mensalidade de ${colunaNome} no *Empire Cidades* (*R$ ${valorFormatado}*) ` +
        `vence *hoje (${dataVencimento})*.\n\n` +
        `Pague agora pelo link abaixo (PIX com liberação imediata ou Cartão):\n` +
        `👉 ${params.linkRenovacao}`
      );

    case "D+3":
      return (
        `Olá, *${primeiroNome}*! ⚠️\n\n` +
        `Ainda não identificamos o pagamento da mensalidade de ${colunaNome} ` +
        `(*R$ ${valorFormatado}*), vencida em ${dataVencimento} (3 dias em atraso).\n\n` +
        `Conforme as regras do portal, a *publicação de novas matérias foi temporariamente suspensa* até a regularização. ` +
        `Assim que o PIX for pago pelo link abaixo, o acesso volta na mesma hora:\n` +
        `👉 ${params.linkRenovacao}`
      );

    case "D+7":
      return (
        `Olá, *${primeiroNome}*! 🔔\n\n` +
        `Sua coluna (${colunaNome}) no *Empire Cidades* segue suspensa aguardando o pagamento ` +
        `da mensalidade vencida em ${dataVencimento} (*R$ ${valorFormatado}*).\n\n` +
        `Reative sua coluna imediatamente em menos de 1 minuto pelo link:\n` +
        `👉 ${params.linkRenovacao}`
      );

    case "manual":
    default: {
      const atraso = params.diasAtraso ?? 0;
      if (atraso >= 3) {
        return (
          `Olá, *${primeiroNome}*! ⚠️\n\n` +
          `Identificamos que a mensalidade de ${colunaNome} no *Empire Cidades* (*R$ ${valorFormatado}*) ` +
          `está vencida há ${atraso} dias (vencimento ${dataVencimento}) e as publicações estão suspensas.\n\n` +
          `Você pode regularizar agora via PIX ou Cartão pelo seu link exclusivo:\n` +
          `👉 ${params.linkRenovacao}`
        );
      }
      if (atraso > 0) {
        return (
          `Olá, *${primeiroNome}*! 👋\n\n` +
          `Notamos que a mensalidade de ${colunaNome} no *Empire Cidades* (*R$ ${valorFormatado}*) ` +
          `venceu em ${dataVencimento} (${atraso} ${atraso === 1 ? "dia" : "dias"} em atraso).\n\n` +
          `Para evitar a suspensão das publicações no 3º dia de atraso, renove rapidamente pelo link:\n` +
          `👉 ${params.linkRenovacao}`
        );
      }
      return (
        `Olá, *${primeiroNome}*! 👋\n\n` +
        `Segue o link para renovação da mensalidade de ${colunaNome} no *Empire Cidades* ` +
        `(*R$ ${valorFormatado}*, vencimento ${dataVencimento}):\n` +
        `👉 ${params.linkRenovacao}`
      );
    }
  }
}

export function gerarLinkWhatsAppWeb(telefone: string, mensagem: string): string {
  const phone = normalizarTelefoneWhatsApp(telefone);
  const texto = encodeURIComponent(mensagem);
  if (!phone) {
    return `https://wa.me/?text=${texto}`;
  }
  return `https://wa.me/${phone}?text=${texto}`;
}

async function enviarViaEvolutionApi(params: {
  telefone: string;
  mensagem: string;
  baseUrl: string;
  apiKey: string;
  instance: string;
}): Promise<{ sucesso: boolean; mensagemId?: string; erro?: string }> {
  const phone = normalizarTelefoneWhatsApp(params.telefone);
  const base = params.baseUrl.replace(/\/$/, "");
  const url = `${base}/message/sendText/${encodeURIComponent(params.instance)}`;

  try {
    const response = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        apikey: params.apiKey,
      },
      body: JSON.stringify({
        number: phone,
        text: params.mensagem,
      }),
    });

    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      return {
        sucesso: false,
        erro: data.message || data.error || `Evolution HTTP ${response.status}`,
      };
    }

    return {
      sucesso: true,
      mensagemId: data.key?.id || data.id || undefined,
    };
  } catch (err: unknown) {
    return {
      sucesso: false,
      erro: err instanceof Error ? err.message : String(err),
    };
  }
}

/**
 * Dispara mensagem de cobrança automaticamente via API (Z-API ou Evolution API).
 * Prioriza o provedor configurado em Configurações / variáveis de ambiente.
 */
export async function dispararWhatsAppAutomatico(params: {
  telefone: string;
  mensagem: string;
  credenciais?: CredenciaisWhatsAppConfig;
}): Promise<{
  sucesso: boolean;
  provider: "zapi" | "evolution" | "nenhum";
  naoConfigurado?: boolean;
  mensagemId?: string;
  erro?: string;
}> {
  const phone = normalizarTelefoneWhatsApp(params.telefone);
  if (!phone || phone.length < 10) {
    return {
      sucesso: false,
      provider: "nenhum",
      erro: "Colunista sem telefone/WhatsApp válido cadastrado.",
    };
  }

  const c = params.credenciais || {};
  const zapiId = c.zapiInstanceId?.trim() || getRuntimeEnv("ZAPI_INSTANCE_ID");
  const zapiToken = c.zapiToken?.trim() || getRuntimeEnv("ZAPI_TOKEN");
  const zapiClientToken =
    c.zapiClientToken?.trim() || getRuntimeEnv("ZAPI_CLIENT_TOKEN");

  const evoUrl = c.evolutionUrl?.trim() || getRuntimeEnv("WHATSAPP_API_URL");
  const evoKey = c.evolutionApiKey?.trim() || getRuntimeEnv("WHATSAPP_API_KEY");
  const evoInstance =
    c.evolutionInstance?.trim() || getRuntimeEnv("WHATSAPP_INSTANCE");

  const hasZapi =
    Boolean(zapiId && zapiToken) &&
    !zapiId.includes("dummy") &&
    !zapiToken.includes("dummy");
  const hasEvolution = Boolean(evoUrl && evoKey && evoInstance);

  const pref = c.provider || "auto";

  if ((pref === "evolution" || (pref === "auto" && !hasZapi)) && hasEvolution) {
    const res = await enviarViaEvolutionApi({
      telefone: phone,
      mensagem: params.mensagem,
      baseUrl: evoUrl,
      apiKey: evoKey,
      instance: evoInstance,
    });
    return { ...res, provider: "evolution" };
  }

  if (hasZapi) {
    const res = await enviarMensagemZApi({
      telefone: phone,
      mensagem: params.mensagem,
      credenciais: {
        instanceId: zapiId,
        token: zapiToken,
        clientToken: zapiClientToken,
      },
    });
    return { ...res, provider: "zapi" };
  }

  return {
    sucesso: false,
    provider: "nenhum",
    naoConfigurado: true,
    erro: "Nenhuma API de WhatsApp (Z-API ou Evolution API) está configurada no momento.",
  };
}
