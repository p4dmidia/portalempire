import { NextRequest, NextResponse } from "next/server";
import { getProfile } from "@/lib/auth";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import { calcularSituacaoVencimento, obterHojeBRT } from "@/lib/colunista/cobranca-datas";
import {
  gerarUrlRenovacaoColunista,
  resolverSiteUrlPublica,
} from "@/lib/colunista/cobranca-token";
import {
  dispararWhatsAppAutomatico,
  gerarLinkWhatsAppWeb,
  montarMensagemCobrancaWhatsApp,
  type CredenciaisWhatsAppConfig,
} from "@/lib/whatsapp/cobranca";

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const profileAdmin = await getProfile();
    if (!profileAdmin || profileAdmin.role !== "admin") {
      return NextResponse.json({ error: "Acesso não autorizado." }, { status: 403 });
    }

    const { id: assinaturaId } = await params;
    const body = await request.json().catch(() => ({}));
    const enviarViaApi = Boolean(body?.enviarViaApi ?? true);

    const supabase = getSupabaseAdmin();

    const { data: assinatura, error: errAss } = await supabase
      .from("assinaturas_colunistas")
      .select("id, portal_id, colunista_id, coluna_id, valor_mensal, status, proximo_vencimento")
      .eq("id", assinaturaId)
      .maybeSingle();

    if (errAss || !assinatura) {
      return NextResponse.json({ error: "Assinatura não encontrada." }, { status: 404 });
    }

    const [{ data: colunista }, { data: coluna }, { data: configs }] = await Promise.all([
      supabase
        .from("profiles")
        .select("id, nome, email, telefone")
        .eq("id", assinatura.colunista_id)
        .maybeSingle(),
      supabase
        .from("colunas")
        .select("id, nome, status")
        .eq("dono_id", assinatura.colunista_id)
        .limit(1)
        .maybeSingle(),
      supabase
        .from("configuracoes")
        .select("chave, valor")
        .in("chave", [
          "colunista_mensalidade_valor",
          "whatsapp_provider",
          "whatsapp_zapi_instance_id",
          "whatsapp_zapi_token",
          "whatsapp_zapi_client_token",
          "whatsapp_evolution_url",
          "whatsapp_evolution_apikey",
          "whatsapp_evolution_instance",
        ]),
    ]);

    const map = new Map((configs || []).map((c) => [c.chave, c.valor]));
    const valorCfg = Number(map.get("colunista_mensalidade_valor") ?? 250);
    const valorPadrao = !valorCfg || valorCfg === 97 ? 250 : valorCfg;
    const valorAss = Number(assinatura.valor_mensal ?? 0);
    const valorCobranca = valorAss > 0 && valorAss !== 97 ? valorAss : valorPadrao;

    const situacao = calcularSituacaoVencimento(assinatura.proximo_vencimento);
    const linkRenovacao = gerarUrlRenovacaoColunista(
      assinatura.colunista_id,
      resolverSiteUrlPublica()
    );

    const mensagem = montarMensagemCobrancaWhatsApp({
      nomeColunista: colunista?.nome || "Colunista",
      nomeColuna: coluna?.nome || null,
      valorMensal: valorCobranca,
      proximoVencimento: assinatura.proximo_vencimento,
      linkRenovacao,
      etapa: "manual",
      diasAtraso: situacao.diasAtraso,
    });

    const telefone = colunista?.telefone || "";
    const whatsappWebUrl = gerarLinkWhatsAppWeb(telefone, mensagem);

    if (!enviarViaApi) {
      return NextResponse.json({
        success: true,
        enviadoViaApi: false,
        whatsappWebUrl,
        linkRenovacao,
        mensagem,
      });
    }

    const credenciais: CredenciaisWhatsAppConfig = {
      provider: String(map.get("whatsapp_provider") || "auto") as "zapi" | "evolution" | "auto",
      zapiInstanceId: String(map.get("whatsapp_zapi_instance_id") || ""),
      zapiToken: String(map.get("whatsapp_zapi_token") || ""),
      zapiClientToken: String(map.get("whatsapp_zapi_client_token") || ""),
      evolutionUrl: String(map.get("whatsapp_evolution_url") || ""),
      evolutionApiKey: String(map.get("whatsapp_evolution_apikey") || ""),
      evolutionInstance: String(map.get("whatsapp_evolution_instance") || ""),
    };

    const resultado = await dispararWhatsAppAutomatico({
      telefone,
      mensagem,
      credenciais,
    });

    const hojeBRT = obterHojeBRT();
    await supabase
      .from("assinaturas_cobrancas_logs")
      .insert({
        portal_id: assinatura.portal_id,
        assinatura_id: assinatura.id,
        colunista_id: assinatura.colunista_id,
        etapa: "manual",
        data_referencia: situacao.proximoVencimento || hojeBRT,
        canal: resultado.provider === "nenhum" ? "whatsapp_manual" : resultado.provider,
        status: resultado.sucesso
          ? "enviado"
          : resultado.naoConfigurado
          ? "nao_configurado"
          : "falha",
        telefone: telefone || null,
        mensagem,
        link_renovacao: linkRenovacao,
        detalhe_erro: resultado.erro || null,
      })
      .then(() => undefined, () => undefined);

    return NextResponse.json({
      success: resultado.sucesso,
      enviadoViaApi: resultado.sucesso,
      naoConfigurado: resultado.naoConfigurado || false,
      provider: resultado.provider,
      erro: resultado.erro || null,
      whatsappWebUrl,
      linkRenovacao,
      mensagem,
    });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Erro ao cobrar colunista.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
