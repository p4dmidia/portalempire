import { NextResponse } from "next/server";
import { z } from "zod";
import { revalidatePath } from "next/cache";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import {
  calcularSituacaoVencimento,
  DIAS_TOLERANCIA_SUSPENSAO,
} from "@/lib/colunista/cobranca-datas";
import { confirmarPagamentoManualAssinatura } from "@/lib/colunista/confirmar-pagamento-manual";

const ColunaUpdateSchema = z.object({
  nome: z.string().min(3).optional(),
  slug: z.string().min(3).optional(),
  cidade_id: z.string().uuid().nullable().optional(),
  dono_id: z.string().uuid("Colunista inválido").optional(),
  descricao: z.string().max(500).nullable().optional(),
  capa_url: z.string().url().nullable().optional(),
  dono_foto_url: z.string().url().nullable().optional(),
  aceita_anuncios: z.boolean().optional(),
  status: z.enum(["pendente", "ativa", "suspensa"]).optional(),
});

export async function GET(
  request: Request,
  props: { params: Promise<{ id: string }> }
) {
  try {
    const profile = await requireRole(["admin", "colunista", "editor"]);
    const { id } = await props.params;
    const supabase = await createClient();

    const { data: coluna, error } = await supabase
      .from("colunas")
      .select(`
        *,
        cidade:cidades(id, nome, slug, uf),
        dono:profiles(id, nome, email, foto_url, slug)
      `)
      .eq("id", id)
      .single();

    if (error) throw error;
    if (!coluna) {
      return NextResponse.json({ error: "Coluna não encontrada." }, { status: 404 });
    }

    // Se não for admin, só pode acessar a sua própria
    if (profile.role !== "admin" && coluna.dono_id !== profile.id) {
      return NextResponse.json({ error: "Acesso negado." }, { status: 403 });
    }

    return NextResponse.json({ success: true, data: coluna });
  } catch (error: unknown) {
    const mensagem = error instanceof Error ? error.message : "Erro ao buscar coluna.";
    return NextResponse.json({ error: mensagem }, { status: 400 });
  }
}

export async function PUT(
  request: Request,
  props: { params: Promise<{ id: string }> }
) {
  try {
    const profile = await requireRole(["admin", "colunista"]);
    const { id } = await props.params;
    const body = await request.json();
    const dadosValidados = ColunaUpdateSchema.parse(body);

    const supabase = await createClient();
    const supabaseAdmin = getSupabaseAdmin();

    // 1. Verificar propriedade da coluna (usando cliente autenticado com cookies do admin)
    let { data: colunaExistente } = await supabase
      .from("colunas")
      .select("id, dono_id, slug, status, cidade_id, cidade:cidades(slug)")
      .eq("id", id)
      .maybeSingle();

    if (!colunaExistente) {
      const resAdmin = await supabaseAdmin
        .from("colunas")
        .select("id, dono_id, slug, status, cidade_id, cidade:cidades(slug)")
        .eq("id", id)
        .maybeSingle();
      colunaExistente = resAdmin.data;
    }

    if (!colunaExistente) {
      return NextResponse.json({ error: "Coluna não encontrada." }, { status: 404 });
    }

    if (profile.role !== "admin" && colunaExistente.dono_id !== profile.id) {
      return NextResponse.json({ error: "Acesso negado." }, { status: 403 });
    }

    const updates: Record<string, unknown> = {};
    if (dadosValidados.nome !== undefined) updates.nome = dadosValidados.nome;
    if (dadosValidados.slug !== undefined) updates.slug = dadosValidados.slug;
    if (dadosValidados.cidade_id !== undefined) {
      // Bloqueia alteração de cidade por colunista que já possui cidade licenciada
      if (
        profile.role !== "admin" &&
        colunaExistente.cidade_id &&
        dadosValidados.cidade_id !== colunaExistente.cidade_id
      ) {
        return NextResponse.json(
          {
            error:
              "A cidade da sua coluna está vinculada à sua licença oficial. Somente a administração do portal pode transferir a sua localidade.",
          },
          { status: 403 }
        );
      }
      updates.cidade_id = dadosValidados.cidade_id;
    }
    if (dadosValidados.descricao !== undefined) updates.descricao = dadosValidados.descricao;
    if (dadosValidados.capa_url !== undefined) updates.capa_url = dadosValidados.capa_url;
    if (dadosValidados.aceita_anuncios !== undefined) updates.aceita_anuncios = dadosValidados.aceita_anuncios;

    // Apenas admin pode alterar status ou responsável (dono_id) diretamente
    if (profile.role === "admin" && dadosValidados.status !== undefined) {
      updates.status = dadosValidados.status;
    }
    if (profile.role === "admin" && dadosValidados.dono_id !== undefined) {
      updates.dono_id = dadosValidados.dono_id;
    }

    const donoAlvoId =
      profile.role === "admin" && dadosValidados.dono_id
        ? dadosValidados.dono_id
        : colunaExistente.dono_id;

    // Atualizar foto de perfil do colunista (profiles.foto_url) quando enviada pelo admin ou dono
    let donoFotoAtualizada = false;
    if (
      dadosValidados.dono_foto_url !== undefined &&
      donoAlvoId &&
      (profile.role === "admin" || donoAlvoId === profile.id)
    ) {
      const { error: errFoto } = await supabaseAdmin
        .from("profiles")
        .update({ foto_url: dadosValidados.dono_foto_url || null })
        .eq("id", donoAlvoId);

      if (errFoto) {
        return NextResponse.json(
          { error: `Erro ao atualizar foto de perfil do colunista: ${errFoto.message}` },
          { status: 400 }
        );
      }
      donoFotoAtualizada = true;
    }

    const hasColunaUpdates = Object.keys(updates).length > 0;
    let { data: colunaAtualizada, error: updateError } = hasColunaUpdates
      ? await supabase
          .from("colunas")
          .update(updates)
          .eq("id", id)
          .select(`
            *,
            cidade:cidades(id, nome, slug, uf),
            dono:profiles(id, nome, email, foto_url, slug)
          `)
          .maybeSingle()
      : await supabase
          .from("colunas")
          .select(`
            *,
            cidade:cidades(id, nome, slug, uf),
            dono:profiles(id, nome, email, foto_url, slug)
          `)
          .eq("id", id)
          .maybeSingle();

    if (updateError || !colunaAtualizada) {
      const resAdminUp = hasColunaUpdates
        ? await supabaseAdmin
            .from("colunas")
            .update(updates)
            .eq("id", id)
            .select(`
              *,
              cidade:cidades(id, nome, slug, uf),
              dono:profiles(id, nome, email, foto_url, slug)
            `)
            .maybeSingle()
        : await supabaseAdmin
            .from("colunas")
            .select(`
              *,
              cidade:cidades(id, nome, slug, uf),
              dono:profiles(id, nome, email, foto_url, slug)
            `)
            .eq("id", id)
            .maybeSingle();
      if (resAdminUp.data) {
        colunaAtualizada = resAdminUp.data;
        updateError = null;
      }
    }

    if (updateError) {
      if (updateError.code === "23505") {
        return NextResponse.json(
          { error: "Já existe uma coluna com este slug no portal." },
          { status: 409 }
        );
      }
      throw updateError;
    }

    // Se admin mudou coluna de "suspensa" -> "ativa" e a assinatura está vencida/atrasada, regulariza +30d para evitar novo bloqueio
    if (
      profile.role === "admin" &&
      colunaExistente.status === "suspensa" &&
      dadosValidados.status === "ativa" &&
      colunaExistente.dono_id
    ) {
      const { data: assinatura } = await supabaseAdmin
        .from("assinaturas_colunistas")
        .select("id, status, proximo_vencimento")
        .eq("colunista_id", colunaExistente.dono_id)
        .maybeSingle();

      if (assinatura) {
        const sit = calcularSituacaoVencimento(assinatura.proximo_vencimento);
        if (
          assinatura.status === "atrasada" ||
          assinatura.status === "pendente" ||
          sit.diasAtraso >= DIAS_TOLERANCIA_SUSPENSAO
        ) {
          await confirmarPagamentoManualAssinatura({
            colunistaId: colunaExistente.dono_id,
            assinaturaId: assinatura.id,
            adminId: profile.id,
            origem: "admin_colunas_editar",
          });
        }
      }
    }

    // Revalidar cache
    try {
      revalidatePath("/");
      revalidatePath("/colunas");
      revalidatePath(`/coluna/${colunaExistente.slug}`);
      if (colunaAtualizada && colunaAtualizada.slug !== colunaExistente.slug) {
        revalidatePath(`/coluna/${colunaAtualizada.slug}`);
      }
      if (donoFotoAtualizada) {
        const donoObj = Array.isArray(colunaAtualizada?.dono)
          ? colunaAtualizada.dono[0]
          : (colunaAtualizada?.dono as { slug?: string } | null);
        if (donoObj?.slug) {
          revalidatePath(`/autor/${donoObj.slug}`);
        }
      }
      const cidSlug = Array.isArray(colunaAtualizada?.cidade)
        ? colunaAtualizada.cidade[0]?.slug
        : (colunaAtualizada?.cidade as { slug?: string } | null)?.slug;
      if (cidSlug) {
        revalidatePath(`/cidade/${cidSlug}`);
      }
    } catch {
      // Ignore cache in dev
    }

    return NextResponse.json({ success: true, data: colunaAtualizada });
  } catch (error: unknown) {
    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { error: error.errors[0]?.message || "Dados inválidos." },
        { status: 400 }
      );
    }
    const mensagem = error instanceof Error ? error.message : "Erro ao atualizar coluna.";
    return NextResponse.json({ error: mensagem }, { status: 400 });
  }
}

export async function DELETE(
  request: Request,
  props: { params: Promise<{ id: string }> }
) {
  try {
    const profile = await requireRole(["admin", "colunista"]);
    const { id } = await props.params;

    const supabase = await createClient();
    const supabaseAdmin = getSupabaseAdmin();

    // 1. Buscar a coluna usando o cliente autenticado do usuário (onde o RLS valida admin/dono)
    let { data: coluna } = await supabase
      .from("colunas")
      .select("id, dono_id, slug, status, cidade:cidades(slug)")
      .eq("id", id)
      .maybeSingle();

    if (!coluna) {
      const resAdmin = await supabaseAdmin
        .from("colunas")
        .select("id, dono_id, slug, status, cidade:cidades(slug)")
        .eq("id", id)
        .maybeSingle();
      coluna = resAdmin.data;
    }

    if (!coluna) {
      return NextResponse.json({ error: "Coluna não encontrada." }, { status: 404 });
    }

    if (profile.role !== "admin" && coluna.dono_id !== profile.id) {
      return NextResponse.json({ error: "Acesso negado." }, { status: 403 });
    }

    // 2. Exclui usando o cliente autenticado (com fallback para admin)
    let { error: deleteError } = await supabase
      .from("colunas")
      .delete()
      .eq("id", id);

    if (deleteError) {
      const resDel = await supabaseAdmin
        .from("colunas")
        .delete()
        .eq("id", id);
      deleteError = resDel.error;
    }

    if (deleteError) throw deleteError;

    try {
      revalidatePath("/");
      revalidatePath("/colunas");
      revalidatePath(`/coluna/${coluna.slug}`);
      const cidSlug = Array.isArray(coluna.cidade)
        ? coluna.cidade[0]?.slug
        : (coluna.cidade as { slug?: string } | null)?.slug;
      if (cidSlug) {
        revalidatePath(`/cidade/${cidSlug}`);
      }
    } catch {
      // Ignore cache in dev
    }

    return NextResponse.json({ success: true, message: "Coluna excluída com sucesso." });
  } catch (error: unknown) {
    const mensagem = error instanceof Error ? error.message : "Erro ao excluir coluna.";
    return NextResponse.json({ error: mensagem }, { status: 400 });
  }
}
