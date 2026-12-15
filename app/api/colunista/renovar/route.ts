import { NextRequest, NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import { validarTokenRenovacaoColunista } from "@/lib/colunista/cobranca-token";
import { calcularSituacaoVencimento } from "@/lib/colunista/cobranca-datas";
import {
  criarPagamentoPixMP,
  criarPreferenciaMensalidadeMP,
} from "@/lib/mercadopago/client";

async function carregarDadosColunista(colunistaId: string) {
  const supabase = getSupabaseAdmin();

  const [{ data: profile }, { data: assinatura }, { data: coluna }, { data: configValor }] =
    await Promise.all([
      supabase
        .from("profiles")
        .select("id, nome, email, telefone, cpf_cnpj, status")
        .eq("id", colunistaId)
        .maybeSingle(),
      supabase
        .from("assinaturas_colunistas")
        .select("id, status, valor_mensal, proximo_vencimento, ultimo_pagamento, forma_pagamento")
        .eq("colunista_id", colunistaId)
        .maybeSingle(),
      supabase
        .from("colunas")
        .select("id, nome, slug, status")
        .eq("dono_id", colunistaId)
        .limit(1)
        .maybeSingle(),
      supabase
        .from("configuracoes")
        .select("valor")
        .eq("chave", "colunista_mensalidade_valor")
        .maybeSingle(),
    ]);

  const configBruto = Number(configValor?.valor ?? 250);
  const valorPadrao = !configBruto || configBruto === 97 ? 250 : configBruto;
  const valorAssinatura = Number(assinatura?.valor_mensal ?? 0);
  const valorMensalidade =
    valorAssinatura > 0 && valorAssinatura !== 97 ? valorAssinatura : valorPadrao;

  const situacao = calcularSituacaoVencimento(assinatura?.proximo_vencimento);

  return {
    supabase,
    profile,
    assinatura,
    coluna,
    valorMensalidade,
    situacao,
  };
}

export async function GET(request: NextRequest) {
  try {
    const token = request.nextUrl.searchParams.get("token") || "";
    const validacao = validarTokenRenovacaoColunista(token);

    if (!validacao.valido || !validacao.colunistaId) {
      return NextResponse.json(
        { error: validacao.error || "Link de renovação inválido." },
        { status: 400 }
      );
    }

    const { profile, assinatura, coluna, valorMensalidade, situacao } =
      await carregarDadosColunista(validacao.colunistaId);

    if (!profile) {
      return NextResponse.json(
        { error: "Colunista não encontrado." },
        { status: 404 }
      );
    }

    return NextResponse.json({
      colunista: {
        id: profile.id,
        nome: profile.nome,
        email: profile.email,
        temCpfCnpj: Boolean(profile.cpf_cnpj),
        status: profile.status,
      },
      coluna: coluna || null,
      assinatura: assinatura || null,
      valorMensalidade,
      situacao,
    });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Erro ao carregar renovação.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const token = String(body.token || "");
    const metodo = body.metodo === "cartao" ? "cartao" : "pix";
    const cpfCnpjInput = typeof body.cpfCnpj === "string" ? body.cpfCnpj.trim() : "";

    const validacao = validarTokenRenovacaoColunista(token);
    if (!validacao.valido || !validacao.colunistaId) {
      return NextResponse.json(
        { error: validacao.error || "Link de renovação inválido ou expirado." },
        { status: 400 }
      );
    }

    const { supabase, profile, coluna, valorMensalidade } =
      await carregarDadosColunista(validacao.colunistaId);

    if (!profile) {
      return NextResponse.json(
        { error: "Cadastro de colunista não encontrado." },
        { status: 404 }
      );
    }

    const cpfCnpjFinal = cpfCnpjInput || profile.cpf_cnpj || "";
    if (cpfCnpjInput && !profile.cpf_cnpj) {
      await supabase
        .from("profiles")
        .update({ cpf_cnpj: cpfCnpjInput })
        .eq("id", profile.id);
    }

    const titulo = coluna?.nome
      ? `Renovação Mensalidade - Coluna ${coluna.nome}`
      : `Renovação Mensalidade Colunista - Empire Cidades`;

    if (metodo === "pix") {
      const pixPayment = await criarPagamentoPixMP({
        titulo,
        preco: valorMensalidade,
        colunistaId: profile.id,
        email: profile.email || "colunista@empirecidades.com.br",
        nome: profile.nome || "Colunista Empire",
        cpfCnpj: cpfCnpjFinal || undefined,
        metadata: {
          origem: "renovacao_whatsapp",
          coluna_id: coluna?.id || null,
          nome_coluna: coluna?.nome || null,
          telefone: profile.telefone || null,
        },
      });

      const txData = pixPayment.point_of_interaction?.transaction_data;
      if (!txData?.qr_code) {
        return NextResponse.json(
          { error: "O Mercado Pago não retornou o código PIX. Tente pagar com Cartão ou aguarde alguns instantes." },
          { status: 502 }
        );
      }

      return NextResponse.json({
        metodo: "pix",
        paymentId: String(pixPayment.id),
        status: pixPayment.status,
        valor: valorMensalidade,
        colunistaId: profile.id,
        pix: {
          qrCode: txData.qr_code,
          qrCodeBase64: txData.qr_code_base64 || null,
          ticketUrl: txData.ticket_url || null,
        },
      });
    }

    const preferencia = await criarPreferenciaMensalidadeMP({
      titulo,
      preco: valorMensalidade,
      colunistaId: profile.id,
      email: profile.email || "colunista@empirecidades.com.br",
      nome: profile.nome || "Colunista Empire",
      cpfCnpj: cpfCnpjFinal || undefined,
      telefone: profile.telefone || undefined,
      returnPath: `/renovar-assinatura?token=${encodeURIComponent(token)}`,
      metadata: {
        origem: "renovacao_whatsapp",
        coluna_id: coluna?.id || null,
        nome_coluna: coluna?.nome || null,
      },
    });

    return NextResponse.json({
      metodo: "cartao",
      preferenceId: preferencia.id,
      initPoint: preferencia.init_point || preferencia.sandbox_init_point,
      valor: valorMensalidade,
    });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Erro ao gerar pagamento.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
