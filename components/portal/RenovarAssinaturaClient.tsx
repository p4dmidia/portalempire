"use client";

import { useEffect, useState, useCallback } from "react";
import Link from "next/link";
import {
  CheckCircle2,
  Copy,
  Check,
  CreditCard,
  QrCode,
  AlertTriangle,
  Clock,
  Loader2,
  RefreshCw,
  ShieldCheck,
  ArrowRight,
  Lock,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { formatarDataBR, type SituacaoVencimento } from "@/lib/colunista/cobranca-datas";

interface DadosRenovacao {
  colunista: {
    id: string;
    nome: string;
    email: string;
    temCpfCnpj: boolean;
    status: string;
  };
  coluna: {
    id: string;
    nome: string;
    slug: string;
    status: string;
  } | null;
  assinatura: {
    id: string;
    status: string;
    valor_mensal: number;
    proximo_vencimento: string | null;
    ultimo_pagamento: string | null;
    forma_pagamento: string | null;
  } | null;
  valorMensalidade: number;
  situacao: SituacaoVencimento;
}

interface RenovarAssinaturaClientProps {
  token: string;
  initialData: DadosRenovacao | null;
  initialError?: string | null;
  retornoStatus?: string | null;
  retornoPaymentId?: string | null;
}

export function RenovarAssinaturaClient({
  token,
  initialData,
  initialError,
  retornoStatus,
  retornoPaymentId,
}: RenovarAssinaturaClientProps) {
  const [dados, setDados] = useState<DadosRenovacao | null>(initialData);
  const [erro, setErro] = useState<string | null>(initialError || null);
  const [cpfCnpj, setCpfCnpj] = useState("");
  const [gerando, setGerando] = useState<"pix" | "cartao" | null>(null);
  const [pixData, setPixData] = useState<{
    paymentId: string;
    qrCode: string;
    qrCodeBase64: string | null;
    ticketUrl: string | null;
  } | null>(null);
  const [copiado, setCopiado] = useState(false);
  const [verificando, setVerificando] = useState(false);
  const [pagoConfirmado, setPagoConfirmado] = useState(false);

  const recarregarDados = useCallback(async () => {
    try {
      const res = await fetch(`/api/colunista/renovar?token=${encodeURIComponent(token)}`, {
        cache: "no-store",
      });
      if (res.ok) {
        const json = await res.json();
        setDados(json);
      }
    } catch {
      // ignora erro de atualização visual
    }
  }, [token]);

  const verificarPagamento = useCallback(
    async (paymentIdToCheck: string) => {
      if (!paymentIdToCheck) return false;
      setVerificando(true);
      try {
        const res = await fetch(
          `/api/checkout/colunista/status?paymentId=${encodeURIComponent(paymentIdToCheck)}&colunistaId=${encodeURIComponent(dados?.colunista.id || "")}`,
          { cache: "no-store" }
        );
        const json = await res.json();
        if (json.aprovado) {
          setPagoConfirmado(true);
          await recarregarDados();
          return true;
        }
        return false;
      } catch {
        return false;
      } finally {
        setVerificando(false);
      }
    },
    [dados?.colunista.id, recarregarDados]
  );

  // Caso retorne do Checkout Pro (Cartão) com payment_id / collection_id
  useEffect(() => {
    if (retornoPaymentId && !pagoConfirmado) {
      verificarPagamento(retornoPaymentId);
    } else if (retornoStatus === "sucesso" && !pagoConfirmado) {
      setPagoConfirmado(true);
    }
  }, [retornoPaymentId, retornoStatus, pagoConfirmado, verificarPagamento]);

  // Polling automático do PIX a cada 4 segundos
  useEffect(() => {
    if (!pixData?.paymentId || pagoConfirmado) return;
    const interval = setInterval(() => {
      verificarPagamento(pixData.paymentId);
    }, 4000);
    return () => clearInterval(interval);
  }, [pixData?.paymentId, pagoConfirmado, verificarPagamento]);

  const handleGerarPagamento = async (metodo: "pix" | "cartao") => {
    setErro(null);
    setGerando(metodo);
    try {
      const res = await fetch("/api/colunista/renovar", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          token,
          metodo,
          cpfCnpj: cpfCnpj.trim() || undefined,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json.error || "Não foi possível gerar o pagamento.");
      }

      if (metodo === "pix" && json.pix) {
        setPixData({
          paymentId: json.paymentId,
          qrCode: json.pix.qrCode,
          qrCodeBase64: json.pix.qrCodeBase64,
          ticketUrl: json.pix.ticketUrl,
        });
      } else if (metodo === "cartao" && json.initPoint) {
        window.location.href = json.initPoint;
      }
    } catch (err) {
      setErro(err instanceof Error ? err.message : "Erro ao gerar pagamento.");
    } finally {
      setGerando(null);
    }
  };

  const handleCopiarPix = async () => {
    if (!pixData?.qrCode) return;
    try {
      await navigator.clipboard.writeText(pixData.qrCode);
      setCopiado(true);
      setTimeout(() => setCopiado(false), 3000);
    } catch {
      // fallback ignorado
    }
  };

  if (!dados) {
    return (
      <div className="max-w-lg mx-auto bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 shadow-sm text-center space-y-4">
        <div className="w-12 h-12 rounded-full bg-red-50 text-red-600 flex items-center justify-center mx-auto">
          <AlertTriangle className="w-6 h-6" />
        </div>
        <h1 className="text-xl font-bold text-slate-900">Link de Renovação Inválido</h1>
        <p className="text-sm text-slate-600">
          {erro || "Não foi possível localizar sua assinatura a partir deste link."}
        </p>
        <Link href="/login">
          <Button className="mt-2 gap-2">
            Acessar Painel do Colunista <ArrowRight className="w-4 h-4" />
          </Button>
        </Link>
      </div>
    );
  }

  const { colunista, coluna, assinatura, valorMensalidade, situacao } = dados;
  const colunaSuspensa = coluna?.status === "suspensa" || situacao.suspenderPublicacao;

  return (
    <div className="max-w-2xl mx-auto space-y-5">
      <div className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 shadow-sm space-y-6">
        {/* Cabeçalho */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-5">
          <div>
            <span className="text-xs font-bold uppercase tracking-wider text-amber-600">
              Renovação de Assinatura • Colunista Oficial
            </span>
            <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 mt-1">
              Olá, {colunista.nome}
            </h1>
            {coluna && (
              <p className="text-sm text-slate-500">
                Coluna: <strong className="text-slate-700">{coluna.nome}</strong>
              </p>
            )}
          </div>

          <div className="bg-slate-50 border border-slate-200 rounded-xl px-4 py-2.5 text-left sm:text-right shrink-0">
            <div className="text-[11px] uppercase font-semibold text-slate-500">
              Valor da Mensalidade
            </div>
            <div className="text-2xl font-black text-slate-900">
              R$ {valorMensalidade.toFixed(2).replace(".", ",")}
            </div>
          </div>
        </div>

        {/* Confirmação de Pagamento */}
        {pagoConfirmado ? (
          <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-6 text-center space-y-4">
            <div className="w-14 h-14 bg-emerald-600 text-white rounded-full flex items-center justify-center mx-auto">
              <CheckCircle2 className="w-8 h-8" />
            </div>
            <div>
              <h2 className="text-xl font-bold text-emerald-900">
                Pagamento Confirmado!
              </h2>
              <p className="text-sm text-emerald-800 mt-1">
                Sua assinatura foi renovada e sua coluna está{" "}
                <strong>ativa para novas publicações</strong>.
              </p>
              {assinatura?.proximo_vencimento && (
                <p className="text-xs text-emerald-700 mt-2 font-medium">
                  Novo vencimento: {formatarDataBR(assinatura.proximo_vencimento)}
                </p>
              )}
            </div>
            <div className="pt-2 flex flex-wrap justify-center gap-3">
              <Link href="/painel/colunista/artigos/novo">
                <Button className="bg-emerald-600 hover:bg-emerald-700 text-white gap-2">
                  Escrever Novo Artigo <ArrowRight className="w-4 h-4" />
                </Button>
              </Link>
              <Link href="/painel/colunista/dashboard">
                <Button variant="outline">Ir para o Painel</Button>
              </Link>
            </div>
          </div>
        ) : (
          <>
            {/* Status do Vencimento */}
            <div
              className={`rounded-xl p-4 border flex items-start gap-3 ${
                colunaSuspensa
                  ? "bg-red-50 border-red-200 text-red-900"
                  : situacao.diasAtraso > 0
                  ? "bg-amber-50 border-amber-200 text-amber-900"
                  : situacao.diasAtraso === 0
                  ? "bg-amber-50 border-amber-200 text-amber-900"
                  : "bg-slate-50 border-slate-200 text-slate-800"
              }`}
            >
              {colunaSuspensa ? (
                <Lock className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
              ) : (
                <Clock className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
              )}
              <div className="text-sm space-y-1">
                <div className="font-bold">
                  {colunaSuspensa
                    ? `Publicação suspensa (${situacao.diasAtraso} dias de atraso)`
                    : situacao.diasAtraso > 0
                    ? `Mensalidade vencida há ${situacao.diasAtraso} ${
                        situacao.diasAtraso === 1 ? "dia" : "dias"
                      }`
                    : situacao.diasAtraso === 0 && assinatura?.proximo_vencimento
                    ? "Sua mensalidade vence hoje"
                    : assinatura?.proximo_vencimento
                    ? `Vencimento em ${situacao.diasParaVencimento} ${
                        situacao.diasParaVencimento === 1 ? "dia" : "dias"
                      }`
                    : "Mensalidade aguardando pagamento"}
                </div>
                <p className="text-xs opacity-90">
                  {assinatura?.proximo_vencimento && (
                    <>
                      Vencimento: <strong>{formatarDataBR(assinatura.proximo_vencimento)}</strong>.{" "}
                    </>
                  )}
                  {colunaSuspensa
                    ? "Assim que o pagamento for compensado via PIX, sua coluna volta ao ar e a publicação é liberada no mesmo instante."
                    : "Após 3 dias de atraso, a publicação de novas matérias é suspensa automaticamente até a regularização."}
                </p>
              </div>
            </div>

            {erro && (
              <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-red-700 text-sm font-medium">
                {erro}
              </div>
            )}

            {/* Campo CPF opcional se ainda não cadastrado */}
            {!colunista.temCpfCnpj && !pixData && (
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-700">
                  CPF ou CNPJ (opcional, agiliza a emissão do PIX)
                </label>
                <Input
                  value={cpfCnpj}
                  onChange={(e) => setCpfCnpj(e.target.value)}
                  placeholder="000.000.000-00"
                />
              </div>
            )}

            {/* Tela de QR Code PIX gerado */}
            {pixData ? (
              <div className="border border-emerald-200 bg-emerald-50/40 rounded-2xl p-5 space-y-4 text-center">
                <div className="flex items-center justify-center gap-2 text-emerald-800 font-bold">
                  <QrCode className="w-5 h-5" />
                  Escaneie ou copie o código PIX abaixo
                </div>

                {pixData.qrCodeBase64 && (
                  <div className="bg-white p-3 rounded-xl border border-slate-200 inline-block mx-auto">
                    <img
                      src={`data:image/png;base64,${pixData.qrCodeBase64}`}
                      alt="QR Code PIX"
                      className="w-48 h-48 mx-auto"
                    />
                  </div>
                )}

                <div className="space-y-2 text-left">
                  <label className="text-xs font-semibold text-slate-600 block">
                    PIX Copia e Cola:
                  </label>
                  <div className="flex gap-2">
                    <Input
                      readOnly
                      value={pixData.qrCode}
                      className="font-mono text-xs bg-white"
                    />
                    <Button
                      type="button"
                      onClick={handleCopiarPix}
                      className="shrink-0 gap-1.5"
                    >
                      {copiado ? (
                        <>
                          <Check className="w-4 h-4" /> Copiado
                        </>
                      ) : (
                        <>
                          <Copy className="w-4 h-4" /> Copiar
                        </>
                      )}
                    </Button>
                  </div>
                </div>

                <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-2 border-t border-emerald-200/70">
                  <span className="text-xs text-emerald-800 flex items-center gap-1.5">
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    Aguardando confirmação automática...
                  </span>
                  <div className="flex gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={verificando}
                      onClick={() => verificarPagamento(pixData.paymentId)}
                      className="gap-1.5 bg-white"
                    >
                      <RefreshCw
                        className={`w-3.5 h-3.5 ${verificando ? "animate-spin" : ""}`}
                      />
                      Já paguei, verificar agora
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => setPixData(null)}
                    >
                      Trocar forma
                    </Button>
                  </div>
                </div>
              </div>
            ) : (
              /* Botões de Pagamento */
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                <Button
                  type="button"
                  size="lg"
                  disabled={gerando !== null}
                  onClick={() => handleGerarPagamento("pix")}
                  className="h-14 bg-emerald-600 hover:bg-emerald-700 text-white font-bold gap-2 shadow-sm"
                >
                  {gerando === "pix" ? (
                    <Loader2 className="w-5 h-5 animate-spin" />
                  ) : (
                    <QrCode className="w-5 h-5" />
                  )}
                  Pagar com PIX Agora
                </Button>

                <Button
                  type="button"
                  size="lg"
                  variant="outline"
                  disabled={gerando !== null}
                  onClick={() => handleGerarPagamento("cartao")}
                  className="h-14 border-slate-300 font-bold gap-2 bg-white hover:bg-slate-50"
                >
                  {gerando === "cartao" ? (
                    <Loader2 className="w-5 h-5 animate-spin" />
                  ) : (
                    <CreditCard className="w-5 h-5 text-blue-600" />
                  )}
                  Cartão / Saldo MP
                </Button>
              </div>
            )}

            <div className="flex items-center justify-center gap-2 text-xs text-slate-500 pt-2">
              <ShieldCheck className="w-4 h-4 text-emerald-600" />
              Pagamento processado com segurança pelo Mercado Pago • Liberação automática 24h
            </div>
          </>
        )}
      </div>
    </div>
  );
}
