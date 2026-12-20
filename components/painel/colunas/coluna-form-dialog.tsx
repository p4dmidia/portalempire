"use client";

import { useState, useEffect } from "react";
import Image from "next/image";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Loader2, Upload, ImageIcon, Columns, Lock, MapPin, User } from "lucide-react";
import { slugify } from "@/lib/utils/slugify";
import type { CidadeData, ColunaData } from "@/lib/portal/queries";

export interface ColunistaOption {
  id: string;
  nome: string;
  email?: string | null;
  role?: string;
  foto_url?: string | null;
}

interface ColunaFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  coluna?: ColunaData | null;
  cidades: CidadeData[];
  userId: string;
  userRole: string;
  colunistas?: ColunistaOption[];
  onSuccess: () => void;
}

export function ColunaFormDialog({
  open,
  onOpenChange,
  coluna,
  cidades,
  userId,
  userRole,
  colunistas = [],
  onSuccess,
}: ColunaFormDialogProps) {
  const isEditing = Boolean(coluna?.id);

  const [donoId, setDonoId] = useState(userId);
  const [nome, setNome] = useState("");
  const [slug, setSlug] = useState("");
  const [cidadeId, setCidadeId] = useState("");
  const [descricao, setDescricao] = useState("");
  const [capaUrl, setCapaUrl] = useState("");
  const [donoFotoUrl, setDonoFotoUrl] = useState("");
  const [aceitaAnuncios, setAceitaAnuncios] = useState(true);
  const [status, setStatus] = useState<"pendente" | "ativa" | "suspensa">("ativa");

  const [isUploading, setIsUploading] = useState(false);
  const [isUploadingPerfil, setIsUploadingPerfil] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (coluna) {
      setDonoId(coluna.dono_id || userId);
      setNome(coluna.nome || "");
      setSlug(coluna.slug || "");
      setCidadeId(coluna.cidade_id || "");
      setDescricao(coluna.descricao || "");
      setCapaUrl(coluna.capa_url || "");
      setDonoFotoUrl(coluna.dono?.foto_url || "");
      setAceitaAnuncios(coluna.aceita_anuncios !== false);
      setStatus(coluna.status || "ativa");
    } else {
      setDonoId(userId);
      setNome("");
      setSlug("");
      setCidadeId("");
      setDescricao("");
      setCapaUrl("");
      const donoAtual = colunistas.find((c) => c.id === userId);
      setDonoFotoUrl(donoAtual?.foto_url || "");
      setAceitaAnuncios(true);
      setStatus(userRole === "admin" ? "ativa" : "pendente");
    }
    setError(null);
  }, [coluna, userId, userRole, open, colunistas]);

  const handleNomeChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value;
    setNome(val);
    if (!isEditing) {
      setSlug(slugify(val));
    }
  };

  const uploadImagemServidor = async (
    file: File,
    tipo: "capa" | "perfil"
  ): Promise<string> => {
    const formData = new FormData();
    formData.append("file", file);
    formData.append("tipo", tipo);
    formData.append("targetUserId", donoId || coluna?.dono_id || userId);

    const res = await fetch("/api/colunas/upload", {
      method: "POST",
      body: formData,
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data?.url) {
      throw new Error(data?.error || "Falha ao enviar imagem para o servidor.");
    }
    return data.url as string;
  };

  const handleUploadCapa = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > 5 * 1024 * 1024) {
      setError("A capa não pode ultrapassar 5MB.");
      return;
    }

    setIsUploading(true);
    setError(null);
    try {
      const url = await uploadImagemServidor(file, "capa");
      setCapaUrl(url);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Falha no upload";
      setError(`Erro no upload da capa: ${msg}`);
    } finally {
      setIsUploading(false);
      e.target.value = "";
    }
  };

  const handleUploadFotoPerfil = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > 5 * 1024 * 1024) {
      setError("A foto de perfil não pode ultrapassar 5MB.");
      return;
    }

    setIsUploadingPerfil(true);
    setError(null);
    try {
      const url = await uploadImagemServidor(file, "perfil");
      setDonoFotoUrl(url);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Falha no upload";
      setError(`Erro no upload da foto de perfil: ${msg}`);
    } finally {
      setIsUploadingPerfil(false);
      e.target.value = "";
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!nome.trim() || !slug.trim()) {
      setError("Nome e slug da coluna são obrigatórios.");
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const url = isEditing ? `/api/colunas/${coluna?.id}` : "/api/colunas";
      const method = isEditing ? "PUT" : "POST";

      const payload: Record<string, unknown> = {
        nome: nome.trim(),
        slug: slug.trim(),
        cidade_id: cidadeId || null,
        descricao: descricao.trim() || null,
        capa_url: capaUrl || null,
        aceita_anuncios: aceitaAnuncios,
      };

      if (userRole === "admin") {
        payload.status = status;
        if (donoId) {
          payload.dono_id = donoId;
        }
        payload.dono_foto_url = donoFotoUrl || null;
      } else if (isEditing) {
        payload.dono_foto_url = donoFotoUrl || null;
      }

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Erro ao salvar coluna.");
      }

      onSuccess();
      onOpenChange(false);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Erro ao salvar coluna.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="text-xl font-bold flex items-center gap-2">
            <Columns className="w-5 h-5 text-primary" />
            {isEditing ? "Editar Coluna" : "Criar Nova Coluna"}
          </DialogTitle>
          <DialogDescription>
            Configure sua coluna municipal ou temática. Colunistas têm espaço de destaque e monetização exclusiva.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4 my-2">
          {error && (
            <div className="p-3 bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900 rounded-lg text-red-600 dark:text-red-300 text-xs">
              {error}
            </div>
          )}

          {userRole === "admin" && colunistas.length > 0 && (
            <div className="space-y-1.5">
              <Label htmlFor="col_dono">Colunista Responsável pela Coluna *</Label>
              <select
                id="col_dono"
                value={donoId}
                onChange={(e) => {
                  const novoId = e.target.value;
                  setDonoId(novoId);
                  const selecionado = colunistas.find((c) => c.id === novoId);
                  setDonoFotoUrl(selecionado?.foto_url || "");
                }}
                className="w-full h-10 px-3 rounded-md border border-input bg-background text-sm"
              >
                {colunistas.map((colUser) => (
                  <option key={colUser.id} value={colUser.id}>
                    {colUser.nome}
                    {colUser.email ? ` (${colUser.email})` : ""}
                    {colUser.role ? ` — ${colUser.role.toUpperCase()}` : ""}
                  </option>
                ))}
              </select>
              <p className="text-[11px] text-slate-500">
                Define qual usuário aparece como autor oficial desta coluna e pode publicar matérias nela.
              </p>
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <Label htmlFor="col_nome">Nome da Coluna *</Label>
              <Input
                id="col_nome"
                placeholder="Ex: Cotia em Foco, Bastidores da Política"
                value={nome}
                onChange={handleNomeChange}
                required
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="col_slug">Slug (URL amigável) *</Label>
              <Input
                id="col_slug"
                placeholder="cotia-em-foco"
                value={slug}
                onChange={(e) => setSlug(slugify(e.target.value))}
                required
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <Label htmlFor="col_cidade">Cidade de Referência</Label>
              {userRole !== "admin" && isEditing && cidadeId && (
                <span className="text-[11px] text-amber-600 dark:text-amber-400 font-semibold flex items-center gap-1">
                  <Lock className="w-3 h-3" /> Cidade Licenciada
                </span>
              )}
            </div>
            {userRole !== "admin" && isEditing && cidadeId ? (
              <div className="space-y-1">
                <div className="flex items-center gap-2 p-2.5 rounded-md border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/50 text-sm">
                  <MapPin className="w-4 h-4 text-primary shrink-0" />
                  <span className="font-semibold text-slate-800 dark:text-slate-200">
                    {cidades.find((c) => c.id === cidadeId)?.nome || "Cidade"} -{" "}
                    {cidades.find((c) => c.id === cidadeId)?.uf || ""}
                  </span>
                  <span className="text-xs text-slate-400 ml-auto">(Fixada pela Licença)</span>
                </div>
                <p className="text-[11px] text-slate-500">
                  Sua coluna está vinculada à cidade oficial da sua licença. Para transferir para outra localidade, solicite à administração do portal.
                </p>
              </div>
            ) : (
              <select
                id="col_cidade"
                value={cidadeId}
                onChange={(e) => setCidadeId(e.target.value)}
                className="w-full h-10 px-3 rounded-md border border-input bg-background text-sm"
              >
                <option value="">Geral / Sem cidade específica</option>
                {cidades.map((cid) => (
                  <option key={cid.id} value={cid.id}>
                    {cid.nome} - {cid.uf}
                  </option>
                ))}
              </select>
            )}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="col_desc">Descrição / Linha Editorial</Label>
            <Textarea
              id="col_desc"
              placeholder="Apresente sua coluna e os temas que aborda para os leitores..."
              value={descricao}
              onChange={(e) => setDescricao(e.target.value)}
              rows={3}
              maxLength={500}
            />
            <p className="text-[11px] text-slate-400 text-right">
              {descricao.length}/500 caracteres
            </p>
          </div>

          {/* Foto de Perfil do Colunista (Avatar) */}
          {((userRole === "admin" && Boolean(donoId)) || (isEditing && Boolean(coluna?.dono_id))) && (
            <div className="space-y-2 pt-2 border-t border-slate-100 dark:border-slate-800">
              <div>
                <Label className="text-xs font-semibold">
                  Foto de Perfil do Colunista
                  {(() => {
                    const nomeDono =
                      colunistas.find((c) => c.id === donoId)?.nome ||
                      coluna?.dono?.nome;
                    return nomeDono ? ` (${nomeDono})` : "";
                  })()}
                </Label>
                <p className="text-[11px] text-slate-500 leading-tight mt-0.5">
                  Foto redonda exibida nos cards do carrossel de colunistas, assinatura das matérias e cabeçalho da coluna.
                </p>
              </div>
              <div className="flex items-center gap-4">
                <label
                  htmlFor="upload-foto-dono-coluna"
                  className="relative w-16 h-16 rounded-full overflow-hidden bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 flex items-center justify-center shrink-0 cursor-pointer hover:opacity-90 transition-opacity"
                  title="Clique para enviar foto de perfil"
                >
                  {donoFotoUrl ? (
                    <Image
                      src={donoFotoUrl}
                      alt={coluna?.dono?.nome || "Colunista"}
                      fill
                      className="object-cover"
                    />
                  ) : (
                    <User className="w-7 h-7 text-slate-400" />
                  )}
                </label>

                <div className="flex flex-wrap items-center gap-2">
                  <Label
                    htmlFor="upload-foto-dono-coluna"
                    className="inline-flex items-center justify-center gap-2 cursor-pointer bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 px-3 py-2 rounded-lg text-xs font-semibold transition-colors"
                  >
                    {isUploadingPerfil ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Upload className="w-3.5 h-3.5" />
                    )}
                    {isUploadingPerfil ? "Enviando Foto..." : "Enviar Foto de Perfil"}
                  </Label>
                  {donoFotoUrl && (
                    <button
                      type="button"
                      onClick={() => setDonoFotoUrl("")}
                      className="text-xs text-red-500 hover:underline px-1"
                    >
                      Remover
                    </button>
                  )}
                </div>

                <input
                  id="upload-foto-dono-coluna"
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={handleUploadFotoPerfil}
                  disabled={isUploadingPerfil}
                />
              </div>
            </div>
          )}

          {/* Imagem de Capa / Banner */}
          <div className="space-y-2 pt-2 border-t border-slate-100 dark:border-slate-800">
            <div>
              <Label className="text-xs font-semibold">Banner Institucional Fixo da Coluna (Identidade Visual Oficial)</Label>
              <p className="text-[11px] text-slate-500 leading-tight mt-0.5">
                Esta é a marca visual permanente da sua coluna (recomendado: 1200x400 a 1920x600 px). Ela fica fixa no topo da sua página e no cabeçalho dos seus artigos, sendo independente das fotos de cada matéria.
              </p>
            </div>
            <label
              htmlFor="upload-capa-coluna"
              className="relative aspect-[21/9] w-full rounded-xl overflow-hidden bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 flex items-center justify-center cursor-pointer hover:opacity-95 transition-opacity"
              title="Clique aqui para selecionar a imagem de capa"
            >
              {capaUrl ? (
                <Image
                  src={capaUrl}
                  alt="Capa da Coluna"
                  fill
                  className="object-cover"
                />
              ) : (
                <div className="text-center p-4 text-slate-400">
                  <ImageIcon className="w-8 h-8 mx-auto mb-1 opacity-50" />
                  <span className="text-xs">Nenhum banner selecionado (clique para enviar)</span>
                </div>
              )}
            </label>

            <Label
              htmlFor="upload-capa-coluna"
              className="w-full inline-flex items-center justify-center gap-2 cursor-pointer bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 py-2 rounded-lg text-xs font-semibold transition-colors"
            >
              {isUploading ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Upload className="w-3.5 h-3.5" />
              )}
              {isUploading ? "Enviando Capa..." : "Fazer Upload de Capa"}
            </Label>
            <input
              id="upload-capa-coluna"
              type="file"
              accept="image/*"
              className="hidden"
              onChange={handleUploadCapa}
              disabled={isUploading}
            />
          </div>

          {/* Opções e Status */}
          <div className="p-4 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <Label className="font-semibold text-sm">Aceita Anúncios Locais</Label>
                <p className="text-xs text-slate-500">
                  Habilita espaços de publicidade e split de pagamento na sua coluna.
                </p>
              </div>
              <Switch checked={aceitaAnuncios} onCheckedChange={setAceitaAnuncios} />
            </div>

            {userRole === "admin" && (
              <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-1.5">
                <Label htmlFor="admin_status">Status da Coluna (Admin)</Label>
                <select
                  id="admin_status"
                  value={status}
                  onChange={(e) => setStatus(e.target.value as "pendente" | "ativa" | "suspensa")}
                  className="w-full h-9 px-3 rounded-md border border-input bg-background text-xs font-medium"
                >
                  <option value="ativa">Ativa (Aprovada e visível)</option>
                  <option value="pendente">Pendente (Aguardando moderação)</option>
                  <option value="suspensa">Suspensa (Oculta temporariamente)</option>
                </select>
              </div>
            )}
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={loading}
            >
              Cancelar
            </Button>
            <Button type="submit" disabled={loading}>
              {loading ? (
                <>
                  <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                  Salvando...
                </>
              ) : isEditing ? (
                "Salvar Alterações"
              ) : (
                "Criar Coluna"
              )}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
