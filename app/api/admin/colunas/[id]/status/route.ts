import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import {
  calcularSituacaoVencimento,
  DIAS_TOLERANCIA_SUSPENSAO,
} from "@/lib/colunista/cobranca-datas";
import { confirmarPagamentoManualAssinatura } from "@/lib/colunista/confirmar-pagamento-manual";

export async function PATCH(
  request: Request,
  props: { params: Promise<{ id: string }> }
) {
  try {
    const adminProfile = await requireRole(["admin"]);
    const { id } = await props.params;
    const body = await request.json();
    const { status, renovarAssinatura } = body as {
      status: string;
      renovarAssinatura?: boolean;
    };

    if (!["ativa", "pendente", "suspensa"].includes(status)) {
      return NextResponse.json({ error: "Status inválido." }, { status: 400 });
    }

    const supabase = await createClient();
    const supabaseAdmin = getSupabaseAdmin();

    const { data: colunaAntes } = await supabaseAdmin
      .from("colunas")
      .select("id, status, dono_id")
      .eq("id", id)
      .maybeSingle();

    let { data: coluna, error } = await supabase
      .from("colunas")
      .update({ status })
      .eq("id", id)
      .select("*, cidade:cidades(slug)")
      .maybeSingle();

    if (error || !coluna) {
      const resAdmin = await supabaseAdmin
        .from("colunas")
        .update({ status })
        .eq("id", id)
        .select("*, cidade:cidades(slug)")
        .maybeSingle();
      if (resAdmin.data) {
        coluna = resAdmin.data;
        error = null;
      }
    }

    if (error || !coluna) throw error || new Error("Coluna não encontrada.");

    // Se o admin reativou uma coluna que estava suspensa (ou pediu explicitamente renovarAssinatura),
    // verifica se a assinatura do dono está vencida/atrasada para desbloquear também a publicação e +30 dias
    let assinaturaRenovada = false;
    let proximoVencimento: string | null = null;
    if (
      status === "ativa" &&
      renovarAssinatura !== false &&
      coluna.dono_id &&
      (colunaAntes?.status === "suspensa" || renovarAssinatura === true)
    ) {
      const { data: assinatura } = await supabaseAdmin
        .from("assinaturas_colunistas")
        .select("id, status, proximo_vencimento")
        .eq("colunista_id", coluna.dono_id)
        .maybeSingle();

      if (assinatura) {
        const sit = calcularSituacaoVencimento(assinatura.proximo_vencimento);
        const precisaRenovar =
          assinatura.status === "atrasada" ||
          assinatura.status === "pendente" ||
          sit.diasAtraso >= DIAS_TOLERANCIA_SUSPENSAO;

        if (precisaRenovar) {
          const resRenovacao = await confirmarPagamentoManualAssinatura({
            colunistaId: coluna.dono_id,
            assinaturaId: assinatura.id,
            adminId: adminProfile.id,
            origem: "admin_colunas_reativar",
          });
          assinaturaRenovada = true;
          proximoVencimento = resRenovacao.proximoVencimento;
        }
      }
    }

    try {
      revalidatePath("/");
      revalidatePath("/colunas");
      revalidatePath(`/coluna/${coluna.slug}`);
      revalidatePath("/painel/colunista/dashboard");
      revalidatePath("/painel/colunista/artigos/novo");
      const cidSlug = Array.isArray(coluna.cidade)
        ? coluna.cidade[0]?.slug
        : (coluna.cidade as { slug?: string } | null)?.slug;
      if (cidSlug) {
        revalidatePath(`/cidade/${cidSlug}`);
      }
    } catch {
      // Ignore cache in dev
    }

    return NextResponse.json({
      success: true,
      data: coluna,
      assinaturaRenovada,
      proximoVencimento,
      message: assinaturaRenovada
        ? `Coluna reativada e assinatura renovada por +30 dias (próx. vencimento: ${proximoVencimento}).`
        : `Status da coluna alterado para "${status}".`,
    });
  } catch (error: unknown) {
    const mensagem = error instanceof Error ? error.message : "Erro ao alterar status da coluna.";
    return NextResponse.json({ error: mensagem }, { status: 400 });
  }
}
