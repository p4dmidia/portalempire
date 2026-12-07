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

const CRON_ROUTES: Record<string, string> = {
  "*/30 * * * *": "/api/cron/captacao",
  "*/10 * * * *": "/api/cron/publicar-agendadas",
  "0 3 * * *": "/api/cron/anuncios",
};

const worker = {
  fetch: handler.fetch,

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
