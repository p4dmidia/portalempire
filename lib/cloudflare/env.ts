import { getCloudflareContext } from "@opennextjs/cloudflare";

/**
 * Lê variáveis de ambiente em tempo de requisição (runtime), funcionando tanto:
 * 1. No Cloudflare Workers (variáveis e secrets cadastrados no painel da Cloudflare via getCloudflareContext().env)
 * 2. Em Node.js / Vercel / next dev (via process.env com acesso dinâmico que impede inline vazio do Webpack no build)
 */
export function getRuntimeEnv(name: string): string {
  try {
    const ctx = getCloudflareContext();
    const envObj = ctx?.env as Record<string, unknown> | undefined;
    const cfVal = envObj?.[name];
    if (typeof cfVal === "string" && cfVal.trim().length > 0) {
      return cfVal.trim();
    }
  } catch {
    // Fora do contexto de requisição do Cloudflare Workers (ex.: next dev, scripts tsx, build)
  }

  const procEnv = process.env as Record<string, string | undefined>;
  return (procEnv[name] || "").trim();
}
