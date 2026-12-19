"use client"

import { useState } from "react"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Input } from "@/components/ui/input"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import {
  DollarSign,
  TrendingUp,
  CreditCard,
  Download,
  ExternalLink,
  Search,
  CheckCircle2,
  Clock,
  Loader2,
  Users,
  MessageCircle,
  Copy,
  Check,
  Send,
  AlertTriangle,
} from "lucide-react"

export interface AdminAssinaturaColunistaItem {
  id: string
  colunista_id: string
  valor_mensal: number
  mp_payment_id: string | null
  status: string
  forma_pagamento: string
  proximo_vencimento: string | null
  ultimo_pagamento: string | null
  created_at: string
  colunista?: {
    id: string
    nome: string
    email: string
    telefone?: string | null
    created_at: string
    status: string
  } | null
  coluna?: {
    id: string
    nome: string
    slug: string
    status: string
  } | null
  diasAtraso?: number
  diasParaVencimento?: number
  suspenderPublicacao?: boolean
  linkRenovacao?: string
  whatsappWebUrl?: string
}

export interface AdminPedidoItem {
  id: string
  anuncio_id: string
  dono_id: string
  valor_total: number
  comissao_percentual: number
  valor_comissao: number
  valor_liquido_dono: number
  forma_pagamento: string
  asaas_payment_id: string | null
  link_pagamento: string | null
  status: string
  pago_em: string | null
  created_at: string
  anuncio?: {
    id: string
    titulo: string
    inicio_em: string
    fim_em: string
    anunciante?: {
      nome: string
      email: string | null
    }
  }
  dono?: {
    id: string
    nome: string
    email: string
    asaas_wallet_id: string | null
  }
}

interface AdminFinanceiroViewProps {
  initialPedidos: AdminPedidoItem[]
  initialAssinaturas?: AdminAssinaturaColunistaItem[]
}

function formatarDataHoraBR(iso?: string | null): string {
  if (!iso) return "-"
  try {
    return new Date(iso).toLocaleString("pt-BR", {
      timeZone: "America/Sao_Paulo",
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    })
  } catch {
    return "-"
  }
}

function formatarDataSimplesBR(dateStr?: string | null): string {
  if (!dateStr) return "-"
  if (/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
    const [ano, mes, dia] = dateStr.split("-")
    return `${dia}/${mes}/${ano}`
  }
  try {
    return new Date(dateStr).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" })
  } catch {
    return dateStr
  }
}

export function AdminFinanceiroView({
  initialPedidos,
  initialAssinaturas = [],
}: AdminFinanceiroViewProps) {
  const [pedidos, setPedidos] = useState<AdminPedidoItem[]>(initialPedidos)
  const [assinaturas, setAssinaturas] = useState<AdminAssinaturaColunistaItem[]>(initialAssinaturas)
  const [busca, setBusca] = useState("")
  const [statusFiltro, setStatusFiltro] = useState<string>("todos")
  const [filtroAssinatura, setFiltroAssinatura] = useState<string>("todos")
  const [confirmandoId, setConfirmandoId] = useState<string | null>(null)
  const [confirmandoAssId, setConfirmandoAssId] = useState<string | null>(null)
  const [cobrandoApiId, setCobrandoApiId] = useState<string | null>(null)
  const [copiadoLinkId, setCopiadoLinkId] = useState<string | null>(null)
  const [avisoCobranca, setAvisoCobranca] = useState<{ tipo: "ok" | "erro"; texto: string } | null>(null)

  // Totais consolidados (Pedidos de Anúncios + Assinaturas de Colunistas)
  const totalAssinaturasPagas = assinaturas
    .filter((a) => a.status === "ativa" || Boolean(a.ultimo_pagamento))
    .reduce((acc, a) => acc + Number(a.valor_mensal || 0), 0)

  const totalAssinaturasPendentes = assinaturas
    .filter((a) => a.status === "pendente" && !a.ultimo_pagamento)
    .reduce((acc, a) => acc + Number(a.valor_mensal || 0), 0)

  const totalFaturamentoBruto =
    pedidos
      .filter((p) => p.status === "pago")
      .reduce((acc, p) => acc + Number(p.valor_total), 0) + totalAssinaturasPagas

  const totalComissaoPlataforma =
    pedidos
      .filter((p) => p.status === "pago")
      .reduce((acc, p) => acc + Number(p.valor_comissao), 0) + totalAssinaturasPagas

  const totalRepasseColunistas = pedidos
    .filter((p) => p.status === "pago")
    .reduce((acc, p) => acc + Number(p.valor_liquido_dono), 0)

  const totalPendente =
    pedidos
      .filter((p) => p.status === "pendente")
      .reduce((acc, p) => acc + Number(p.valor_total), 0) + totalAssinaturasPendentes

  const handleConfirmarManual = async (pedidoId: string) => {
    if (!confirm("Deseja confirmar manualmente o pagamento deste pedido e ativar o anúncio?")) {
      return
    }

    try {
      setConfirmandoId(pedidoId)
      const res = await fetch(`/api/pedidos/${pedidoId}/confirmar-manual`, {
        method: "POST",
      })

      const json = await res.json()
      if (!res.ok) {
        throw new Error(json.error || "Erro ao confirmar pagamento")
      }

      setPedidos((prev) =>
        prev.map((p) =>
          p.id === pedidoId
            ? { ...p, status: "pago", pago_em: new Date().toISOString() }
            : p
        )
      )
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Erro desconhecido"
      alert(msg)
    } finally {
      setConfirmandoId(null)
    }
  }

  const exportarCSV = () => {
    const cabecalho = [
      "ID Pedido",
      "Data Criação",
      "Campanha",
      "Anunciante",
      "Colunista / Dono",
      "Valor Bruto (R$)",
      "Comissão (%)",
      "Comissão Plataforma (R$)",
      "Líquido Colunista (R$)",
      "Forma Pagamento",
      "Status",
      "Data Pagamento",
      "Asaas Payment ID",
    ]

    const linhas = pedidos.map((p) => [
      p.id,
      new Date(p.created_at).toLocaleDateString("pt-BR"),
      `"${p.anuncio?.titulo || "Anúncio"}"`,
      `"${p.anuncio?.anunciante?.nome || "-"}"`,
      `"${p.dono?.nome || "-"}"`,
      Number(p.valor_total).toFixed(2),
      p.comissao_percentual,
      Number(p.valor_comissao).toFixed(2),
      Number(p.valor_liquido_dono).toFixed(2),
      p.forma_pagamento,
      p.status,
      p.pago_em ? new Date(p.pago_em).toLocaleDateString("pt-BR") : "-",
      p.asaas_payment_id || "-",
    ])

    const csvContent =
      "data:text/csv;charset=utf-8," +
      [cabecalho.join(";"), ...linhas.map((e) => e.join(";"))].join("\n")

    const encodedUri = encodeURI(csvContent)
    const link = document.createElement("a")
    link.setAttribute("href", encodedUri)
    link.setAttribute(
      "download",
      `relatorio_financeiro_portal_empire_${new Date().toISOString().slice(0, 10)}.csv`
    )
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
  }

  const handleCopiarLinkRenovacao = async (ass: AdminAssinaturaColunistaItem) => {
    if (!ass.linkRenovacao) return
    try {
      await navigator.clipboard.writeText(ass.linkRenovacao)
      setCopiadoLinkId(ass.id)
      setTimeout(() => setCopiadoLinkId(null), 2500)
    } catch {
      alert("Não foi possível copiar automaticamente.")
    }
  }

  const handleConfirmarAssinaturaManual = async (ass: AdminAssinaturaColunistaItem) => {
    const nome = ass.colunista?.nome || "este colunista"
    if (
      !confirm(
        `Confirmar pagamento manual de ${nome}?\n\nIsso irá marcar a assinatura como ativa, estender o vencimento por +30 dias e liberar imediatamente a publicação na coluna.`
      )
    ) {
      return
    }

    try {
      setConfirmandoAssId(ass.id)
      setAvisoCobranca(null)
      const res = await fetch(`/api/admin/assinaturas/${ass.id}/confirmar-manual`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ formaPagamento: "manual" }),
      })
      const json = await res.json()
      if (!res.ok) {
        throw new Error(json.error || "Erro ao confirmar pagamento.")
      }

      setAssinaturas((prev) =>
        prev.map((item) =>
          item.id === ass.id
            ? {
                ...item,
                status: "ativa",
                forma_pagamento: json.formaPagamento || "manual",
                proximo_vencimento: json.proximoVencimento,
                ultimo_pagamento: json.ultimoPagamento,
                diasAtraso: 0,
                diasParaVencimento: 30,
                suspenderPublicacao: false,
                coluna: item.coluna ? { ...item.coluna, status: "ativa" } : item.coluna,
              }
            : item
        )
      )
      setAvisoCobranca({
        tipo: "ok",
        texto: `Pagamento de ${nome} confirmado manualmente! Próximo vencimento: ${formatarDataSimplesBR(json.proximoVencimento)}.`,
      })
    } catch (err: unknown) {
      setAvisoCobranca({
        tipo: "erro",
        texto: err instanceof Error ? err.message : "Erro ao confirmar pagamento.",
      })
    } finally {
      setConfirmandoAssId(null)
    }
  }

  const handleDispararWhatsAppApi = async (ass: AdminAssinaturaColunistaItem) => {
    try {
      setCobrandoApiId(ass.id)
      setAvisoCobranca(null)
      const res = await fetch(`/api/admin/assinaturas/${ass.id}/cobrar`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ enviarViaApi: true }),
      })
      const json = await res.json()
      if (json.enviadoViaApi) {
        setAvisoCobranca({
          tipo: "ok",
          texto: `Cobrança enviada automaticamente no WhatsApp de ${ass.colunista?.nome || "colunista"} via ${String(json.provider || "API").toUpperCase()}.`,
        })
      } else if (json.naoConfigurado) {
        setAvisoCobranca({
          tipo: "erro",
          texto: "API automática de WhatsApp não configurada em Configurações Gerais. Abrimos a opção de WhatsApp manual.",
        })
        if (json.whatsappWebUrl) {
          window.open(json.whatsappWebUrl, "_blank", "noopener,noreferrer")
        }
      } else {
        setAvisoCobranca({
          tipo: "erro",
          texto: json.erro || "Falha ao disparar WhatsApp automático.",
        })
      }
    } catch (err) {
      setAvisoCobranca({
        tipo: "erro",
        texto: err instanceof Error ? err.message : "Erro ao cobrar colunista.",
      })
    } finally {
      setCobrandoApiId(null)
    }
  }

  const assinaturasFiltradas = assinaturas.filter((a) => {
    const termo = busca.toLowerCase()
    const nome = a.colunista?.nome?.toLowerCase() || ""
    const email = a.colunista?.email?.toLowerCase() || ""
    const colunaNome = a.coluna?.nome?.toLowerCase() || ""
    const matchBusca =
      !termo || nome.includes(termo) || email.includes(termo) || colunaNome.includes(termo)

    const atraso = a.diasAtraso ?? 0
    const matchFiltroAss =
      filtroAssinatura === "todos" ||
      (filtroAssinatura === "vencendo" && atraso <= 0 && (a.diasParaVencimento ?? 99) <= 3 && a.status === "ativa") ||
      (filtroAssinatura === "atrasada" && (a.status === "atrasada" || atraso >= 1)) ||
      (filtroAssinatura === "suspensa" && (a.suspenderPublicacao || a.coluna?.status === "suspensa")) ||
      a.status === filtroAssinatura

    const matchStatus =
      statusFiltro === "todos" ||
      (statusFiltro === "pago" && a.status === "ativa") ||
      a.status === statusFiltro
    return matchBusca && matchStatus && matchFiltroAss
  })

  const pedidosFiltrados = pedidos.filter((p) => {
    const termo = busca.toLowerCase()
    const titulo = p.anuncio?.titulo?.toLowerCase() || ""
    const anunciante = p.anuncio?.anunciante?.nome?.toLowerCase() || ""
    const dono = p.dono?.nome?.toLowerCase() || ""
    const matchBusca =
      titulo.includes(termo) || anunciante.includes(termo) || dono.includes(termo)

    const matchStatus = statusFiltro === "todos" || p.status === statusFiltro
    return matchBusca && matchStatus
  })

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Financeiro Global do Portal</h1>
          <p className="text-sm text-muted-foreground">
            Visão consolidada de faturamento, comissões retidas e repasses Asaas aos colunistas
          </p>
        </div>
        <Button onClick={exportarCSV} variant="outline" className="flex items-center gap-2">
          <Download className="h-4 w-4" />
          Exportar Relatório CSV
        </Button>
      </div>

      {/* Cards com Métricas Globais */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-xl border bg-card p-5 space-y-2">
          <div className="flex items-center justify-between text-muted-foreground">
            <span className="text-xs font-semibold uppercase tracking-wider">Faturamento Bruto</span>
            <TrendingUp className="h-4 w-4 text-emerald-600" />
          </div>
          <div className="text-2xl font-black text-slate-900 dark:text-white">
            R$ {totalFaturamentoBruto.toFixed(2)}
          </div>
          <p className="text-xs text-muted-foreground">Total transacionado e pago</p>
        </div>

        <div className="rounded-xl border bg-card p-5 space-y-2">
          <div className="flex items-center justify-between text-muted-foreground">
            <span className="text-xs font-semibold uppercase tracking-wider">Comissão da Plataforma</span>
            <DollarSign className="h-4 w-4 text-primary" />
          </div>
          <div className="text-2xl font-black text-primary">
            R$ {totalComissaoPlataforma.toFixed(2)}
          </div>
          <p className="text-xs text-muted-foreground">Receita líquida retida pelo portal</p>
        </div>

        <div className="rounded-xl border bg-card p-5 space-y-2">
          <div className="flex items-center justify-between text-muted-foreground">
            <span className="text-xs font-semibold uppercase tracking-wider">Repasse Colunistas</span>
            <CreditCard className="h-4 w-4 text-emerald-600" />
          </div>
          <div className="text-2xl font-black text-emerald-600 dark:text-emerald-400">
            R$ {totalRepasseColunistas.toFixed(2)}
          </div>
          <p className="text-xs text-muted-foreground">Repassado via Split Asaas</p>
        </div>

        <div className="rounded-xl border bg-card p-5 space-y-2">
          <div className="flex items-center justify-between text-muted-foreground">
            <span className="text-xs font-semibold uppercase tracking-wider">Aguardando Pagamento</span>
            <Clock className="h-4 w-4 text-amber-500" />
          </div>
          <div className="text-2xl font-black text-amber-600 dark:text-amber-400">
            R$ {totalPendente.toFixed(2)}
          </div>
          <p className="text-xs text-muted-foreground">Em cobrança aberta</p>
        </div>
      </div>

      {/* Seção 1: Assinaturas de Colunistas (Mensalidades) */}
      <div className="space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <h2 className="text-base font-bold flex items-center gap-2 text-slate-900 dark:text-white">
            <Users className="h-4 w-4 text-primary" />
            Assinaturas de Colunistas ({assinaturasFiltradas.length})
          </h2>
          <div className="flex flex-wrap items-center gap-3">
            <select
              value={filtroAssinatura}
              onChange={(e) => setFiltroAssinatura(e.target.value)}
              className="h-9 px-3 rounded-md border border-input bg-background text-xs font-medium"
            >
              <option value="todos">Todas as assinaturas</option>
              <option value="ativa">Ativas</option>
              <option value="vencendo">Vencendo em até 3 dias</option>
              <option value="atrasada">Em atraso</option>
              <option value="suspensa">Coluna suspensa (&ge; 3 dias)</option>
              <option value="pendente">Pendentes</option>
            </select>
            <span className="text-xs text-muted-foreground">
              Total ativo: <strong className="text-emerald-600">R$ {totalAssinaturasPagas.toFixed(2)}</strong>
            </span>
          </div>
        </div>

        {avisoCobranca && (
          <div
            className={`p-3 rounded-lg border text-xs font-medium flex items-center gap-2 ${
              avisoCobranca.tipo === "ok"
                ? "bg-emerald-50 border-emerald-200 text-emerald-800"
                : "bg-amber-50 border-amber-200 text-amber-800"
            }`}
          >
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span>{avisoCobranca.texto}</span>
          </div>
        )}

        <div className="rounded-md border bg-card overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Colunista / Coluna</TableHead>
                <TableHead>Data de Entrada</TableHead>
                <TableHead>Último Pagamento</TableHead>
                <TableHead>Próx. Vencimento</TableHead>
                <TableHead>Forma / ID MP</TableHead>
                <TableHead>Valor Mensal</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Cobrança WhatsApp</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {assinaturasFiltradas.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={8} className="h-24 text-center text-muted-foreground">
                    Nenhuma assinatura de colunista localizada.
                  </TableCell>
                </TableRow>
              ) : (
                assinaturasFiltradas.map((ass) => {
                  const atraso = ass.diasAtraso ?? 0
                  const suspensa = Boolean(ass.suspenderPublicacao || ass.coluna?.status === "suspensa")
                  return (
                    <TableRow key={ass.id}>
                      <TableCell>
                        <div className="font-medium text-sm">
                          {ass.colunista?.nome || "Colunista"}
                        </div>
                        <div className="text-xs text-muted-foreground">
                          {ass.colunista?.email || "-"}
                          {ass.coluna?.nome ? ` • ${ass.coluna.nome}` : ""}
                        </div>
                        {ass.colunista?.telefone && (
                          <div className="text-[11px] text-emerald-700 dark:text-emerald-400 font-mono">
                            WhatsApp: {ass.colunista.telefone}
                          </div>
                        )}
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground font-mono">
                        {formatarDataHoraBR(ass.colunista?.created_at || ass.created_at)}
                      </TableCell>
                      <TableCell className="text-xs font-mono text-emerald-700 dark:text-emerald-400">
                        {formatarDataHoraBR(ass.ultimo_pagamento)}
                      </TableCell>
                      <TableCell className="text-xs font-mono">
                        <div>{formatarDataSimplesBR(ass.proximo_vencimento)}</div>
                        {ass.proximo_vencimento && atraso > 0 && (
                          <div className="text-[11px] font-sans font-semibold text-red-600">
                            {atraso} {atraso === 1 ? "dia" : "dias"} em atraso
                          </div>
                        )}
                        {ass.proximo_vencimento && atraso === 0 && (
                          <div className="text-[11px] font-sans font-semibold text-amber-600">
                            Vence hoje
                          </div>
                        )}
                        {ass.proximo_vencimento && atraso < 0 && (ass.diasParaVencimento ?? 99) <= 3 && (
                          <div className="text-[11px] font-sans font-semibold text-amber-600">
                            Vence em {ass.diasParaVencimento}d
                          </div>
                        )}
                      </TableCell>
                      <TableCell className="text-xs">
                        <div className="uppercase font-semibold">{ass.forma_pagamento || "PIX"}</div>
                        {ass.mp_payment_id && (
                          <div className="text-[10px] text-muted-foreground font-mono">
                            MP #{ass.mp_payment_id}
                          </div>
                        )}
                      </TableCell>
                      <TableCell className="font-semibold text-slate-900 dark:text-white">
                        R$ {Number(ass.valor_mensal).toFixed(2)}
                      </TableCell>
                      <TableCell>
                        <div className="flex flex-col items-start gap-1">
                          <Badge
                            variant={
                              suspensa || atraso >= 1 || ass.status === "atrasada"
                                ? "destructive"
                                : ass.status === "ativa"
                                ? "default"
                                : "secondary"
                            }
                            className={
                              !suspensa && atraso <= 0 && ass.status === "ativa"
                                ? "bg-emerald-600 hover:bg-emerald-700"
                                : ""
                            }
                          >
                            {suspensa
                              ? "Suspensa (≥3d)"
                              : atraso >= 1 || ass.status === "atrasada"
                              ? `Atrasada (${atraso}d)`
                              : ass.status === "ativa"
                              ? "Ativa (Paga)"
                              : ass.status}
                          </Badge>
                        </div>
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="flex items-center justify-end gap-1.5 flex-wrap">
                          {(ass.status !== "ativa" || atraso >= 1 || suspensa || (ass.diasParaVencimento ?? 99) <= 5) && (
                            <Button
                              type="button"
                              size="sm"
                              disabled={confirmandoAssId === ass.id}
                              onClick={() => handleConfirmarAssinaturaManual(ass)}
                              title="Confirmar pagamento recebido por fora (+30 dias e desbloqueio imediato)"
                              className="h-8 gap-1 bg-blue-600 hover:bg-blue-700 text-white text-xs"
                            >
                              {confirmandoAssId === ass.id ? (
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                              ) : (
                                <CheckCircle2 className="h-3.5 w-3.5" />
                              )}
                              Confirmar Pgto (+30d)
                            </Button>
                          )}

                          {ass.whatsappWebUrl && (
                            <a
                              href={ass.whatsappWebUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              title="Abrir WhatsApp Web com mensagem e link de pagamento PIX pronto"
                            >
                              <Button
                                type="button"
                                size="sm"
                                className="h-8 gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs"
                              >
                                <MessageCircle className="h-3.5 w-3.5" />
                                Cobrar no WhatsApp
                              </Button>
                            </a>
                          )}

                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            disabled={cobrandoApiId === ass.id || !ass.colunista?.telefone}
                            onClick={() => handleDispararWhatsAppApi(ass)}
                            title={
                              ass.colunista?.telefone
                                ? "Disparar automaticamente pela API WhatsApp configurada"
                                : "Colunista sem telefone cadastrado"
                            }
                            className="h-8 px-2.5 text-xs gap-1"
                          >
                            {cobrandoApiId === ass.id ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : (
                              <Send className="h-3.5 w-3.5" />
                            )}
                            Auto
                          </Button>

                          {ass.linkRenovacao && (
                            <Button
                              type="button"
                              size="sm"
                              variant="ghost"
                              onClick={() => handleCopiarLinkRenovacao(ass)}
                              title="Copiar link direto de renovação PIX/Cartão"
                              className="h-8 px-2"
                            >
                              {copiadoLinkId === ass.id ? (
                                <Check className="h-3.5 w-3.5 text-emerald-600" />
                              ) : (
                                <Copy className="h-3.5 w-3.5" />
                              )}
                            </Button>
                          )}
                        </div>
                      </TableCell>
                    </TableRow>
                  )
                })
              )}
            </TableBody>
          </Table>
        </div>
      </div>

      {/* Tabela de Transações (Publicidade / Anúncios) */}
      <div className="space-y-4">
        <h2 className="text-base font-bold text-slate-900 dark:text-white">
          Pedidos de Publicidade &amp; Anúncios ({pedidosFiltrados.length})
        </h2>
        <div className="flex flex-col sm:flex-row items-center gap-3">
          <div className="relative flex-1 max-w-sm w-full">
            <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder="Buscar por anúncio, anunciante ou colunista..."
              value={busca}
              onChange={(e) => setBusca(e.target.value)}
              className="pl-8"
            />
          </div>
          <select
            value={statusFiltro}
            onChange={(e) => setStatusFiltro(e.target.value)}
            className="w-full sm:w-[180px] h-10 px-3 rounded-md border border-input bg-background text-sm"
          >
            <option value="todos">Todos os Status</option>
            <option value="pago">Pago</option>
            <option value="pendente">Pendente</option>
            <option value="cancelado">Cancelado</option>
            <option value="reembolsado">Reembolsado</option>
          </select>
        </div>

        <div className="rounded-md border bg-card">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Data</TableHead>
                <TableHead>Campanha / Anunciante</TableHead>
                <TableHead>Colunista</TableHead>
                <TableHead>Bruto</TableHead>
                <TableHead>Comissão Portal</TableHead>
                <TableHead>Líquido Colunista</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Ações</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {pedidosFiltrados.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={8} className="h-32 text-center text-muted-foreground">
                    Nenhum pedido localizado.
                  </TableCell>
                </TableRow>
              ) : (
                pedidosFiltrados.map((pedido) => (
                  <TableRow key={pedido.id}>
                    <TableCell className="text-xs text-muted-foreground font-mono">
                      {new Date(pedido.created_at).toLocaleDateString("pt-BR")}
                    </TableCell>
                    <TableCell>
                      <div className="font-medium text-sm">
                        {pedido.anuncio?.titulo || "Campanha"}
                      </div>
                      <div className="text-xs text-muted-foreground">
                        {pedido.anuncio?.anunciante?.nome || "-"}
                      </div>
                    </TableCell>
                    <TableCell>
                      <div className="text-sm font-medium">{pedido.dono?.nome || "Plataforma"}</div>
                      {pedido.dono?.asaas_wallet_id ? (
                        <div className="text-[10px] text-emerald-600 font-mono">
                          Wallet: {pedido.dono.asaas_wallet_id}
                        </div>
                      ) : (
                        <div className="text-[10px] text-muted-foreground">Sem subconta</div>
                      )}
                    </TableCell>
                    <TableCell className="font-semibold text-slate-900 dark:text-white">
                      R$ {Number(pedido.valor_total).toFixed(2)}
                    </TableCell>
                    <TableCell className="text-xs font-semibold text-primary">
                      R$ {Number(pedido.valor_comissao).toFixed(2)} ({pedido.comissao_percentual}%)
                    </TableCell>
                    <TableCell className="text-xs font-semibold text-emerald-600">
                      R$ {Number(pedido.valor_liquido_dono).toFixed(2)}
                    </TableCell>
                    <TableCell>
                      <Badge
                        variant={
                          pedido.status === "pago"
                            ? "default"
                            : pedido.status === "pendente"
                            ? "secondary"
                            : "outline"
                        }
                        className={
                          pedido.status === "pago" ? "bg-emerald-500 hover:bg-emerald-600" : ""
                        }
                      >
                        {pedido.status}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right space-x-1">
                      {pedido.link_pagamento && (
                        <a
                          href={pedido.link_pagamento}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center justify-center p-2 rounded hover:bg-muted text-muted-foreground hover:text-primary transition-colors"
                          title="Abrir fatura Asaas"
                        >
                          <ExternalLink className="h-4 w-4" />
                        </a>
                      )}
                      {pedido.status === "pendente" && (
                        <Button
                          variant="ghost"
                          size="sm"
                          disabled={confirmandoId === pedido.id}
                          onClick={() => handleConfirmarManual(pedido.id)}
                          className="text-xs text-emerald-600 hover:text-emerald-700 hover:bg-emerald-50 dark:hover:bg-emerald-950/30"
                        >
                          {confirmandoId === pedido.id ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <>
                              <CheckCircle2 className="h-3.5 w-3.5 mr-1" />
                              Confirmar Manual
                            </>
                          )}
                        </Button>
                      )}
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>
      </div>
    </div>
  )
}
