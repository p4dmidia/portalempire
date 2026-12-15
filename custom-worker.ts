// @ts-expect-error — arquivo gerado durante `opennextjs-cloudflare build`
import { default as handler } from "./.open-next/worker.js";

interface WorkerEnv {
  CRON_SECRET?: string;
  NEXT_PUBLIC_SUPABASE_URL?: string;
  NEXT_PUBLIC_SUPABASE_ANON_KEY?: string;
  SUPABASE_SERVICE_ROLE_KEY?: string;
  [key: string]: unknown;
}

interface ScheduledController {
  cron: string;
  scheduledTime: number;
  noRetry(): void;
}

interface ExecutionContext {
  waitUntil(promise: Promise<unknown>): void;
  passThroughOnException(): void;
}

interface CfCacheStorage {
  default: Cache;
}

const CRON_ROUTES: Record<string, string> = {
  "*/30 * * * *": "/api/cron/captacao",
  "*/10 * * * *": "/api/cron/publicar-agendadas",
  "0 3 * * *": "/api/cron/anuncios",
  "0 12 * * *": "/api/cron/cobrancas-colunistas",
};

// Política de cache para visitantes anônimos: 60s fresco + 300s (5 min) stale-while-revalidate
const FRESH_TTL_SECONDS = 60;
const STALE_TTL_SECONDS = 300;
const MAX_STORE_SECONDS = FRESH_TTL_SECONDS + STALE_TTL_SECONDS; // 360s

const PUBLIC_CACHE_CONTROL = `public, max-age=0, s-maxage=${FRESH_TTL_SECONDS}, stale-while-revalidate=${STALE_TTL_SECONDS}`;
const PUBLIC_CDN_CACHE_CONTROL = `public, s-maxage=${FRESH_TTL_SECONDS}, stale-while-revalidate=${STALE_TTL_SECONDS}`;
const PRIVATE_CACHE_CONTROL = "private, no-store, no-cache, must-revalidate";

// Deduplicação de revalidações em segundo plano (evita stampede com múltiplos bots simultâneos)
const inFlightRevalidations = new Set<string>();

/**
 * Rotas privadas ou administrativas que NUNCA podem ser guardadas em cache.
 */
function isNeverCachePath(pathname: string): boolean {
  return (
    pathname === "/admin" ||
    pathname.startsWith("/admin/") ||
    pathname === "/painel" ||
    pathname.startsWith("/painel/") ||
    pathname === "/api" ||
    pathname.startsWith("/api/") ||
    pathname === "/login" ||
    pathname.startsWith("/login/") ||
    pathname === "/cadastro" ||
    pathname.startsWith("/cadastro/") ||
    pathname.startsWith("/recuperar-senha") ||
    pathname.startsWith("/redefinir-senha") ||
    pathname.startsWith("/aguardando-aprovacao") ||
    pathname.startsWith("/bloqueado") ||
    pathname.startsWith("/checkout") ||
    pathname.startsWith("/renovar-assinatura") ||
    pathname.startsWith("/_next/")
  );
}

/**
 * Rotas públicas elegíveis ao cache de 60s + SWR 5 min para visitantes sem login.
 */
function isCacheablePublicPath(pathname: string): boolean {
  if (isNeverCachePath(pathname)) return false;

  if (
    pathname === "/" ||
    pathname === "/rss.xml" ||
    pathname === "/sitemap.xml" ||
    pathname === "/cidades" ||
    pathname === "/colunas" ||
    pathname === "/revistas" ||
    pathname === "/classificados" ||
    pathname === "/anuncie" ||
    pathname === "/privacidade" ||
    pathname === "/termos" ||
    pathname === "/talentos" ||
    pathname === "/totens"
  ) {
    return true;
  }

  return (
    pathname.startsWith("/materia/") ||
    pathname.startsWith("/categoria/") ||
    pathname.startsWith("/cidade/") ||
    pathname.startsWith("/coluna/") ||
    pathname.startsWith("/talentos/") ||
    pathname.startsWith("/totens/")
  );
}

/**
 * Detecta se a requisição pertence a um usuário autenticado (cookies Supabase ou Authorization).
 */
function isAuthenticatedRequest(request: Request): boolean {
  if (request.headers.has("authorization")) {
    return true;
  }
  const cookieHeader = request.headers.get("cookie") || "";
  if (!cookieHeader) return false;
  return (
    cookieHeader.includes("sb-") ||
    cookieHeader.includes("-auth-token") ||
    cookieHeader.includes("supabase-auth-token")
  );
}

/**
 * Constrói uma chave de cache normalizada (ignora query strings de tracking como fbclid/utm_*).
 * Também ignora requisições RSC internas do Next.js (header `rsc` ou `next-router-state-tree`)
 * para nunca misturar payload RSC com HTML completo.
 */
function isRscRequest(request: Request): boolean {
  return (
    request.headers.get("rsc") === "1" ||
    request.headers.has("next-router-state-tree") ||
    request.headers.has("next-router-prefetch")
  );
}

// Parâmetros puramente de rastreamento/marketing que devem ser ignorados na chave de cache
const TRACKING_PARAM_NAMES = new Set([
  "fbclid",
  "gclid",
  "dclid",
  "gbraid",
  "wbraid",
  "msclkid",
  "ttclid",
  "twclid",
  "li_fat_id",
  "yclid",
  "mc_cid",
  "mc_eid",
  "igshid",
  "igsh",
  "ref",
  "ref_src",
  "ref_url",
  "si",
  "trk",
  "_ga",
  "_gl",
  "_hsenc",
  "_hsmi",
]);

function isTrackingParam(key: string): boolean {
  const lower = key.toLowerCase();
  return lower.startsWith("utm_") || TRACKING_PARAM_NAMES.has(lower);
}

/**
 * Constrói uma chave de cache normalizada:
 * - Remove APENAS parâmetros de rastreamento (utm_*, fbclid, gclid, igshid, ref e similares)
 * - Mantém todos os parâmetros funcionais (?cidade=, ?categoria=, ?pagina=, ?tipo=, etc.)
 *   ordenados alfabeticamente para que filtros diferentes tenham caches separados e estáveis.
 */
function buildCacheKey(request: Request): Request {
  const url = new URL(request.url);
  const keptParams = new URLSearchParams();

  const entries = Array.from(url.searchParams.entries())
    .filter(([key, value]) => !isTrackingParam(key) && value.trim() !== "")
    .sort(([aKey, aVal], [bKey, bVal]) =>
      aKey === bKey ? aVal.localeCompare(bVal) : aKey.localeCompare(bKey)
    );

  for (const [key, value] of entries) {
    keptParams.append(key, value);
  }

  const queryString = keptParams.toString();
  const cleanUrl = queryString
    ? `${url.origin}${url.pathname}?${queryString}`
    : `${url.origin}${url.pathname}`;

  return new Request(cleanUrl, { method: "GET" });
}

function withPrivateHeaders(response: Response): Response {
  const headers = new Headers(response.headers);
  headers.set("Cache-Control", PRIVATE_CACHE_CONTROL);
  headers.set("X-Empire-Cache", "BYPASS");
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

async function fetchAndStoreInCache(
  request: Request,
  cacheKey: Request,
  cache: Cache,
  env: WorkerEnv,
  ctx: ExecutionContext
): Promise<Response> {
  const originResponse: Response = await handler.fetch(request, env, ctx);

  // Nunca cacheia erros, redirecionamentos ou respostas que definem cookies de sessão
  if (originResponse.status !== 200 || originResponse.headers.has("set-cookie")) {
    return originResponse;
  }

  const now = Date.now();

  // Resposta armazenada no Cache API do Worker (fica disponível por 60s + 300s SWR = 360s)
  const storeHeaders = new Headers(originResponse.headers);
  storeHeaders.delete("set-cookie");
  storeHeaders.set("Cache-Control", `public, max-age=${MAX_STORE_SECONDS}`);
  storeHeaders.set("X-Empire-Cached-At", String(now));

  // Resposta entregue ao cliente/CDN com s-maxage=60 e stale-while-revalidate=300
  const clientHeaders = new Headers(originResponse.headers);
  clientHeaders.set("Cache-Control", PUBLIC_CACHE_CONTROL);
  clientHeaders.set("CDN-Cache-Control", PUBLIC_CDN_CACHE_CONTROL);
  clientHeaders.set("X-Empire-Cached-At", String(now));
  clientHeaders.set("X-Empire-Cache", "MISS");

  const [bodyForCache, bodyForClient] = originResponse.body
    ? originResponse.body.tee()
    : [null, null];

  const responseToCache = new Response(bodyForCache, {
    status: originResponse.status,
    statusText: originResponse.statusText,
    headers: storeHeaders,
  });

  ctx.waitUntil(
    cache.put(cacheKey, responseToCache).catch((err) => {
      console.warn("[Worker Cache] Falha ao gravar no Cache API:", err);
    })
  );

  return new Response(bodyForClient, {
    status: originResponse.status,
    statusText: originResponse.statusText,
    headers: clientHeaders,
  });
}

const worker = {
  async fetch(
    request: Request,
    env: WorkerEnv,
    ctx: ExecutionContext
  ): Promise<Response> {
    const url = new URL(request.url);
    const method = request.method.toUpperCase();

    // 1. Nunca cachear rotas privadas, métodos de escrita, requisições RSC ou visitantes logados
    if (
      (method !== "GET" && method !== "HEAD") ||
      isNeverCachePath(url.pathname) ||
      isAuthenticatedRequest(request) ||
      isRscRequest(request) ||
      !isCacheablePublicPath(url.pathname)
    ) {
      const response: Response = await handler.fetch(request, env, ctx);
      if (isNeverCachePath(url.pathname) || isAuthenticatedRequest(request)) {
        return withPrivateHeaders(response);
      }
      return response;
    }

    // 2. Cache API do Cloudflare Workers (caches.default)
    const cacheStorage = caches as unknown as CfCacheStorage | undefined;
    const cache = cacheStorage?.default;
    if (!cache) {
      return handler.fetch(request, env, ctx);
    }

    const cacheKey = buildCacheKey(request);
    const cached = await cache.match(cacheKey);

    if (cached) {
      const cachedAt = Number(cached.headers.get("X-Empire-Cached-At") || "0");
      const ageSeconds = cachedAt > 0 ? Math.max(0, (Date.now() - cachedAt) / 1000) : 0;

      // 2a. Cache FRESCO (< 60s): retorna direto sem consultar Next.js nem Supabase
      if (ageSeconds < FRESH_TTL_SECONDS) {
        const hitHeaders = new Headers(cached.headers);
        hitHeaders.set("Cache-Control", PUBLIC_CACHE_CONTROL);
        hitHeaders.set("CDN-Cache-Control", PUBLIC_CDN_CACHE_CONTROL);
        hitHeaders.set("Age", String(Math.floor(ageSeconds)));
        hitHeaders.set("X-Empire-Cache", "HIT");
        return new Response(method === "HEAD" ? null : cached.body, {
          status: cached.status,
          statusText: cached.statusText,
          headers: hitHeaders,
        });
      }

      // 2b. Cache STALE (entre 60s e 360s): serve versão antiga imediatamente e revalida em background
      if (ageSeconds < MAX_STORE_SECONDS) {
        const revalKey = cacheKey.url;
        if (!inFlightRevalidations.has(revalKey)) {
          inFlightRevalidations.add(revalKey);
          const bgRequest = new Request(cacheKey.url, {
            method: "GET",
            headers: {
              host: url.host,
              "x-forwarded-host": request.headers.get("x-forwarded-host") || url.host,
              "user-agent": "PortalEmpire-SWR-Revalidator",
            },
          });
          ctx.waitUntil(
            fetchAndStoreInCache(bgRequest, cacheKey, cache, env, ctx)
              .then((res) => res.arrayBuffer())
              .catch((err) => {
                console.warn("[Worker Cache SWR] Erro na revalidação:", err);
              })
              .finally(() => {
                inFlightRevalidations.delete(revalKey);
              })
          );
        }

        const staleHeaders = new Headers(cached.headers);
        staleHeaders.set("Cache-Control", PUBLIC_CACHE_CONTROL);
        staleHeaders.set("CDN-Cache-Control", PUBLIC_CDN_CACHE_CONTROL);
        staleHeaders.set("Age", String(Math.floor(ageSeconds)));
        staleHeaders.set("X-Empire-Cache", "STALE");
        return new Response(method === "HEAD" ? null : cached.body, {
          status: cached.status,
          statusText: cached.statusText,
          headers: staleHeaders,
        });
      }
    }

    // 3. Cache MISS: renderiza via Next.js, armazena no Cache API e entrega
    return fetchAndStoreInCache(request, cacheKey, cache, env, ctx);
  },

  async scheduled(
    controller: ScheduledController,
    env: WorkerEnv,
    ctx: ExecutionContext
  ): Promise<void> {
    const rota = CRON_ROUTES[controller.cron];
    if (!rota) {
      console.warn(`[Cloudflare Cron] Expressão não mapeada: "${controller.cron}"`);
      return;
    }

    const headers = new Headers();
    if (env.CRON_SECRET) {
      headers.set("Authorization", `Bearer ${env.CRON_SECRET}`);
    }

    const request = new Request(`https://portalempire.internal${rota}`, {
      method: "POST",
      headers,
    });

    const execucao = (async () => {
      try {
        const response: Response = await handler.fetch(request, env, ctx);
        const body = await response.text();
        console.log(
          `[Cloudflare Cron] ${controller.cron} -> ${rota} | HTTP ${response.status} | ${body.slice(0, 300)}`
        );
      } catch (err) {
        console.error(`[Cloudflare Cron] Erro ao executar ${rota}:`, err);
      }
    })();

    ctx.waitUntil(execucao);
  },
};

export default worker;

// @ts-expect-error — exports gerados pelo @opennextjs/cloudflare
export { DOQueueHandler, DOShardedTagCache, BucketCachePurge } from "./.open-next/worker.js";
