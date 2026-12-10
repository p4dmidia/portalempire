import { NextRequest, NextResponse } from "next/server";
import { revalidatePath, revalidateTag } from "next/cache";
import { createAdminClient } from "@/lib/supabase/admin";
import { desativarDestaquesExpirados } from "@/lib/portal/destaques-storage";
import { getRuntimeEnv } from "@/lib/cloudflare/env";

export const maxDuration = 60;

export async function POST(request: NextRequest) {
  try {
    const cronSecret = getRuntimeEnv("CRON_SECRET");
    const authHeader = request.headers.get("authorization");

    if (!cronSecret || authHeader !== `Bearer ${cronSecret}`) {
      return NextResponse.json(
        { error: "Não autorizado: token CRON_SECRET inválido ou ausente." },
        { status: 401 }
      );
    }

    const supabaseAdmin = createAdminClient();
    const nowIso = new Date().toISOString();

    // 1. Buscar matérias agendadas cuja data já chegou
    const { data: agendadas, error: fetchError } = await supabaseAdmin
      .from("materias")
      .select("id, slug, coluna_id, coluna:colunas(slug)")
      .eq("status", "agendado")
      .lte("publicado_em", nowIso);

    if (fetchError) {
      return NextResponse.json({ error: fetchError.message }, { status: 500 });
    }

    let publicadasCount = 0;

    if (agendadas && agendadas.length > 0) {
      const ids = agendadas.map((m) => m.id);

      // 2. Atualizar status para 'publicado'
      const { error: updateError } = await supabaseAdmin
        .from("materias")
        .update({ status: "publicado" })
        .in("id", ids);

      if (updateError) {
        return NextResponse.json({ error: updateError.message }, { status: 500 });
      }

      publicadasCount = agendadas.length;

      // Revalidar páginas das matérias publicadas
      agendadas.forEach((m) => {
        revalidatePath(`/materia/${m.slug}`);
        const colSlug = (m as any).coluna?.slug;
        if (colSlug) {
          revalidatePath(`/coluna/${colSlug}`);
        }
      });
    }

    // 3. Desativar destaques cujo prazo expirou (4h, 6h, 24h, etc)
    const destaquesExpiradosDesativados = await desativarDestaquesExpirados();

    // 4. Revalidar cache da Home se houve matérias publicadas ou destaques desativados
    if (publicadasCount > 0 || destaquesExpiradosDesativados > 0) {
      try {
        revalidatePath("/");
        try {
          revalidateTag("materias");
        } catch {}
      } catch (e) {
        console.error("[publicar-agendadas] Falha ao revalidar cache:", e);
      }
    }

    return NextResponse.json({
      success: true,
      message: `${publicadasCount} matérias agendadas publicadas e ${destaquesExpiradosDesativados} destaques expirados desativados.`,
      publicadas: publicadasCount,
      destaques_expirados_desativados: destaquesExpiradosDesativados,
    });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Erro desconhecido";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function GET(request: NextRequest) {
  return POST(request);
}
