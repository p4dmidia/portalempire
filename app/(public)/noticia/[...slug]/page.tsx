import { permanentRedirect, notFound } from "next/navigation";
import { getMateriaBySlug, getCategorias, getColunaBySlug } from "@/lib/portal/queries";

interface NoticiaFallbackPageProps {
  params: Promise<{ slug: string[] }>;
}

/**
 * Rota de compatibilidade para links antigos ou compartilhados no formato:
 * - /noticia/[slug]
 * - /noticia/[categoria]/[slug]
 * - /noticia/[categoria]/
 * Redireciona permanentemente (HTTP 308) para a rota canônica em /materia/, /categoria/ ou /coluna/.
 */
export default async function NoticiaFallbackPage({ params }: NoticiaFallbackPageProps) {
  const { slug } = await params;
  const segmentos = (slug || []).map((s) => decodeURIComponent(s).trim()).filter(Boolean);

  if (segmentos.length === 0) {
    permanentRedirect("/categoria/noticias");
  }

  const ultimoSegmento = segmentos[segmentos.length - 1];
  const primeiroSegmento = segmentos[0];

  // 1. Tenta localizar matéria pelo último segmento (cobre /noticia/<slug> e /noticia/<categoria>/<slug>)
  const materia = await getMateriaBySlug(ultimoSegmento);
  if (materia) {
    permanentRedirect(`/materia/${materia.slug}`);
  }

  // 2. Verifica se o segmento corresponde a uma categoria/editoria (ex.: /noticia/saude/)
  const categorias = await getCategorias();
  const todasCategorias = categorias.flatMap((c) => [c, ...(c.subcategorias || [])]);
  const categoriaMatch = todasCategorias.find(
    (c) => c.slug.toLowerCase() === primeiroSegmento.toLowerCase()
  );

  // 3. Verifica se corresponde a uma coluna (ex.: /noticia/<slug-da-coluna>)
  const colunaMatch = await getColunaBySlug(ultimoSegmento);
  if (colunaMatch) {
    permanentRedirect(`/coluna/${colunaMatch.slug}`);
  }

  if (categoriaMatch) {
    permanentRedirect(`/categoria/${categoriaMatch.slug}`);
  }

  // 4. Se não encontrou nada correspondente, retorna 404 padrão
  notFound();
}
