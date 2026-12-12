import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getCidades, getMaterias, getColunasAtivas, getPortalData } from "@/lib/portal/queries";
import { getClassificados } from "@/lib/portal/classificados-queries";
import { getClimaPorSlug } from "@/lib/portal/clima";
import { CardMateria } from "@/components/portal/CardMateria";
import { ColunistasCarrossel } from "@/components/portal/ColunistasCarrossel";
import { SidebarMaisLidas } from "@/components/portal/SidebarMaisLidas";
import { AdSlot } from "@/components/portal/AdSlot";
import { ClassificadosFaixaSection } from "@/components/portal/ClassificadosFaixaSection";
import { TotensCidadeSection } from "@/components/portal/totens/TotensCidadeSection";
import { TalentosCidadeSection } from "@/components/portal/talentos/TalentosCidadeSection";
import { getTotens } from "@/lib/totens/queries";
import { getTalentos } from "@/lib/talentos/queries";
import { MapPin, Thermometer, Tv, Star, Tag, Newspaper } from "lucide-react";

export const dynamic = "force-dynamic";

interface CidadePageProps {
  params: Promise<{ slug: string }>;
}

export async function generateMetadata({
  params,
}: CidadePageProps): Promise<Metadata> {
  const { slug } = await params;
  const [cidades, portal] = await Promise.all([
    getCidades(),
    getPortalData(),
  ]);

  const cidade = cidades.find((c) => c.slug === slug);
  if (!cidade) return { title: "Cidade Não Encontrada" };

  return {
    title: `Notícias de ${cidade.nome} - ${cidade.uf} | ${portal?.nome || "Portal Empire"}`,
    description: `Últimas notícias, política, colunistas, trânsito e cobertura completa em ${cidade.nome} e região.`,
  };
}

export default async function CidadeDetalhePage({ params }: CidadePageProps) {
  const { slug } = await params;
  const cidades = await getCidades();
  const cidade = cidades.find((c) => c.slug === slug);

  if (!cidade) {
    notFound();
  }

  const [
    materiasRaw,
    colunas,
    maisLidasRaw,
    clima,
    todosClassificados,
    todosTotens,
    todosTalentos,
  ] = await Promise.all([
    getMaterias({ cidadeSlug: slug, limit: 12 }),
    getColunasAtivas(slug),
    getMaterias({ cidadeSlug: slug, ordenarPor: "visualizacoes", limit: 5 }),
    getClimaPorSlug(slug),
    getClassificados(),
    getTotens(),
    getTalentos(),
  ]);

  // Garante identificação e badge local correto da cidade ({cidade.nome} - {cidade.uf})
  const materias = materiasRaw.map((m) => ({
    ...m,
    cidade: {
      id: cidade.id,
      nome: cidade.nome,
      slug: cidade.slug,
      uf: cidade.uf,
    },
  }));

  const maisLidas = maisLidasRaw.map((m) => ({
    ...m,
    cidade: {
      id: cidade.id,
      nome: cidade.nome,
      slug: cidade.slug,
      uf: cidade.uf,
    },
    // Se a matéria não tiver categoria específica além de genérica, destaca o nome da cidade
    categoria: {
      id: m.categoria?.id || "cat-cidade",
      nome: m.categoria?.slug === "cidades" || !m.categoria ? cidade.nome : m.categoria.nome,
      slug: m.categoria?.slug || "cidades",
      cor: m.categoria?.cor || "#c8102e",
    },
  }));

  // FILTRO ESTRITO DE ANÚNCIOS: Exibe APENAS classificados cadastrados para esta cidade
  const nomeCidadeLower = cidade.nome.toLowerCase().trim();
  const slugCidade = cidade.slug.toLowerCase().trim();
  const ufCidade = (cidade.uf || "").toUpperCase().trim();

  // FILTRO ESTRITO DE COLUNISTAS: Exibe APENAS colunistas associados à cidade selecionada
  const colunasCidade = colunas.filter((col) => {
    if (!col.cidade && !col.cidade_id) return false;
    if (col.cidade?.uf && ufCidade && col.cidade.uf.toUpperCase().trim() !== ufCidade) {
      return false;
    }
    return (
      (col.cidade?.slug && col.cidade.slug.toLowerCase().trim() === slugCidade) ||
      (col.cidade?.nome && col.cidade.nome.toLowerCase().trim() === nomeCidadeLower) ||
      col.cidade_id === cidade.id
    );
  });

  const classificadosCidade = todosClassificados.filter((c) => {
    const cNome = (c.cidade_nome || "").toLowerCase().trim();
    const cBairro = (c.bairro || "").toLowerCase().trim();
    const cUf = (c.uf || "").toUpperCase().trim();
    const cId = c.cidade_id;

    // Se tiver UF e for de OUTRO estado, descarta imediatamente (evita MG em SP ou vice-versa)
    if (cUf && ufCidade && cUf !== ufCidade) {
      return false;
    }

    // Match exato de cidade_id
    if (cId && cId === cidade.id) return true;

    // Regra específica de Alphaville (bairros e condomínios de Alphaville/Tamboré em Barueri/Santana de Parnaíba)
    if (slugCidade === "alphaville") {
      const texto = `${c.titulo} ${c.descricao} ${cNome} ${cBairro}`.toLowerCase();
      return (
        texto.includes("alphaville") ||
        texto.includes("tambore") ||
        texto.includes("tamboré")
      );
    }

    // Para qualquer outra cidade: exige que pertença ao mesmo município
    return (
      cNome === nomeCidadeLower ||
      cNome.includes(nomeCidadeLower) ||
      cBairro.includes(nomeCidadeLower)
    );
  }).slice(0, 4);

  // FILTRO DE TOTENS DA CIDADE
  const totensCidade = todosTotens.filter((t) => {
    const tCid = (t.cidade_nome || "").toLowerCase().trim();
    const tBairro = (t.bairro || "").toLowerCase().trim();
    const tEst = (t.estado || "").toUpperCase().trim();

    if (tEst && ufCidade && tEst !== ufCidade) return false;

    if (slugCidade === "alphaville") {
      return (
        tCid.includes("alphaville") ||
        tBairro.includes("alphaville") ||
        tCid.includes("barueri") ||
        tCid.includes("santana de parnaiba") ||
        tCid.includes("santana de parnaíba")
      );
    }

    return (
      tCid === nomeCidadeLower ||
      tCid.includes(nomeCidadeLower) ||
      tBairro.includes(nomeCidadeLower)
    );
  });

  // FILTRO DE TALENTOS DA CIDADE / REGIÃO PARA CONTRATAÇÃO
  const talentosCidade = todosTalentos.filter((tal) => {
    const tCid = (tal.cidade_nome || tal.cidade_base || "").toLowerCase().trim();

    if (slugCidade === "alphaville") {
      return (
        tCid.includes("alphaville") ||
        tCid.includes("barueri") ||
        tCid.includes("são paulo") ||
        tCid.includes("sao paulo") ||
        tCid.includes("sp")
      );
    }

    return (
      tCid === nomeCidadeLower ||
      tCid.includes(nomeCidadeLower)
    );
  });

  // Se a cidade ainda não tiver talentos locais cadastrados, exibe os talentos oficiais do Grupo Empire
  const talentosParaExibir =
    talentosCidade.length > 0
      ? talentosCidade
      : todosTalentos.filter((t) => t.destaque_home || t.destaque).slice(0, 4);

  return (
    <div className="space-y-10">
      {/* Cabeçalho da Cidade com Barra de Acesso Rápido */}
      <div className="border-b-2 border-slate-200 dark:border-slate-800 pb-4 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-400">
              <MapPin className="w-4 h-4 text-primary" />
              <span>Cobertura Local</span>
            </div>
            <h1 className="text-3xl md:text-4xl font-black text-slate-900 dark:text-white tracking-tight mt-1">
              {cidade.nome} - {cidade.uf}
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
            {clima && (
              <div className="inline-flex items-center gap-2 text-xs font-bold text-slate-800 dark:text-slate-100 bg-amber-500/10 dark:bg-amber-500/15 border border-amber-500/30 px-3.5 py-1.5 rounded-full shadow-sm">
                <span className="text-amber-500 font-extrabold text-sm">{clima.temperatura}°C</span>
                <span className="text-slate-400 dark:text-slate-500">•</span>
                <span>{clima.descricao}</span>
                <span className="text-slate-400 dark:text-slate-500">•</span>
                <span className="text-slate-500 dark:text-slate-400 text-[11px]">
                  {clima.tempMin}° / {clima.tempMax}°
                </span>
              </div>
            )}

            <span className="text-xs font-medium text-slate-500 bg-slate-100 dark:bg-slate-800 px-3 py-1.5 rounded-full">
              {materias.length} notícias registradas
            </span>
          </div>
        </div>

        {/* Barra de Módulos Locais na Cidade */}
        <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100 dark:border-slate-850">
          <a
            href="#noticias"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 text-xs font-bold text-slate-700 dark:text-slate-200 transition-colors"
          >
            <Newspaper className="w-3.5 h-3.5 text-slate-500" />
            <span>Notícias ({materias.length})</span>
          </a>

          {classificadosCidade.length > 0 && (
            <a
              href="#classificados"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-50 hover:bg-amber-100 dark:bg-amber-950/40 border border-amber-300/60 text-xs font-bold text-amber-900 dark:text-amber-200 transition-colors"
            >
              <Tag className="w-3.5 h-3.5 text-amber-600" />
              <span>Classificados ({classificadosCidade.length})</span>
            </a>
          )}

          {talentosParaExibir.length > 0 && (
            <a
              href="#talentos"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-gradient-to-r from-amber-400/20 to-orange-400/20 hover:from-amber-400/30 hover:to-orange-400/30 border border-amber-400/50 text-xs font-bold text-amber-900 dark:text-amber-200 transition-colors"
            >
              <Star className="w-3.5 h-3.5 fill-amber-500 text-amber-500" />
              <span>Talentos Empire ({talentosParaExibir.length})</span>
            </a>
          )}

          <a
            href="#totens"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-amber-400 text-xs font-bold transition-colors shadow-sm"
          >
            <Tv className="w-3.5 h-3.5" />
            <span>Totens Publicitários {totensCidade.length > 0 ? `(${totensCidade.length})` : ""}</span>
          </a>
        </div>
      </div>

      <AdSlot posicao="topo" />

      {/* Colunas da Cidade se houver */}
      {colunasCidade.length > 0 && <ColunistasCarrossel colunas={colunasCidade} />}

      {/* 1. Bloco Principal de Notícias da Cidade + Sidebar */}
      <div id="noticias" className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start scroll-mt-24">
        <div className="lg:col-span-8 space-y-6">
          <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-2">
            <h2 className="text-xl font-bold text-slate-900 dark:text-white">
              Notícias em {cidade.nome}
            </h2>
          </div>

          {materias.length === 0 ? (
            <div className="p-12 text-center bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800">
              <p className="text-slate-400">
                Ainda não há matérias específicas publicadas para {cidade.nome}.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
              {materias.map((mat) => (
                <CardMateria key={mat.id} materia={mat} variacao="medio" />
              ))}
            </div>
          )}
        </div>

        <div className="lg:col-span-4 space-y-6">
          <SidebarMaisLidas materias={maisLidas} />
          <AdSlot posicao="lateral" />
        </div>
      </div>

      {/* 2. Bloco de Classificados da Cidade (Exibido após as notícias) */}
      <div id="classificados" className="scroll-mt-24">
        <ClassificadosFaixaSection
          classificados={classificadosCidade}
          titulo={`Classificados & Oportunidades em ${cidade.nome} e Região`}
        />
      </div>

      {/* 3. Seção de Talentos da Cidade (Apresentadores, Influenciadores, Celebridades) */}
      <div id="talentos" className="scroll-mt-24">
        <TalentosCidadeSection
          talentos={talentosParaExibir}
          cidadeNome={cidade.nome}
          cidadeEstado={cidade.uf}
        />
      </div>

      {/* 4. Seção de Totens Publicitários da Cidade (Empire Totens) */}
      <div id="totens" className="scroll-mt-24">
        <TotensCidadeSection
          totens={totensCidade}
          cidadeNome={cidade.nome}
          cidadeEstado={cidade.uf}
        />
      </div>
    </div>
  );
}
