import type { Metadata } from "next";
import Link from "next/link";
import Image from "next/image";
import { getMaterias, getPortalData, buscarColunas } from "@/lib/portal/queries";
import { getTalentos } from "@/lib/talentos/queries";
import { CardMateria } from "@/components/portal/CardMateria";
import { SidebarMaisLidas } from "@/components/portal/SidebarMaisLidas";
import { Search, User, Star, ArrowRight, Columns } from "lucide-react";

export const revalidate = 60;

function normalizarBusca(texto: string): string {
  return texto
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim();
}

export async function generateMetadata({
  searchParams,
}: {
  searchParams: Promise<{ q?: string }>;
}): Promise<Metadata> {
  const { q } = await searchParams;
  const portal = await getPortalData();
  return {
    title: q ? `Resultados para "${q}" | ${portal?.nome || "Portal Empire"}` : "Buscar Notícias",
    description: "Pesquise matérias, colunistas, talentos e artigos no acervo do Portal Empire.",
  };
}

export default async function BuscaPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string }>;
}) {
  const { q } = await searchParams;
  const queryLimpa = q?.trim() || "";
  const queryNorm = normalizarBusca(queryLimpa);

  const [materias, colunasEncontradas, todosTalentos, maisLidas] = await Promise.all([
    queryLimpa ? getMaterias({ search: queryLimpa, limit: 24 }) : [],
    queryLimpa ? buscarColunas(queryLimpa) : [],
    queryLimpa ? getTalentos() : [],
    getMaterias({ ordenarPor: "visualizacoes", limit: 5 }),
  ]);

  const talentosEncontrados = queryNorm
    ? todosTalentos.filter((t) => {
        const campos = [
          t.nome,
          t.titulo_profissional || "",
          t.categoria || "",
          t.cidade_nome || "",
          ...(t.segmentos || []),
        ]
          .map(normalizarBusca)
          .join(" ");
        return campos.includes(queryNorm);
      })
    : [];

  const totalResultados =
    materias.length + colunasEncontradas.length + talentosEncontrados.length;

  return (
    <div className="space-y-8">
      {/* Cabeçalho da Busca */}
      <div className="border-b border-slate-200 dark:border-slate-800 pb-6">
        <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-400 mb-1">
          <Search className="w-4 h-4 text-primary" />
          <span>Busca no Portal</span>
        </div>
        <h1 className="text-3xl md:text-4xl font-black text-slate-900 dark:text-white tracking-tight">
          {queryLimpa ? `Resultados para: "${queryLimpa}"` : "Pesquisar no Portal"}
        </h1>

        <form method="GET" action="/busca" className="mt-4 max-w-xl flex gap-2">
          <input
            type="text"
            name="q"
            defaultValue={queryLimpa}
            placeholder="Digite palavras-chave, temas, cidades, colunistas ou talentos..."
            className="flex-1 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-primary"
          />
          <button
            type="submit"
            className="bg-primary hover:bg-primary/90 text-primary-foreground font-bold px-5 py-2.5 rounded-xl text-sm transition-colors"
          >
            Buscar
          </button>
        </form>
      </div>

      {/* Resultados */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        <div className="lg:col-span-8 space-y-6">
          {!queryLimpa ? (
            <div className="p-12 text-center bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800">
              <p className="text-slate-400">Digite um termo na caixa de busca acima para pesquisar.</p>
            </div>
          ) : totalResultados === 0 ? (
            <div className="p-12 text-center bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800">
              <p className="text-slate-400">
                Nenhum resultado encontrado para &quot;<strong>{queryLimpa}</strong>&quot;.
              </p>
              <p className="text-xs text-slate-500 mt-2">
                Tente usar termos mais genéricos ou verificar a ortografia.
              </p>
            </div>
          ) : (
            <>
              {/* Colunas & Colunistas Encontrados */}
              {colunasEncontradas.length > 0 && (
                <div className="bg-white dark:bg-slate-900 p-6 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm space-y-4">
                  <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-amber-600 dark:text-amber-400">
                    <Columns className="w-4 h-4" />
                    <span>Colunas & Colunistas ({colunasEncontradas.length})</span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    {colunasEncontradas.map((col) => (
                      <Link
                        key={col.id}
                        href={`/coluna/${col.slug}`}
                        className="flex items-center gap-3.5 p-3.5 rounded-xl border border-slate-100 dark:border-slate-800 hover:border-amber-400/60 hover:bg-amber-50/40 dark:hover:bg-amber-950/20 transition-all group"
                      >
                        <div className="relative w-12 h-12 rounded-xl overflow-hidden bg-slate-100 dark:bg-slate-800 shrink-0 border border-slate-200 dark:border-slate-700">
                          {col.dono?.foto_url ? (
                            <Image
                              src={col.dono.foto_url}
                              alt={col.dono.nome || col.nome}
                              fill
                              className="object-cover"
                            />
                          ) : (
                            <div className="w-full h-full flex items-center justify-center text-slate-400">
                              <User className="w-5 h-5" />
                            </div>
                          )}
                        </div>
                        <div className="min-w-0 flex-1">
                          <h3 className="text-sm font-bold text-slate-900 dark:text-white truncate group-hover:text-amber-600 transition-colors">
                            {col.nome}
                          </h3>
                          {col.dono?.nome && (
                            <p className="text-xs text-slate-500 truncate">
                              Por {col.dono.nome}
                              {col.cidade?.nome ? ` • ${col.cidade.nome}` : ""}
                            </p>
                          )}
                        </div>
                        <ArrowRight className="w-4 h-4 text-slate-400 group-hover:text-amber-600 shrink-0" />
                      </Link>
                    ))}
                  </div>
                </div>
              )}

              {/* Talentos Encontrados */}
              {talentosEncontrados.length > 0 && (
                <div className="bg-white dark:bg-slate-900 p-6 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm space-y-4">
                  <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-amber-600 dark:text-amber-400">
                    <Star className="w-4 h-4" />
                    <span>Talentos Empire ({talentosEncontrados.length})</span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    {talentosEncontrados.map((tal) => (
                      <Link
                        key={tal.id}
                        href={`/talentos/${tal.slug}`}
                        className="flex items-center gap-3.5 p-3.5 rounded-xl border border-slate-100 dark:border-slate-800 hover:border-amber-400/60 hover:bg-amber-50/40 dark:hover:bg-amber-950/20 transition-all group"
                      >
                        <div className="relative w-12 h-12 rounded-xl overflow-hidden bg-slate-100 dark:bg-slate-800 shrink-0 border border-slate-200 dark:border-slate-700">
                          {tal.foto_url ? (
                            <Image
                              src={tal.foto_url}
                              alt={tal.nome}
                              fill
                              className="object-cover"
                            />
                          ) : (
                            <div className="w-full h-full flex items-center justify-center text-slate-400">
                              <User className="w-5 h-5" />
                            </div>
                          )}
                        </div>
                        <div className="min-w-0 flex-1">
                          <h3 className="text-sm font-bold text-slate-900 dark:text-white truncate group-hover:text-amber-600 transition-colors">
                            {tal.nome}
                          </h3>
                          <p className="text-xs text-slate-500 truncate">
                            {tal.titulo_profissional || tal.categoria}
                            {tal.cidade_nome ? ` • ${tal.cidade_nome}` : ""}
                          </p>
                        </div>
                        <ArrowRight className="w-4 h-4 text-slate-400 group-hover:text-amber-600 shrink-0" />
                      </Link>
                    ))}
                  </div>
                </div>
              )}

              {/* Matérias e Artigos Encontrados */}
              {materias.length > 0 && (
                <div className="space-y-4 divide-y divide-slate-100 dark:divide-slate-800 bg-white dark:bg-slate-900 p-6 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm">
                  <p className="text-xs text-slate-500 pb-2">
                    Encontradas <strong>{materias.length}</strong> matérias e artigos relacionados:
                  </p>
                  {materias.map((mat) => (
                    <CardMateria key={mat.id} materia={mat} variacao="horizontal" />
                  ))}
                </div>
              )}
            </>
          )}
        </div>

        <div className="lg:col-span-4 space-y-6">
          <SidebarMaisLidas materias={maisLidas} />
        </div>
      </div>
    </div>
  );
}
