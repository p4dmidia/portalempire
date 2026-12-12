import { MetadataRoute } from "next";
import { obterSiteUrl } from "@/lib/portal/texto-utils";

export default function robots(): MetadataRoute.Robots {
  const siteUrl = obterSiteUrl();

  const rotasPrivadas = [
    "/admin/",
    "/painel/",
    "/api/",
    "/login",
    "/cadastro",
    "/aguardando-aprovacao",
    "/bloqueado",
  ];

  return {
    rules: [
      // Bloquear robôs de treinamento de IA e scrapers agressivos
      {
        userAgent: [
          "meta-externalagent",
          "meta-webindexer",
          "HatchFeed",
          "GPTBot",
          "ChatGPT-User",
          "ClaudeBot",
          "Claude-Web",
          "anthropic-ai",
          "CCBot",
          "Bytespider",
          "PerplexityBot",
          "Amazonbot",
        ],
        disallow: ["/"],
      },
      // Manter explicitamente liberados os buscadores principais e pré-visualização social
      {
        userAgent: ["Googlebot", "Bingbot", "facebookexternalhit"],
        allow: "/",
        disallow: rotasPrivadas,
      },
      // Regra padrão para demais crawlers legítimos
      {
        userAgent: "*",
        allow: "/",
        disallow: rotasPrivadas,
      },
    ],
    sitemap: `${siteUrl}/sitemap.xml`,
  };
}
