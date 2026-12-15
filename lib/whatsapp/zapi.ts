import { getRuntimeEnv } from "@/lib/cloudflare/env";

/**
 * Módulo de Integração com Z-API (Disparo de Mensagens WhatsApp)
 * Documentação Oficial: https://developer.z-api.io/
 */

export interface MensagemWhatsAppOptions {
  telefone: string;
  mensagem: string;
  credenciais?: {
    instanceId?: string | null;
    token?: string | null;
    clientToken?: string | null;
  };
}

export interface EnviarMensagemZApiResult {
  sucesso: boolean;
  mensagemId?: string;
  erro?: string;
  mock?: boolean;
}

export function normalizarTelefoneWhatsApp(telefone: string): string {
  let phone = (telefone || "").replace(/\D/g, "");
  if (!phone) return "";
  if (!phone.startsWith("55") && (phone.length === 10 || phone.length === 11)) {
    phone = `55${phone}`;
  }
  return phone;
}

export async function enviarMensagemZApi({
  telefone,
  mensagem,
  credenciais,
}: MensagemWhatsAppOptions): Promise<EnviarMensagemZApiResult> {
  const instanceId =
    credenciais?.instanceId?.trim() || getRuntimeEnv("ZAPI_INSTANCE_ID");
  const token = credenciais?.token?.trim() || getRuntimeEnv("ZAPI_TOKEN");
  const clientToken =
    credenciais?.clientToken?.trim() || getRuntimeEnv("ZAPI_CLIENT_TOKEN");

  // 1. Sanitizar telefone: apenas números com DDI do Brasil (55) se não tiver
  const phone = normalizarTelefoneWhatsApp(telefone);

  if (!phone || phone.length < 10) {
    return {
      sucesso: false,
      erro: "Telefone WhatsApp inválido ou ausente.",
    };
  }

  // 2. Se as credenciais ainda não estiverem preenchidas no ambiente/configurações
  if (!instanceId || !token || instanceId.includes("dummy") || token.includes("dummy")) {
    console.warn(
      `[Z-API Não Configurada] Falta ZAPI_INSTANCE_ID ou ZAPI_TOKEN para enviar para ${phone}.`
    );
    return {
      sucesso: false,
      mock: true,
      erro: "Credenciais da Z-API (Instance ID e Token) ainda não configuradas.",
      mensagemId: `mock_zapi_${Date.now()}`,
    };
  }

  try {
    const url = `https://api.z-api.io/instances/${instanceId}/token/${token}/send-text`;

    const headers: Record<string, string> = {
      "Content-Type": "application/json",
    };

    if (clientToken && !clientToken.includes("dummy")) {
      headers["Client-Token"] = clientToken;
    }

    const response = await fetch(url, {
      method: "POST",
      headers,
      body: JSON.stringify({
        phone,
        message: mensagem,
      }),
    });

    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
      console.error("[Z-API] Erro ao enviar mensagem:", data);
      return {
        sucesso: false,
        erro: data.message || data.error || `Erro HTTP ${response.status}`,
      };
    }

    console.log(`[Z-API] Mensagem enviada com sucesso para ${phone}:`, data.zaapId || data.id);
    return {
      sucesso: true,
      mensagemId: data.zaapId || data.id,
    };
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error("[Z-API] Falha de conexão:", msg);
    return {
      sucesso: false,
      erro: msg,
    };
  }
}
