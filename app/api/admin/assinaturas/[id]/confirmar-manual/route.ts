import { NextRequest, NextResponse } from "next/server";
import { requireRole } from "@/lib/auth";
import { confirmarPagamentoManualAssinatura } from "@/lib/colunista/confirmar-pagamento-manual";

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const adminProfile = await requireRole(["admin"]);
    const { id: assinaturaId } = await params;
    const body = await request.json().catch(() => ({}));

    const resultado = await confirmarPagamentoManualAssinatura({
      assinaturaId,
      adminId: adminProfile.id,
      formaPagamento:
        typeof body?.formaPagamento === "string" ? body.formaPagamento : "manual",
      comprovante:
        typeof body?.comprovante === "string" ? body.comprovante : null,
      origem: "admin_financeiro_manual",
    });

    return NextResponse.json({
      success: true,
      ...resultado,
      message: "Pagamento confirmado manualmente! Colunista e coluna desbloqueados por +30 dias.",
    });
  } catch (error: unknown) {
    const message =
      error instanceof Error ? error.message : "Erro ao confirmar pagamento manual.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
