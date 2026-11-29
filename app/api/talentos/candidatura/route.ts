import { NextResponse } from "next/server";
import { revalidatePath, revalidateTag } from "next/cache";
import { getSupabaseAdmin } from "@/lib/supabase/admin";

export const maxDuration = 10;

function gerarSlug(texto: string): string {
  const base = texto
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 50);
  const randomSuffix = Math.random().toString(36).substring(2, 6);
  return `${base}-${randomSuffix}`;
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const {
      nome,
      email,
      titulo_profissional,
      whatsapp,
      categoria,
      segmentos,
      foto_url,
      foto_posicao_y,
      foto_capa_url,
      foto_capa_posicao_y,
      cidade_nome,
      estado,
      cidades_atendidas,
      bio_curta,
      bio_completa,
      seguidores_total,
      redes_sociais,
      servicos,
      videos,
    } = body;

    if (
      !nome?.trim() ||
      !email?.trim() ||
      !whatsapp?.trim() ||
      !titulo_profissional?.trim() ||
      !foto_url?.trim() ||
      !bio_curta?.trim()
    ) {
      return NextResponse.json(
        {
          error:
            "Por favor, preencha todos os campos obrigatórios (Nome, E-mail, WhatsApp, Título/Profissão, Foto de Perfil e Apresentação curta).",
        },
        { status: 400 }
      );
    }

    const slug = gerarSlug(nome);
    const adminSupabase = getSupabaseAdmin();

    const cepValor = (body.cep || redes_sociais?.cep || "")?.trim();
    const enderecoValor = (body.endereco || redes_sociais?.endereco || "")?.trim();
    const emailValor = email.trim().toLowerCase();
    const whatsappValor = whatsapp.trim();
    const numFotoPosY = Number(foto_posicao_y) >= 0 ? Number(foto_posicao_y) : 50;
    const numFotoCapaPosY = Number(foto_capa_posicao_y) >= 0 ? Number(foto_capa_posicao_y) : 50;

    const novoTalento: Record<string, any> = {
      nome: nome.trim(),
      slug,
      email: emailValor,
      titulo_profissional: titulo_profissional.trim(),
      whatsapp: whatsappValor,
      categoria: categoria || "influenciadores",
      segmentos: Array.isArray(segmentos) ? segmentos : [],
      foto_url: foto_url.trim(),
      foto_posicao_y: numFotoPosY,
      foto_capa_url: foto_capa_url ? foto_capa_url.trim() : null,
      foto_capa_posicao_y: numFotoCapaPosY,
      cidade_nome: cidade_nome?.trim() || "Uberlândia",
      estado: estado?.trim() || "MG",
      cidades_atendidas: cidades_atendidas?.trim() || "Nacional e Internacional",
      bio_curta: bio_curta.trim(),
      bio_completa: bio_completa?.trim() || null,
      seguidores_total: seguidores_total?.trim() || "+ 100 mil seguidores",
      redes_sociais: {
        ...(redes_sociais || {}),
        email: emailValor,
        whatsapp: whatsappValor,
        foto_posicao_y: numFotoPosY,
        foto_capa_posicao_y: numFotoCapaPosY,
        cep: cepValor || undefined,
        endereco: enderecoValor || undefined,
      },
      servicos: Array.isArray(servicos) ? servicos : [],
      modalidades: ["Presencial", "Online/Remoto"],
      videos: Array.isArray(videos) ? videos : [],
      galeria_fotos: [],
      programas_tv: [],
      verificado: false,
      destaque_home: false,
      ordem: 99,
      status: "pendente", // Aguarda aprovação da moderação
    };

    // Remove campos que nunca devem estar no insert direto de colunas
    delete novoTalento.cep;
    delete novoTalento.endereco;

    Object.keys(novoTalento).forEach((k) => {
      if (novoTalento[k] === undefined) delete novoTalento[k];
    });

    // Inserção resiliente com loop dinâmico contra variações do schema Postgres / cache PostgREST
    let data = null;
    let error = null;
    const payloadTentativa: Record<string, any> = { ...novoTalento };

    for (let tentativa = 0; tentativa < 6; tentativa++) {
      const res = await adminSupabase
        .from("talentos")
        .insert(payloadTentativa)
        .select()
        .single();

      data = res.data;
      error = res.error;

      if (!error) break;

      // Detecta erro específico de coluna inexistente no schema cache
      const match =
        error.message?.match(/Could not find the '([^']+)' column of 'talentos'/i) ||
        error.message?.match(/column "([^"]+)" of relation "talentos" does not exist/i);

      if (match && match[1]) {
        const colunaInvalida = match[1];
        delete payloadTentativa[colunaInvalida];
        continue;
      }

      // Códigos de erro Postgres / PostgREST para coluna desconhecida
      if (error.code === "PGRST204" || error.code === "42703") {
        if ("email" in payloadTentativa) {
          delete payloadTentativa.email;
          continue;
        }
        if ("whatsapp" in payloadTentativa) {
          delete payloadTentativa.whatsapp;
          continue;
        }
        if ("foto_posicao_y" in payloadTentativa) {
          delete payloadTentativa.foto_posicao_y;
          continue;
        }
        if ("foto_capa_posicao_y" in payloadTentativa) {
          delete payloadTentativa.foto_capa_posicao_y;
          continue;
        }
      }

      break;
    }

    if (error) {
      console.error("[Candidatura Talento] Erro ao cadastrar:", error);
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    try {
      revalidatePath("/talentos");
      revalidateTag("talentos");
    } catch {}

    return NextResponse.json({
      success: true,
      message: "Candidatura enviada com sucesso! Seu perfil está em análise curatorial.",
      data: {
        id: data?.id,
        nome: data?.nome,
        slug: data?.slug,
        status: data?.status,
      },
    });
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : "Erro interno ao submeter candidatura.";
    console.error("[Candidatura Talento] Exceção:", msg);
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
