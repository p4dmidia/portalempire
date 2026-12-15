import crypto from "crypto";
import { getRuntimeEnv } from "@/lib/cloudflare/env";

const DEFAULT_FALLBACK_SECRET = "portal-empire-cobranca-assinatura-secret-2026";
const DEFAULT_TTL_MS = 30 * 24 * 60 * 60 * 1000; // 30 dias

function getSigningSecret(): string {
  return (
    getRuntimeEnv("CRON_SECRET") ||
    getRuntimeEnv("SUPABASE_SERVICE_ROLE_KEY") ||
    DEFAULT_FALLBACK_SECRET
  );
}

/**
 * Gera um token HMAC-SHA256 assinado para renovação direta da assinatura do colunista sem exigir login.
 */
export function gerarTokenRenovacaoColunista(
  colunistaId: string,
  ttlMs: number = DEFAULT_TTL_MS
): string {
  const expiresAt = Date.now() + ttlMs;
  const payload = `${colunistaId}:${expiresAt}`;
  const signature = crypto
    .createHmac("sha256", getSigningSecret())
    .update(payload)
    .digest("hex");
  return Buffer.from(`${payload}:${signature}`).toString("base64url");
}

/**
 * Valida o token de renovação e retorna o colunistaId se válido.
 */
export function validarTokenRenovacaoColunista(token: string): {
  valido: boolean;
  colunistaId?: string;
  error?: string;
} {
  try {
    if (!token || typeof token !== "string") {
      return { valido: false, error: "Link de cobrança inválido ou incompleto." };
    }

    const decoded = Buffer.from(token.trim(), "base64url").toString("utf8");
    const parts = decoded.split(":");
    if (parts.length !== 3) {
      return { valido: false, error: "Formato do token de renovação inválido." };
    }

    const [colunistaId, expiresAtStr, signature] = parts;
    const expiresAt = Number(expiresAtStr);

    if (!colunistaId || isNaN(expiresAt) || Date.now() > expiresAt) {
      return {
        valido: false,
        error: "Este link de pagamento expirou. Solicite um novo link pelo WhatsApp ou acesse seu painel.",
      };
    }

    const expectedSignature = crypto
      .createHmac("sha256", getSigningSecret())
      .update(`${colunistaId}:${expiresAt}`)
      .digest("hex");

    if (
      signature.length === expectedSignature.length &&
      crypto.timingSafeEqual(
        Buffer.from(signature),
        Buffer.from(expectedSignature)
      )
    ) {
      return { valido: true, colunistaId };
    }

    return { valido: false, error: "Assinatura do link de pagamento inválida." };
  } catch {
    return { valido: false, error: "Não foi possível validar o link de pagamento." };
  }
}

/**
 * Resolve a URL base pública do portal em runtime (Cloudflare Workers ou Node).
 */
export function resolverSiteUrlPublica(): string {
  const envUrl = getRuntimeEnv("NEXT_PUBLIC_SITE_URL");
  if (envUrl && envUrl.startsWith("http")) {
    return envUrl.replace(/\/$/, "");
  }
  return "https://empirecidades.com.br";
}

/**
 * Gera a URL completa de renovação direta da assinatura para envio via WhatsApp.
 */
export function gerarUrlRenovacaoColunista(
  colunistaId: string,
  siteUrl?: string
): string {
  const base = (siteUrl || resolverSiteUrlPublica()).replace(/\/$/, "");
  const token = gerarTokenRenovacaoColunista(colunistaId);
  return `${base}/renovar-assinatura?token=${encodeURIComponent(token)}`;
}
