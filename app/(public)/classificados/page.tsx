import type { Metadata } from "next";
import Link from "next/link";
import { getClassificados } from "@/lib/portal/classificados-queries";
import { getMaterias, getCidades } from "@/lib/portal/queries";
import { ClassificadosView } from "@/components/portal/ClassificadosView";
import { CardMateria } from "@/components/portal/CardMateria";
import { Newspaper, ChevronRight } from "lucide-react";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Classificados — Imóveis, Veículos, Negócios e Oportunidades | Empire Cidades",
  description:
    "Anúncios classificados da sua região. Encontre casas, apartamentos, carros, motos, pontos comerciais, prestação de serviços e vagas de emprego com contato direto no WhatsApp.",
  keywords: [
    "classificados",
    "imóveis alphaville",
    "carros são paulo",
    "veículos",
    "vendas",
    "aluguel",
    "negócios",
    "oportunidades",
    "serviços",
  ],
};

const ITENS_POR_PAGINA = 24;

interface ClassificadosPageProps {
  searchParams: Promise<{
    cidade?: string;
    categoria?: string;
    tipo?: string;
    pagina?: string;
  }>;
}

export default async function ClassificadosPage({ searchParams }: ClassificadosPageProps) {
  const { cidade, categoria, tipo, pagina } = (await searchParams) || {};
  const paginaAtual = Math.max(1, Number(pagina) || 1);
  const offset = (paginaAtual - 1) * ITENS_POR_PAGINA;

  const cidades = await getCidades();

  // Resolve o nome da cidade pelo slug ou nome
  const cidadeObj = cidade
    ? cidades.find(
        (c) =>
          c.slug.toLowerCase() === cidade.toLowerCase() ||
          c.nome.toLowerCase() === cidade.toLowerCase()
      )
    : null;
  const cidadeInicial = cidadeObj ? cidadeObj.nome : cidade || "";

  const [classificadosRaw, ultimasNoticias] = await Promise.all([
    getClassificados({
      cidadeNome: cidadeInicial || undefined,
      categoria: categoria || undefined,
      tipo: tipo || undefined,
      limit: ITENS_POR_PAGINA + 1, // +1 para saber se existe próxima página
      offset,
    }),
    getMaterias({ limit: 4 }),
  ]);

  const temProximaPagina = classificadosRaw.length > ITENS_POR_PAGINA;
  const classificados = temProximaPagina
    ? classificadosRaw.slice(0, ITENS_POR_PAGINA)
    : classificadosRaw;

  // Envia apenas os campos leves de cidades para o componente cliente (sem palavras_chave)
  const cidadesLeves = cidades.map((c) => ({
    id: c.id,
    nome: c.nome,
    uf: c.uf,
    slug: c.slug,
  }));

  const buildPageHref = (novaPagina: number) => {
    const params = new URLSearchParams();
    if (cidade) params.set("cidade", cidade);
    if (categoria) params.set("categoria", categoria);
    if (tipo) params.set("tipo", tipo);
    if (novaPagina > 1) params.set("pagina", String(novaPagina));
    const qs = params.toString();
    return qs ? `/classificados?${qs}` : "/classificados";
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 pb-20">
      <div className="max-w-[1300px] mx-auto px-4 py-8 space-y-12">
        {/* Conteúdo Principal de Anúncios e Filtros */}
        <ClassificadosView
          initialClassificados={classificados}
          cidades={cidadesLeves}
          cidadeInicial={cidadeInicial}
        />

        {/* Paginação real do servidor */}
        {(paginaAtual > 1 || temProximaPagina) && (
          <div className="flex items-center justify-center gap-3 pt-2">
            {paginaAtual > 1 && (
              <Link
                href={buildPageHref(paginaAtual - 1)}
                className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-xs font-bold text-slate-700 dark:text-slate-200 hover:border-[#c8102e] transition-colors"
              >
                ← Página anterior
              </Link>
            )}
            <span className="text-xs font-semibold text-slate-500">
              Página {paginaAtual}
            </span>
            {temProximaPagina && (
              <Link
                href={buildPageHref(paginaAtual + 1)}
                className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-xs font-bold text-slate-700 dark:text-slate-200 hover:border-[#c8102e] transition-colors"
              >
                Próxima página →
              </Link>
            )}
          </div>
        )}

        {/* Rodapé: Notícias da Região */}
        <section className="pt-12 border-t border-slate-200 dark:border-slate-800 space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-[#c8102e] text-white flex items-center justify-center shadow-md">
                <Newspaper className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white uppercase tracking-tight">
                  Últimas Notícias no Portal
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Fique por dentro dos principais acontecimentos enquanto navega pelos anúncios
                </p>
              </div>
            </div>

            <Link
              href="/"
              className="inline-flex items-center gap-1.5 text-xs font-bold text-[#c8102e] hover:underline"
            >
              <span>Ver todas as notícias</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {ultimasNoticias.map((materia) => (
              <CardMateria key={materia.id} materia={materia} variacao="medio" />
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
