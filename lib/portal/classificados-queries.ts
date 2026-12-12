import { getSupabaseAdmin } from "@/lib/supabase/admin";
export * from "./classificados-types";
import type { ClassificadoData } from "./classificados-types";
export { CLASSIFICADOS_DEMO } from "./classificados-demo";
import { obterClassificadosLocais } from "./classificados-storage";

export interface FiltrosClassificados {
  tipo?: string;
  categoria?: string;
  cidadeSlug?: string;
  cidadeNome?: string;
  busca?: string;
  destaqueHome?: boolean;
  destaqueClassificados?: boolean;
  pagina?: string;
  limit?: number;
  offset?: number;
}

const CAMPOS_LISTAGEM_CLASSIFICADOS = [
  "id",
  "titulo",
  "slug",
  "descricao",
  "tipo",
  "categoria",
  "preco",
  "preco_sob_consulta",
  "imagem_principal",
  "galeria_fotos",
  "cidade_id",
  "cidade_nome",
  "bairro",
  "uf",
  "contato_nome",
  "contato_whatsapp",
  "destaque_home",
  "destaque_classificados",
  "paginas_exibicao",
  "status",
  "visualizacoes",
  "created_at",
].join(",");

/**
 * Normaliza cada item da listagem:
 * - Substitui imagens base64 embutidas (data:image/...) por URLs leves (/api/classificados/imagem/:id)
 * - Trunca descrições muito longas para manter o HTML leve
 */
function normalizarParaListagem(item: ClassificadoData): ClassificadoData {
  const imagemPrincipal =
    item.imagem_principal && item.imagem_principal.startsWith("data:image/")
      ? `/api/classificados/imagem/${item.id}`
      : item.imagem_principal;

  const galeriaFotos = Array.isArray(item.galeria_fotos)
    ? item.galeria_fotos.slice(0, 6).map((foto, idx) =>
        typeof foto === "string" && foto.startsWith("data:image/")
          ? `/api/classificados/imagem/${item.id}?foto=${idx}`
          : foto
      )
    : [];

  return {
    id: item.id,
    titulo: item.titulo,
    slug: item.slug,
    descricao:
      item.descricao && item.descricao.length > 450
        ? `${item.descricao.slice(0, 447)}...`
        : item.descricao || "",
    tipo: item.tipo,
    categoria: item.categoria,
    preco: item.preco,
    preco_sob_consulta: item.preco_sob_consulta,
    imagem_principal: imagemPrincipal,
    galeria_fotos: galeriaFotos,
    cidade_id: item.cidade_id,
    cidade_nome: item.cidade_nome,
    bairro: item.bairro,
    uf: item.uf,
    contato_nome: item.contato_nome,
    contato_whatsapp: item.contato_whatsapp,
    destaque_home: item.destaque_home,
    destaque_classificados: item.destaque_classificados,
    paginas_exibicao: Array.isArray(item.paginas_exibicao) ? item.paginas_exibicao : [],
    status: item.status,
    visualizacoes: item.visualizacoes || 0,
    created_at: item.created_at,
  };
}

function normalizarTextoCidade(valor: string): string {
  return valor
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/-/g, " ")
    .trim();
}

function correspondeCidade(item: ClassificadoData, cidadeFiltro: string): boolean {
  const alvo = normalizarTextoCidade(cidadeFiltro);
  if (!alvo || alvo === "todas" || alvo === "todos") return true;

  const cNome = normalizarTextoCidade(item.cidade_nome || "");
  const cBairro = normalizarTextoCidade(item.bairro || "");

  if (alvo.includes("alphaville")) {
    return (
      cNome.includes("alphaville") ||
      cNome.includes("barueri") ||
      cNome.includes("santana de parnaiba") ||
      cBairro.includes("alphaville") ||
      cBairro.includes("tambore")
    );
  }

  return cNome.includes(alvo) || cBairro.includes(alvo);
}

/**
 * Busca classificados ativos no banco de dados (com limite, campos enxutos e imagens por URL)
 * com fallback nos dados locais.
 */
export async function getClassificados(filtros: FiltrosClassificados = {}): Promise<ClassificadoData[]> {
  const limit = filtros.limit ?? 24;
  const offset = filtros.offset ?? 0;
  const filtroCidade = filtros.cidadeNome || filtros.cidadeSlug || "";

  try {
    const supabase = getSupabaseAdmin();
    let query = supabase
      .from("classificados")
      .select(CAMPOS_LISTAGEM_CLASSIFICADOS)
      .eq("status", "ativo")
      .order("created_at", { ascending: false });

    if (filtros.tipo && filtros.tipo !== "todos") {
      query = query.eq("tipo", filtros.tipo);
    }

    if (filtros.categoria && filtros.categoria !== "todos") {
      query = query.eq("categoria", filtros.categoria);
    }

    if (filtroCidade && filtroCidade.toLowerCase() !== "todas") {
      const termoCidade = filtroCidade.replace(/-/g, " ").trim();
      if (termoCidade.toLowerCase().includes("alphaville")) {
        query = query.or(
          "cidade_nome.ilike.%alphaville%,cidade_nome.ilike.%barueri%,bairro.ilike.%alphaville%,bairro.ilike.%tambor%"
        );
      } else {
        query = query.or(`cidade_nome.ilike.%${termoCidade}%,bairro.ilike.%${termoCidade}%`);
      }
    }

    if (filtros.destaqueClassificados) {
      query = query.eq("destaque_classificados", true);
    }

    if (filtros.pagina && filtros.pagina !== "todas") {
      query = query.or(`paginas_exibicao.cs.{${filtros.pagina}},paginas_exibicao.cs.{todas}`);
    }

    if (filtros.destaqueHome) {
      query = query.or(`destaque_home.eq.true,paginas_exibicao.cs.{home},paginas_exibicao.cs.{todas}`);
    }

    if (filtros.busca && filtros.busca.trim()) {
      const termo = filtros.busca.trim().replace(/[,()%]/g, " ");
      query = query.or(`titulo.ilike.%${termo}%,descricao.ilike.%${termo}%,cidade_nome.ilike.%${termo}%`);
    }

    if (offset > 0) {
      query = query.range(offset, offset + limit - 1);
    } else if (limit > 0) {
      query = query.limit(limit);
    }

    const { data, error } = await query;

    if (!error && data && data.length > 0) {
      return (data as unknown as ClassificadoData[]).map(normalizarParaListagem);
    }

    // Se houve filtro de cidade e o banco já possui classificados ativos (de outras cidades), retorna []
    if (!error && filtroCidade) {
      const { count } = await supabase
        .from("classificados")
        .select("id", { count: "exact", head: true })
        .eq("status", "ativo");
      if ((count || 0) > 0) {
        return [];
      }
    }

    if (error) {
      console.warn("[Portal Empire] Erro ao consultar classificados do banco:", error.message);
    }
  } catch (err) {
    console.warn("[Portal Empire] Classificados do banco inacessíveis, utilizando catálogo dinâmico:", err);
  }

  // Fallback local
  let itens = obterClassificadosLocais().sort(
    (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
  );

  if (filtros.tipo && filtros.tipo !== "todos") {
    itens = itens.filter((i) => i.tipo === filtros.tipo);
  }

  if (filtros.categoria && filtros.categoria !== "todos") {
    itens = itens.filter((i) => i.categoria === filtros.categoria);
  }

  if (filtroCidade && filtroCidade.toLowerCase() !== "todas") {
    itens = itens.filter((i) => correspondeCidade(i, filtroCidade));
  }

  if (filtros.destaqueHome) {
    itens = itens.filter(
      (i) => i.destaque_home || i.paginas_exibicao.includes("home") || i.paginas_exibicao.includes("todas")
    );
  }

  if (filtros.destaqueClassificados) {
    itens = itens.filter((i) => i.destaque_classificados);
  }

  if (filtros.pagina && filtros.pagina !== "todas") {
    itens = itens.filter(
      (i) => i.paginas_exibicao.includes(filtros.pagina!) || i.paginas_exibicao.includes("todas")
    );
  }

  if (filtros.busca && filtros.busca.trim()) {
    const b = filtros.busca.toLowerCase().trim();
    itens = itens.filter(
      (i) =>
        i.titulo.toLowerCase().includes(b) ||
        i.descricao.toLowerCase().includes(b) ||
        (i.cidade_nome && i.cidade_nome.toLowerCase().includes(b))
    );
  }

  return itens.slice(offset, offset + limit).map(normalizarParaListagem);
}

/**
 * Busca anúncios de classificados para destaque na Home do portal
 */
export async function getClassificadosDestaqueHome(limit = 8): Promise<ClassificadoData[]> {
  return getClassificados({ destaqueHome: true, limit });
}

/**
 * Busca anúncios para serem exibidos em uma página específica do portal
 */
export async function getClassificadosPorPagina(pagina: string, limit = 4): Promise<ClassificadoData[]> {
  return getClassificados({ pagina, limit });
}

/**
 * Busca um único classificado pelo slug
 */
export async function getClassificadoBySlug(slug: string): Promise<ClassificadoData | null> {
  try {
    const supabase = getSupabaseAdmin();
    const { data, error } = await supabase
      .from("classificados")
      .select(CAMPOS_LISTAGEM_CLASSIFICADOS)
      .eq("slug", slug)
      .maybeSingle();

    if (!error && data) return normalizarParaListagem(data as unknown as ClassificadoData);
  } catch (err) {
    console.warn(`[Portal Empire] Erro ao buscar classificado ${slug}:`, err);
  }

  const local = obterClassificadosLocais().find((c) => c.slug === slug);
  return local ? normalizarParaListagem(local) : null;
}
