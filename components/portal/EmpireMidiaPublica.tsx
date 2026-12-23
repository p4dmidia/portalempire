"use client";

import { usePathname } from "next/navigation";
import { BlocoTvAoVivoHome } from "@/components/portal/BlocoTvAoVivoHome";
import { CardRadioAoVivo } from "@/components/portal/CardRadioAoVivo";
import { CarrosselEmpireFlix } from "@/components/portal/CarrosselEmpireFlix";
import { TalentosFaixaHome } from "@/components/portal/talentos/TalentosFaixaHome";
import { TotensFaixaHome } from "@/components/portal/totens/TotensFaixaHome";
import { SitesParceirosFaixa } from "@/components/portal/SitesParceirosFaixa";

/**
 * Seção multimídia unificada exibida no final de todas as telas públicas do portal:
 * 1. TV Empire Ao Vivo (Transmissão em vídeo com player oficial)
 * 2. Rádio Empire Ao Vivo (Player de streaming de áudio)
 * 3. Card dos Apresentadores da Empire Flix (Carrossel estilo Netflix com fotos e links)
 * 4. Card dos Talentos & Influenciadores Empire
 * 5. Card dos Totens de Mídia Digital Empire
 */
export function EmpireMidiaPublica() {
  const pathname = usePathname();

  // Ocultar em telas de checkout e finalização de compra
  if (pathname?.startsWith("/checkout")) {
    return null;
  }

  return (
    <section aria-label="Mídia Oficial Empire" className="mt-12 space-y-6">
      {/* 1. TV Ao Vivo — Transmissão da TV Empire */}
      <BlocoTvAoVivoHome />

      {/* 2. Rádio Ao Vivo — Transmissão Oficial */}
      <CardRadioAoVivo />

      {/* 3. Carrossel dos Apresentadores EmpireFlix */}
      <CarrosselEmpireFlix />

      {/* 4. Card dos Influenciadores & Celebridades (Logo abaixo da EmpireFlix) */}
      <TalentosFaixaHome />

      {/* 5. Card dos Totens de Mídia Exterior (Logo abaixo dos Talentos) */}
      <TotensFaixaHome />

      {/* 6. Card dos Sites Parceiros do Portal Empire (Logo abaixo dos Totens) */}
      <SitesParceirosFaixa />
    </section>
  );
}
