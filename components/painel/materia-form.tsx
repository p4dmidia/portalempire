"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import Image from "next/image";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import { slugify } from "@/lib/utils/slugify";
import { formatarParaInputLocal } from "@/lib/utils/date-format";
import { calcularDataExpiracao } from "@/lib/utils/destaque-tempo";
import { createClient } from "@/lib/supabase/client";
import { TiptapEditor } from "./tiptap-editor";
import type { CategoriaData, CidadeData, MateriaData, ColunaData } from "@/lib/portal/queries";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import {
  Upload,
  Loader2,
  Sparkles,
  ArrowLeft,
  CheckCircle2,
  AlertCircle,
  ImageIcon,
  Eye,
  Calendar,
  Tag,
  Columns,
  MapPin,
} from "lucide-react";

const materiaFormSchema = z.object({
  titulo: z.string().min(5, "O título deve ter no mínimo 5 caracteres"),
  slug: z.string().min(3, "Slug inválido"),
  subtitulo: z.string().optional(),
  resumo: z.string().min(10, "O resumo deve ter no mínimo 10 caracteres"),
  categoria_id: z.string().uuid("Selecione uma editoria"),
  cidade_id: z.string().optional(),
  coluna_id: z.string().optional(),
  imagem_url: z.string().optional(),
  imagem_credito: z.string().optional(),
  status: z.enum(["rascunho", "publicado", "despublicado", "agendado"]),
  publicado_em: z.string().optional(),
  urgente: z.boolean().default(false),
  destaque: z.boolean().default(false),
  tempo_destaque: z.enum(["sem_limite", "4h", "6h", "12h", "24h", "48h", "7d"]).optional().default("sem_limite"),
  seo_titulo: z.string().optional(),
  seo_descricao: z.string().optional(),
});

type MateriaFormData = z.infer<typeof materiaFormSchema>;

interface MateriaFormProps {
  initialMateria?: MateriaData | null;
  categorias: CategoriaData[];
  cidades: CidadeData[];
  colunas?: ColunaData[];
  userId: string;
  userRole: string;
}

export function MateriaForm({
  initialMateria,
  categorias,
  cidades,
  colunas = [],
  userId,
  userRole,
}: MateriaFormProps) {
  const router = useRouter();
  const isEditing = Boolean(initialMateria?.id);

  const [conteudoHtml, setConteudoHtml] = useState<string>(
    initialMateria?.conteudo_html || ""
  );
  const [conteudoJson, setConteudoJson] = useState<unknown>(
    initialMateria?.conteudo || null
  );
  const [imagemDestaque, setImagemDestaque] = useState<string>(
    initialMateria?.imagem_url || ""
  );
  const [isUploadingDestaque, setIsUploadingDestaque] = useState(false);
  const [tagInput, setTagInput] = useState("");
  const [tags, setTags] = useState<string[]>(initialMateria?.tags || []);
  const [isSaving, setIsSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; message: string } | null>(null);

  const initialMeta = (initialMateria?.conteudo as Record<string, unknown> | null) || null;
  const [exibirCapaArtigo, setExibirCapaArtigo] = useState<boolean>(() => {
    if (initialMeta && typeof initialMeta.exibir_capa_artigo === "boolean") {
      return initialMeta.exibir_capa_artigo;
    }
    if (initialMateria?.tags?.includes("sem_capa_topo")) {
      return false;
    }
    return isEditing ? true : userRole !== "colunista";
  });

  const {
    register,
    handleSubmit,
    setValue,
    watch,
    formState: { errors },
  } = useForm<MateriaFormData>({
    resolver: zodResolver(materiaFormSchema),
    defaultValues: {
      titulo: initialMateria?.titulo || "",
      slug: initialMateria?.slug || "",
      subtitulo: initialMateria?.subtitulo || "",
      resumo: initialMateria?.resumo || "",
      categoria_id: initialMateria?.categoria_id || (categorias[0]?.id || ""),
      cidade_id: initialMateria?.cidade_id || "",
      coluna_id: initialMateria?.coluna_id || (userRole === "colunista" ? colunas[0]?.id || "" : ""),
      imagem_url: initialMateria?.imagem_url || "",
      imagem_credito: initialMateria?.imagem_credito || "",
      status: initialMateria?.status || "rascunho",
      publicado_em: initialMateria?.publicado_em
        ? formatarParaInputLocal(initialMateria.publicado_em)
        : "",
      urgente: initialMateria?.urgente || false,
      destaque: initialMateria?.destaque || false,
      tempo_destaque: (() => {
        const meta = (initialMateria?.conteudo as Record<string, unknown> | null) || null;
        const t = meta?.tempo_destaque as string;
        if (t && ["4h", "6h", "12h", "24h", "48h", "7d", "sem_limite"].includes(t)) {
          return t as "sem_limite" | "4h" | "6h" | "12h" | "24h" | "48h" | "7d";
        }
        return "sem_limite";
      })(),
      seo_titulo: initialMateria?.seo_titulo || "",
      seo_descricao: initialMateria?.seo_descricao || "",
    },
  });

  const watchStatus = watch("status");
  const watchColunaId = watch("coluna_id");
  const colunaAtual = colunas.find((c) => c.id === watchColunaId) || (colunas.length > 0 ? colunas[0] : null);

  // Se for colunista e a coluna tiver cidade vinculada, sincroniza cidade_id automaticamente
  useEffect(() => {
    if (userRole === "colunista" && colunaAtual?.cidade_id) {
      setValue("cidade_id", colunaAtual.cidade_id);
    }
  }, [userRole, colunaAtual, setValue]);

  const handleTituloChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value;
    setValue("titulo", val);
    if (!isEditing) {
      setValue("slug", slugify(val));
    }
  };

  const comprimirParaFallbackBase64 = (file: File): Promise<string> =>
    new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error("Erro ao ler arquivo"));
      reader.onload = () => {
        const dataUrl = reader.result as string;
        const img = new window.Image();
        img.onerror = () => resolve(dataUrl);
        img.onload = () => {
          const maxW = 1400;
          const scale = img.width > maxW ? maxW / img.width : 1;
          const canvas = document.createElement("canvas");
          canvas.width = Math.round(img.width * scale);
          canvas.height = Math.round(img.height * scale);
          const ctx = canvas.getContext("2d");
          if (!ctx) return resolve(dataUrl);
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          const compressed = canvas.toDataURL("image/webp", 0.84);
          resolve(compressed.length < dataUrl.length ? compressed : dataUrl);
        };
        img.src = dataUrl;
      };
      reader.readAsDataURL(file);
    });

  const handleUploadDestaque = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > 10 * 1024 * 1024) {
      alert("A imagem não pode ultrapassar 10MB.");
      return;
    }

    setIsUploadingDestaque(true);
    try {
      // 1. Tenta upload via rota de servidor autenticada (evita falhas de permissão RLS no navegador)
      const formData = new FormData();
      formData.append("file", file);
      const apiRes = await fetch("/api/materias/upload", {
        method: "POST",
        body: formData,
      });

      if (apiRes.ok) {
        const json = await apiRes.json();
        if (json?.url) {
          setImagemDestaque(json.url);
          setValue("imagem_url", json.url);
          return;
        }
      }

      // 2. Tenta upload direto via cliente Supabase Storage
      const supabase = createClient();
      const fileExt = file.name.split(".").pop() || "webp";
      const fileName = `${userId}/destaque-${Date.now()}.${fileExt}`;

      const { error: uploadError } = await supabase.storage
        .from("materias")
        .upload(fileName, file, { upsert: true });

      if (uploadError) throw uploadError;

      const { data: publicData } = supabase.storage
        .from("materias")
        .getPublicUrl(fileName);

      if (publicData?.publicUrl) {
        setImagemDestaque(publicData.publicUrl);
        setValue("imagem_url", publicData.publicUrl);
      }
    } catch (err: unknown) {
      console.warn("Upload no Supabase Storage falhou, aplicando fallback comprimido:", err);
      try {
        const base64Comprimido = await comprimirParaFallbackBase64(file);
        setImagemDestaque(base64Comprimido);
        setValue("imagem_url", base64Comprimido);
      } catch {
        const msg = err instanceof Error ? err.message : "Falha no upload";
        alert(`Erro no upload da imagem: ${msg}`);
      }
    } finally {
      setIsUploadingDestaque(false);
    }
  };

  const handleAddTag = () => {
    const trimmed = tagInput.trim().toLowerCase().replace(/[^a-z0-9-]/g, "");
    if (trimmed && !tags.includes(trimmed)) {
      setTags([...tags, trimmed]);
      setTagInput("");
    }
  };

  const handleRemoveTag = (tagToRemove: string) => {
    setTags(tags.filter((t) => t !== tagToRemove));
  };

  const onSubmit = async (data: MateriaFormData) => {
    setIsSaving(true);
    setFeedback(null);

    const finalTags = tags.filter((t) => t !== "sem_capa_topo");
    if (!exibirCapaArtigo) {
      finalTags.push("sem_capa_topo");
    }

    const isColunista = userRole === "colunista" || userRole !== "admin";
    const isPublicando = data.status === "publicado";
    const isPublicandoAgora = (!initialMateria || initialMateria.status !== "publicado") && isPublicando;
    const isJaPublicado = initialMateria?.status === "publicado" && isPublicando;

    const initialMeta = (initialMateria?.conteudo as Record<string, unknown> | null) || null;
    const expiraAtualStr = initialMeta?.destaque_expira_em as string | undefined;
    const jaExpirou = expiraAtualStr ? new Date(expiraAtualStr).getTime() < Date.now() : false;

    let finalDestaque = data.destaque;
    let finalTempoDestaque = data.destaque ? data.tempo_destaque || "sem_limite" : "sem_limite";
    let finalExpiraEm: string | null = null;

    if (isColunista) {
      if (isPublicandoAgora) {
        finalDestaque = true;
        finalTempoDestaque = "4h";
        finalExpiraEm = calcularDataExpiracao("4h");
      } else if (isJaPublicado) {
        if (jaExpirou) {
          finalDestaque = false;
          finalExpiraEm = expiraAtualStr || null;
        } else {
          finalDestaque = initialMateria?.destaque || false;
          finalExpiraEm = expiraAtualStr || null;
        }
      } else {
        finalDestaque = false;
        finalTempoDestaque = "sem_limite";
        finalExpiraEm = null;
      }
    } else {
      // ADMIN
      if (finalDestaque) {
        if (!initialMateria?.destaque || data.tempo_destaque !== initialMeta?.tempo_destaque) {
          finalExpiraEm = calcularDataExpiracao(finalTempoDestaque);
        } else {
          finalExpiraEm = expiraAtualStr || (finalTempoDestaque !== "sem_limite" ? calcularDataExpiracao(finalTempoDestaque) : null);
        }
      } else {
        finalExpiraEm = null;
        finalTempoDestaque = "sem_limite";
      }
    }

    const finalConteudo =
      typeof conteudoJson === "object" && conteudoJson !== null
        ? {
            ...(conteudoJson as Record<string, unknown>),
            exibir_capa_artigo: exibirCapaArtigo,
            tempo_destaque: finalTempoDestaque,
            destaque_expira_em: finalDestaque ? finalExpiraEm : null,
          }
        : {
            type: "doc",
            exibir_capa_artigo: exibirCapaArtigo,
            tempo_destaque: finalTempoDestaque,
            destaque_expira_em: finalDestaque ? finalExpiraEm : null,
          };

    const finalCidadeId =
      userRole === "colunista" && colunaAtual?.cidade_id
        ? colunaAtual.cidade_id
        : data.cidade_id || null;

    const payload = {
      ...data,
      destaque: finalDestaque,
      tempo_destaque: finalTempoDestaque,
      cidade_id: finalCidadeId,
      coluna_id: data.coluna_id || null,
      imagem_url: imagemDestaque || null,
      conteudo: finalConteudo,
      conteudo_html: conteudoHtml,
      tags: finalTags,
      publicado_em: data.publicado_em
        ? (data.status === "publicado" && new Date(data.publicado_em).getTime() > Date.now()
            ? new Date().toISOString()
            : new Date(data.publicado_em).toISOString())
        : (isEditing && initialMateria?.publicado_em ? initialMateria.publicado_em : null),
    };

    try {
      const url = isEditing
        ? `/api/materias/${initialMateria!.id}`
        : "/api/materias";
      const method = isEditing ? "PUT" : "POST";

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const resData = await res.json();
      if (!res.ok) {
        throw new Error(resData.error || "Erro ao salvar matéria.");
      }

      setFeedback({
        type: "success",
        message: isEditing
          ? "Matéria atualizada com sucesso!"
          : "Matéria criada com sucesso!",
      });

      setTimeout(() => {
        if (userRole === "colunista") {
          router.push("/painel/colunista/artigos");
        } else if (userRole === "admin") {
          router.push("/painel/admin/materias");
        } else {
          router.push("/painel/editor/materias");
        }
      }, 350);
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : "Erro na gravação";
      setFeedback({ type: "error", message: msg });
      setIsSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Barra de Topo */}
      <div className="flex items-center justify-between">
        <Button
          variant="ghost"
          size="sm"
          onClick={() => router.back()}
          className="gap-1.5 text-xs text-slate-500"
        >
          <ArrowLeft className="w-4 h-4" /> Voltar
        </Button>

        {isEditing && initialMateria?.slug && (
          <a
            href={`/materia/${initialMateria.slug}`}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-primary hover:underline"
          >
            <Eye className="w-4 h-4" /> Ver no Portal
          </a>
        )}
      </div>

      {feedback && (
        <div
          className={`p-4 rounded-xl text-sm flex items-center gap-3 ${
            feedback.type === "success"
              ? "bg-emerald-50 text-emerald-700 border border-emerald-200 dark:bg-emerald-950/30 dark:text-emerald-400 dark:border-emerald-900"
              : "bg-destructive/10 text-destructive border border-destructive/20"
          }`}
        >
          {feedback.type === "success" ? (
            <CheckCircle2 className="w-5 h-5 shrink-0" />
          ) : (
            <AlertCircle className="w-5 h-5 shrink-0" />
          )}
          <span>{feedback.message}</span>
        </div>
      )}

      <form onSubmit={handleSubmit(onSubmit)} className="space-y-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Coluna Principal: Editor e Textos (8 colunas) */}
          <div className="lg:col-span-8 space-y-6">
            <Card>
              <CardHeader>
                <CardTitle className="text-lg">Conteúdo da Notícia</CardTitle>
                <CardDescription>
                  Escreva e formate a matéria com texto rico, imagens e vídeos.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div>
                  <Label htmlFor="titulo">Título da Notícia (Manchete)</Label>
                  <Input
                    id="titulo"
                    placeholder="Digite uma manchete atraente e objetiva..."
                    className="mt-1 font-bold text-base"
                    {...register("titulo", { onChange: handleTituloChange })}
                  />
                  {errors.titulo && (
                    <p className="text-xs text-destructive mt-1">{errors.titulo.message}</p>
                  )}
                </div>

                <div>
                  <Label htmlFor="subtitulo">Subtítulo / Linha Fina (Opcional)</Label>
                  <Input
                    id="subtitulo"
                    placeholder="Resumo complementar que aparece abaixo do título..."
                    className="mt-1"
                    {...register("subtitulo")}
                  />
                </div>

                <div>
                  <Label htmlFor="slug">Slug / URL da Notícia</Label>
                  <div className="flex items-center gap-2 mt-1">
                    <span className="text-xs text-slate-400 font-mono">/materia/</span>
                    <Input id="slug" className="font-mono text-xs" {...register("slug")} />
                  </div>
                  {errors.slug && (
                    <p className="text-xs text-destructive mt-1">{errors.slug.message}</p>
                  )}
                </div>

                <div>
                  <Label htmlFor="resumo">Resumo / Lead (Exibido nos Cards e Feeds)</Label>
                  <Textarea
                    id="resumo"
                    rows={3}
                    placeholder="Resumo curto de até ~300 caracteres que contextualiza os fatos..."
                    className="mt-1"
                    {...register("resumo")}
                  />
                  {errors.resumo && (
                    <p className="text-xs text-destructive mt-1">{errors.resumo.message}</p>
                  )}
                </div>

                <div className="pt-2">
                  <Label className="mb-2 block">Corpo da Matéria (Editor Rico)</Label>
                  <TiptapEditor
                    contentHtml={conteudoHtml}
                    onChange={(html, json) => {
                      setConteudoHtml(html);
                      setConteudoJson(json);
                    }}
                    userId={userId}
                  />
                </div>
              </CardContent>
            </Card>

            {/* Otimização de SEO */}
            <Card>
              <CardHeader>
                <CardTitle className="text-base">SEO & Motores de Busca</CardTitle>
                <CardDescription>
                  Personalize títulos e descrições para ranquear melhor no Google.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div>
                  <Label htmlFor="seo_titulo">Título SEO (Opcional)</Label>
                  <Input
                    id="seo_titulo"
                    placeholder="Ex.: Notícia Urgente de São Paulo | Portal Empire"
                    className="mt-1"
                    {...register("seo_titulo")}
                  />
                </div>

                <div>
                  <Label htmlFor="seo_descricao">Meta Descrição (Opcional)</Label>
                  <Textarea
                    id="seo_descricao"
                    rows={2}
                    placeholder="Descrição otimizada para o Google (máx. ~160 caracteres)..."
                    className="mt-1"
                    {...register("seo_descricao")}
                  />
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Coluna Lateral: Metadados, Imagem e Publicação (4 colunas) */}
          <div className="lg:col-span-4 space-y-6">
            {/* Publicação & Status */}
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Status & Publicação</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div>
                  <Label htmlFor="status">Status da Matéria</Label>
                  <Select id="status" className="mt-1" {...register("status")}>
                    <option value="rascunho">Rascunho</option>
                    <option value="publicado">Publicar Imediatamente</option>
                    <option value="agendado">Agendar Publicação</option>
                    <option value="despublicado">Despublicar</option>
                  </Select>
                </div>

                {watchStatus === "agendado" && (
                  <div>
                    <Label htmlFor="publicado_em" className="flex items-center gap-1.5">
                      <Calendar className="w-3.5 h-3.5" />
                      Data e Hora de Publicação
                    </Label>
                    <Input
                      id="publicado_em"
                      type="datetime-local"
                      className="mt-1 text-xs"
                      {...register("publicado_em")}
                    />
                  </div>
                )}

                <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-3">
                  {userRole === "admin" ? (
                    <div>
                      <label className="flex items-center gap-2 text-sm font-medium cursor-pointer">
                        <input
                          type="checkbox"
                          className="rounded border-slate-300 text-primary focus:ring-primary h-4 w-4"
                          {...register("destaque")}
                        />
                        <span>Marcar como Destaque Principal</span>
                      </label>

                      {watch("destaque") && (
                        <div className="pl-6 space-y-1.5 pt-2">
                          <Label className="text-xs text-slate-600 dark:text-slate-300 font-semibold">
                            Tempo de Destaque no Topo
                          </Label>
                          <Select
                            className="text-xs h-8"
                            {...register("tempo_destaque")}
                          >
                            <option value="sem_limite">Sem prazo de expiração (Fixo manual)</option>
                            <option value="4h">4 horas (Padrão de Colunistas)</option>
                            <option value="6h">6 horas</option>
                            <option value="12h">12 horas</option>
                            <option value="24h">24 horas (Recomendado)</option>
                            <option value="48h">48 horas (2 dias)</option>
                            <option value="7d">7 dias (1 semana)</option>
                          </Select>
                          <p className="text-[11px] text-slate-400 leading-snug">
                            Após expirar, a matéria volta automaticamente para a ordem normal da pilha.
                          </p>
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="p-3 bg-amber-50 dark:bg-amber-950/40 border border-amber-300/80 dark:border-amber-800 rounded-xl space-y-1">
                      <div className="flex items-center gap-1.5 text-xs font-bold text-amber-900 dark:text-amber-300">
                        <Sparkles className="w-4 h-4 text-amber-500 shrink-0" />
                        <span>Destaque Automático de 4 Horas na Capa</span>
                      </div>
                      <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">
                        Regra padrão do portal: Toda matéria publicada entra automaticamente no topo de <strong>Destaques da Home por 4 horas</strong>. Após esse tempo, ela entra na pilha normal para que novas matérias sobreponham suavemente.
                      </p>
                    </div>
                  )}

                  <label className="flex items-center gap-2 text-sm font-medium cursor-pointer">
                    <input
                      type="checkbox"
                      className="rounded border-slate-300 text-red-600 focus:ring-red-500 h-4 w-4"
                      {...register("urgente")}
                    />
                    <span className="text-red-600 font-semibold flex items-center gap-1">
                      <Sparkles className="w-3.5 h-3.5" /> Notícia Urgente (Ticker)
                    </span>
                  </label>
                </div>

                <Button type="submit" disabled={isSaving} className="w-full mt-4">
                  {isSaving ? (
                    <>
                      <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                      Salvando Matéria...
                    </>
                  ) : isEditing ? (
                    "Atualizar Matéria"
                  ) : (
                    "Salvar e Continuar"
                  )}
                </Button>
              </CardContent>
            </Card>

            {/* Imagem de Destaque */}
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Imagem de Capa (Card & Vitrine)</CardTitle>
                <CardDescription>
                  Foto principal usada nos cards da home, listagens e compartilhamento nas redes sociais.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <label
                  htmlFor="upload-capa"
                  className="relative aspect-[16/10] w-full rounded-xl overflow-hidden bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 flex items-center justify-center cursor-pointer group hover:border-primary/60 transition-colors"
                  title="Clique para enviar ou trocar a imagem de capa"
                >
                  {imagemDestaque ? (
                    <Image
                      src={imagemDestaque}
                      alt="Capa"
                      fill
                      unoptimized
                      className="object-cover"
                    />
                  ) : (
                    <div className="text-center p-4 text-slate-400 group-hover:text-slate-600 dark:group-hover:text-slate-300 transition-colors">
                      <ImageIcon className="w-8 h-8 mx-auto mb-1 opacity-50" />
                      <span className="text-xs">Clique aqui para selecionar uma foto</span>
                    </div>
                  )}
                </label>

                <div className="flex flex-col gap-2">
                  <Label
                    htmlFor="upload-capa"
                    className="w-full inline-flex items-center justify-center gap-2 cursor-pointer bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 py-2 rounded-lg text-xs font-semibold transition-colors"
                  >
                    {isUploadingDestaque ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Upload className="w-3.5 h-3.5" />
                    )}
                    {isUploadingDestaque ? "Enviando Imagem..." : "Fazer Upload de Capa"}
                  </Label>
                  <input
                    id="upload-capa"
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={handleUploadDestaque}
                    disabled={isUploadingDestaque}
                  />

                  <div>
                    <Label htmlFor="imagem_credito" className="text-xs">
                      Créditos da Foto
                    </Label>
                    <Input
                      id="imagem_credito"
                      placeholder="Ex.: Foto: Agência Brasil / João Silva"
                      className="mt-1 text-xs"
                      {...register("imagem_credito")}
                    />
                  </div>

                  {/* Switch para Exibir ou Não a Capa no Topo Interno do Artigo */}
                  <div className="pt-3 mt-1 border-t border-slate-100 dark:border-slate-800 space-y-2">
                    <div className="flex items-start justify-between gap-3">
                      <div className="space-y-0.5">
                        <Label
                          htmlFor="switch-exibir-capa"
                          className="text-xs font-semibold cursor-pointer text-slate-800 dark:text-slate-200"
                        >
                          Exibir capa fixa no topo da matéria
                        </Label>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-tight">
                          {exibirCapaArtigo
                            ? "A foto de capa aparecerá fixa no topo da matéria e também nos cards do portal."
                            : "A foto de capa será usada apenas nos cards e redes sociais. Dentro do artigo só aparecerão as imagens que você inserir no corpo do texto."}
                        </p>
                      </div>
                      <Switch
                        id="switch-exibir-capa"
                        checked={exibirCapaArtigo}
                        onCheckedChange={setExibirCapaArtigo}
                      />
                    </div>
                  </div>
                </div>
              </CardContent>
            </Card>

            {/* Editoria e Cidade */}
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Classificação</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                {/* Seletor de Coluna para Colunistas ou Admin */}
                {(userRole === "colunista" || colunas.length > 0) && (
                  <div>
                    <Label htmlFor="coluna_id" className="flex items-center gap-1.5 font-semibold text-xs">
                      <Columns className="w-3.5 h-3.5 text-primary" /> Coluna do Artigo {userRole === "colunista" ? "*" : "(Opcional)"}
                    </Label>
                    {userRole === "colunista" && colunas.length === 0 ? (
                      <div className="p-3 mt-1.5 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900 rounded-lg text-amber-800 dark:text-amber-300 text-xs leading-relaxed">
                        Você não possui nenhuma coluna <strong>ativa</strong> no momento. Acesse &quot;Minha Coluna&quot; para cadastrar ou aguardar aprovação antes de publicar artigos.
                      </div>
                    ) : (
                      <Select id="coluna_id" className="mt-1" {...register("coluna_id")}>
                        {userRole !== "colunista" && <option value="">Nenhuma (Matéria de Editoria Geral)</option>}
                        {colunas.map((col) => (
                          <option key={col.id} value={col.id}>
                            {col.nome} {col.cidade ? `(${col.cidade.nome})` : ""}
                          </option>
                        ))}
                      </Select>
                    )}
                  </div>
                )}

                <div>
                  <Label htmlFor="categoria_id">Editoria (Categoria)</Label>
                  <Select id="categoria_id" className="mt-1" {...register("categoria_id")}>
                    {categorias.map((cat) => (
                      <option key={cat.id} value={cat.id}>
                        {cat.nome}
                      </option>
                    ))}
                  </Select>
                  {errors.categoria_id && (
                    <p className="text-xs text-destructive mt-1">
                      {errors.categoria_id.message}
                    </p>
                  )}
                </div>

                {userRole === "colunista" && colunaAtual?.cidade ? (
                  <div>
                    <Label className="flex items-center gap-1.5 text-xs font-semibold">
                      <MapPin className="w-3.5 h-3.5 text-primary" /> Cidade do Artigo
                    </Label>
                    <div className="flex items-center gap-2 p-2.5 mt-1 rounded-md border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/50 text-xs">
                      <MapPin className="w-3.5 h-3.5 text-primary shrink-0" />
                      <span className="font-semibold text-slate-800 dark:text-slate-200">
                        {colunaAtual.cidade.nome} - {colunaAtual.cidade.uf}
                      </span>
                      <span className="text-[11px] text-slate-400 ml-auto">(Vinculada à sua coluna)</span>
                    </div>
                  </div>
                ) : (
                  <div>
                    <Label htmlFor="cidade_id">Cidade (Opcional)</Label>
                    <Select id="cidade_id" className="mt-1" {...register("cidade_id")}>
                      <option value="">Geral / Sem cidade específica</option>
                      {cidades.map((cid) => (
                        <option key={cid.id} value={cid.id}>
                          {cid.nome} - {cid.uf}
                        </option>
                      ))}
                    </Select>
                  </div>
                )}

                {/* Tags */}
                <div className="pt-2 border-t border-slate-100 dark:border-slate-800">
                  <Label htmlFor="tag-input" className="flex items-center gap-1.5">
                    <Tag className="w-3.5 h-3.5" /> Tags da Matéria
                  </Label>
                  <div className="flex gap-2 mt-1">
                    <Input
                      id="tag-input"
                      placeholder="Adicione tag..."
                      value={tagInput}
                      onChange={(e) => setTagInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          handleAddTag();
                        }
                      }}
                      className="text-xs"
                    />
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={handleAddTag}
                    >
                      +
                    </Button>
                  </div>

                  <div className="flex flex-wrap gap-1.5 mt-2.5">
                    {tags.map((t) => (
                      <span
                        key={t}
                        className="inline-flex items-center gap-1 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 text-xs px-2 py-0.5 rounded-full"
                      >
                        #{t}
                        <button
                          type="button"
                          onClick={() => handleRemoveTag(t)}
                          className="hover:text-destructive font-bold text-xs ml-0.5"
                        >
                          ×
                        </button>
                      </span>
                    ))}
                  </div>
                </div>
              </CardContent>
            </Card>
          </div>
        </div>
      </form>
    </div>
  );
}
