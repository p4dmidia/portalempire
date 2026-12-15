import { NextRequest, NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import { getRuntimeEnv } from "@/lib/cloudflare/env";
import { calcularSituacaoVencimento, obterHojeBRT } from "@/lib/colunista/cobranca-datas";
import {
  gerarUrlRenovacaoColunista,
  resolverSiteUrlPublica,
} from "@/lib/colunista/cobranca-token";
import {
  dispararWhatsAppAutomatico,
  montarMensagemCobrancaWhatsApp,
  type CredenciaisWhatsAppConfig,
  type EtapaCobrancaColunista,
} from "@/lib/whatsapp/cobranca";

export const maxDuration = 60;

interface LogFallbackItem {
  assinatura_id: string;
  colunista_id: string;
  etapa: EtapaCobrancaColunista;
  data_referencia: string;
  status: string;
  canal: string;
  created_at: string;
}

const FALLBACK_CONFIG_KEY = "cobrancas_colunistas_logs";

async function carregarCredenciaisEConfig(supabase: ReturnType<typeof getSupabaseAdmin>) {
  const { data: configs } = await supabase
    .from("configuracoes")
    .select("portal_id, chave, valor")
    .in("chave", [
      "colunista_mensalidade_valor",
      "whatsapp_provider",
      "whatsapp_zapi_instance_id",
      "whatsapp_zapi_token",
      "whatsapp_zapi_client_token",
      "whatsapp_evolution_url",
      "whatsapp_evolution_apikey",
      "whatsapp_evolution_instance",
      FALLBACK_CONFIG_KEY,
    ]);

  const map = new Map<string, unknown>();
  let portalIdFallback: string | null = null;
  for (const c of configs || []) {
    map.set(c.chave, c.valor);
    if (!portalIdFallback && c.portal_id) portalIdFallback = c.portal_id;
  }

  const valorBruto = Number(map.get("colunista_mensalidade_valor") ?? 250);
  const valorPadrao = !valorBruto || valorBruto === 97 ? 250 : valorBruto;

  const credenciais: CredenciaisWhatsAppConfig = {
    provider: (String(map.get("whatsapp_provider") || "auto") as "zapi" | "evolution" | "auto"),
    zapiInstanceId: String(map.get("whatsapp_zapi_instance_id") || ""),
    zapiToken: String(map.get("whatsapp_zapi_token") || ""),
    zapiClientToken: String(map.get("whatsapp_zapi_client_token") || ""),
    evolutionUrl: String(map.get("whatsapp_evolution_url") || ""),
    evolutionApiKey: String(map.get("whatsapp_evolution_apikey") || ""),
    evolutionInstance: String(map.get("whatsapp_evolution_instance") || ""),
  };

  const fallbackLogsRaw = map.get(FALLBACK_CONFIG_KEY);
  const fallbackLogs: LogFallbackItem[] = Array.isArray(fallbackLogsRaw)
    ? (fallbackLogsRaw as LogFallbackItem[])
    : [];

  return {
    portalIdFallback,
    valorPadrao,
    credenciais,
    fallbackLogs,
  };
}

function definirEtapaRegua(diasAtraso: number): EtapaCobrancaColunista | null {
  if (diasAtraso === -3) return "D-3";
  if (diasAtraso === 0) return "D0";
  if (diasAtraso === 3) return "D+3";
  if (diasAtraso === 7) return "D+7";
  return null;
}

export async function POST(request: NextRequest) {
  const cronSecret = getRuntimeEnv("CRON_SECRET");
  const authHeader = request.headers.get("authorization");

  if (!cronSecret || authHeader !== `Bearer ${cronSecret}`) {
    return NextResponse.json(
      { error: "Não autorizado: token CRON_SECRET inválido ou ausente." },
      { status: 401 }
    );
  }

  try {
    const simular =
      request.nextUrl.searchParams.get("simular") === "1" ||
      request.nextUrl.searchParams.get("dryRun") === "1";

    const supabase = getSupabaseAdmin();
    const hojeBRT = obterHojeBRT();
    const siteUrl = resolverSiteUrlPublica();

    const { portalIdFallback, valorPadrao, credenciais, fallbackLogs } =
      await carregarCredenciaisEConfig(supabase);

    // 1. Buscar assinaturas ativas/atrasadas/pendentes
    const { data: assinaturas, error: errAss } = await supabase
      .from("assinaturas_colunistas")
      .select(`
        id,
        portal_id,
        colunista_id,
        coluna_id,
        valor_mensal,
        status,
        proximo_vencimento
      `)
      .in("status", ["ativa", "atrasada", "pendente"]);

    if (errAss) throw errAss;

    if (!assinaturas || assinaturas.length === 0) {
      return NextResponse.json({
        success: true,
        simular,
        hojeBRT,
        processadas: 0,
        mensagem: "Nenhuma assinatura elegível encontrada.",
      });
    }

    const colunistaIds = Array.from(new Set(assinaturas.map((a) => a.colunista_id)));

    const [{ data: profiles }, { data: colunas }] = await Promise.all([
      supabase
        .from("profiles")
        .select("id, nome, email, telefone, status")
        .in("id", colunistaIds),
      supabase
        .from("colunas")
        .select("id, nome, dono_id, status")
        .in("dono_id", colunistaIds),
    ]);

    const profileMap = new Map((profiles || []).map((p) => [p.id, p]));
    const colunasPorDono = new Map<string, Array<{ id: string; nome: string; status: string }>>();
    for (const c of colunas || []) {
      const lista = colunasPorDono.get(c.dono_id) || [];
      lista.push(c);
      colunasPorDono.set(c.dono_id, lista);
    }

    // Carregar logs já enviados na tabela dedicada (se já existir no banco)
    let tabelaLogsDisponivel = true;
    const enviadosSet = new Set<string>();
    const { data: logsDb, error: logsErr } = await supabase
      .from("assinaturas_cobrancas_logs")
      .select("assinatura_id, etapa, data_referencia, status")
      .eq("status", "enviado")
      .gte(
        "created_at",
        new Date(Date.now() - 45 * 24 * 60 * 60 * 1000).toISOString()
      );

    if (logsErr) {
      tabelaLogsDisponivel = false;
      for (const l of fallbackLogs) {
        if (l.status === "enviado") {
          enviadosSet.add(`${l.assinatura_id}:${l.etapa}:${l.data_referencia}`);
        }
      }
    } else {
      for (const l of logsDb || []) {
        enviadosSet.add(`${l.assinatura_id}:${l.etapa}:${l.data_referencia}`);
      }
    }

    let marcadasAtrasadas = 0;
    let colunasSuspensas = 0;
    let mensagensEnviadas = 0;
    let mensagensPuladasIdempotencia = 0;
    let semTelefone = 0;
    let apiNaoConfigurada = 0;
    let falhasEnvio = 0;

    const novosFallbackLogs: LogFallbackItem[] = [];
    const detalhes: Array<Record<string, unknown>> = [];

    for (const ass of assinaturas) {
      if (!ass.proximo_vencimento) continue;

      const situacao = calcularSituacaoVencimento(ass.proximo_vencimento);
      const profile = profileMap.get(ass.colunista_id);
      const colunasColunista = colunasPorDono.get(ass.colunista_id) || [];
      const colunaPrincipal =
        colunasColunista.find((c) => c.id === ass.coluna_id) || colunasColunista[0] || null;

      // A. Atualizar status da assinatura para 'atrasada' a partir de D+1
      if (situacao.diasAtraso >= 1 && ass.status === "ativa") {
        if (!simular) {
          await supabase
            .from("assinaturas_colunistas")
            .update({ status: "atrasada" })
            .eq("id", ass.id);
        }
        marcadasAtrasadas++;
      }

      // B. Suspender publicação com 3 dias de atraso (D+3 ou maior)
      if (situacao.suspenderPublicacao) {
        const colunasParaSuspender = colunasColunista.filter((c) => c.status === "ativa");
        if (colunasParaSuspender.length > 0) {
          if (!simular) {
            await supabase
              .from("colunas")
              .update({ status: "suspensa" })
              .eq("dono_id", ass.colunista_id)
              .eq("status", "ativa");
          }
          colunasSuspensas += colunasParaSuspender.length;
        }
      }

      // C. Verificar se hoje corresponde a um marco da régua (D-3, D0, D+3, D+7)
      const etapa = definirEtapaRegua(situacao.diasAtraso);
      if (!etapa) {
        detalhes.push({
          colunista: profile?.nome || ass.colunista_id,
          vencimento: situacao.proximoVencimento,
          diasAtraso: situacao.diasAtraso,
          acao: situacao.suspenderPublicacao
            ? "suspensa_sem_disparo_hoje"
            : situacao.diasAtraso >= 1
            ? "atrasada_sem_disparo_hoje"
            : "aguardando_regua",
        });
        continue;
      }

      const dataRef = situacao.proximoVencimento || hojeBRT;
      const chaveIdempotencia = `${ass.id}:${etapa}:${dataRef}`;
      if (enviadosSet.has(chaveIdempotencia)) {
        mensagensPuladasIdempotencia++;
        continue;
      }

      const valorBrutoAss = Number(ass.valor_mensal ?? 0);
      const valorCobranca =
        valorBrutoAss > 0 && valorBrutoAss !== 97 ? valorBrutoAss : valorPadrao;

      const linkRenovacao = gerarUrlRenovacaoColunista(ass.colunista_id, siteUrl);
      const mensagem = montarMensagemCobrancaWhatsApp({
        nomeColunista: profile?.nome || "Colunista",
        nomeColuna: colunaPrincipal?.nome || null,
        valorMensal: valorCobranca,
        proximoVencimento: ass.proximo_vencimento,
        linkRenovacao,
        etapa,
        diasAtraso: situacao.diasAtraso,
      });

      const telefone = profile?.telefone || "";

      if (simular) {
        detalhes.push({
          colunista: profile?.nome || ass.colunista_id,
          etapa,
          vencimento: dataRef,
          diasAtraso: situacao.diasAtraso,
          telefone: telefone ? "cadastrado" : "ausente",
          linkRenovacao,
          acao: "simulado",
        });
        continue;
      }

      let statusLog: "enviado" | "falha" | "nao_configurado" | "sem_telefone" = "enviado";
      let detalheErro: string | null = null;
      let providerUsado = "whatsapp_api";

      if (!telefone.replace(/\D/g, "")) {
        statusLog = "sem_telefone";
        detalheErro = "Colunista não possui telefone/WhatsApp cadastrado.";
        semTelefone++;
      } else {
        const envio = await dispararWhatsAppAutomatico({
          telefone,
          mensagem,
          credenciais,
        });
        providerUsado = envio.provider === "nenhum" ? "whatsapp_api" : envio.provider;

        if (envio.sucesso) {
          statusLog = "enviado";
          mensagensEnviadas++;
          enviadosSet.add(chaveIdempotencia);
        } else if (envio.naoConfigurado) {
          statusLog = "nao_configurado";
          detalheErro = envio.erro || "API WhatsApp não configurada";
          apiNaoConfigurada++;
        } else {
          statusLog = "falha";
          detalheErro = envio.erro || "Falha no envio WhatsApp";
          falhasEnvio++;
        }
      }

      if (tabelaLogsDisponivel) {
        await supabase.from("assinaturas_cobrancas_logs").insert({
          portal_id: ass.portal_id || portalIdFallback,
          assinatura_id: ass.id,
          colunista_id: ass.colunista_id,
          etapa,
          data_referencia: dataRef,
          canal: providerUsado,
          status: statusLog,
          telefone: telefone || null,
          mensagem,
          link_renovacao: linkRenovacao,
          detalhe_erro: detalheErro,
        });
      } else {
        novosFallbackLogs.push({
          assinatura_id: ass.id,
          colunista_id: ass.colunista_id,
          etapa,
          data_referencia: dataRef,
          status: statusLog,
          canal: providerUsado,
          created_at: new Date().toISOString(),
        });
      }

      detalhes.push({
        colunista: profile?.nome || ass.colunista_id,
        etapa,
        vencimento: dataRef,
        statusEnvio: statusLog,
        erro: detalheErro,
      });
    }

    if (!simular && !tabelaLogsDisponivel && novosFallbackLogs.length > 0 && portalIdFallback) {
      const historicoAtualizado = [...novosFallbackLogs, ...fallbackLogs].slice(0, 200);
      await supabase.from("configuracoes").upsert(
        {
          portal_id: portalIdFallback,
          chave: FALLBACK_CONFIG_KEY,
          valor: historicoAtualizado,
          descricao: "Histórico de disparos da régua de cobrança WhatsApp dos colunistas",
        },
        { onConflict: "portal_id,chave" }
      );
    }

    return NextResponse.json({
      success: true,
      simular,
      hojeBRT,
      processadas: assinaturas.length,
      marcadasAtrasadas,
      colunasSuspensas,
      mensagensEnviadas,
      mensagensPuladasIdempotencia,
      semTelefone,
      apiNaoConfigurada,
      falhasEnvio,
      detalhes,
    });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Erro ao processar cobranças.";
    console.error("[Cron Cobranças Colunistas] Erro:", message);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function GET(request: NextRequest) {
  return POST(request);
}
