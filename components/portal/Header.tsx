"use client";

import { useState, useRef, useEffect } from "react";
import Link from "next/link";
import Image from "next/image";
import { usePathname, useRouter } from "next/navigation";
import type { CategoriaData, CidadeData, PortalData } from "@/lib/portal/queries";
import { Search, Menu, X, ChevronDown, Tag, ShoppingBag, BookOpen, Tv, Radio, Star, Check } from "lucide-react";
import { WidgetClimaHeader } from "@/components/portal/WidgetClimaHeader";

const TEMAS_EDITORIAIS = [
  { nome: "Empreendedorismo", slug: "empreendedorismo" },
  { nome: "Negócios", slug: "negocios" },
  { nome: "Agronegócio", slug: "agronegocio" },
  { nome: "Saúde", slug: "saude" },
  { nome: "Educação", slug: "educacao" },
];

interface HeaderProps {
  portal: PortalData | null;
  categorias: CategoriaData[];
  cidades: CidadeData[];
}

export function Header({ portal, categorias, cidades }: HeaderProps) {
  const router = useRouter();
  const pathname = usePathname();
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const searchInputRef = useRef<HTMLInputElement>(null);
  const [isTemasDropdownOpen, setIsTemasDropdownOpen] = useState(false);
  const temasDropdownRef = useRef<HTMLDivElement>(null);

  // Fecha dropdowns ao mudar de rota
  useEffect(() => {
    setIsMobileMenuOpen(false);
    setIsSearchOpen(false);
    setIsTemasDropdownOpen(false);
  }, [pathname]);

  // Fecha menu dropdown de temas ao clicar fora
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (temasDropdownRef.current && !temasDropdownRef.current.contains(event.target as Node)) {
        setIsTemasDropdownOpen(false);
      }
    };
    if (isTemasDropdownOpen) {
      document.addEventListener("mousedown", handleClickOutside);
    }
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, [isTemasDropdownOpen]);

  // Foca no input quando abre busca
  useEffect(() => {
    if (isSearchOpen) {
      setTimeout(() => searchInputRef.current?.focus(), 100);
    }
  }, [isSearchOpen]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!searchQuery.trim()) return;
    router.push(`/busca?q=${encodeURIComponent(searchQuery.trim())}`);
    setIsSearchOpen(false);
  };

  const handleScrollTo = (id: string, e: React.MouseEvent) => {
    setIsMobileMenuOpen(false);
    if (pathname === "/") {
      e.preventDefault();
      const el = document.getElementById(id);
      if (el) {
        el.scrollIntoView({ behavior: "smooth", block: "start" });
      }
    }
  };

  // Outras categorias que vão para o dropdown "+ Mais"
  const catMais = categorias.filter(
    (c) =>
      c.slug !== "noticias" &&
      c.slug !== "politica" &&
      c.slug !== "economia" &&
      c.slug !== "cidades" &&
      c.slug !== "policia" &&
      c.slug !== "esportes" &&
      !c.pai_id // apenas categorias raiz no menu Mais
  );

  const cidadesDestaque = cidades.filter((c) => c.destaque_menu).slice(0, 8);

  return (
    <header className="sticky top-0 z-50 bg-[#111622] text-white shadow-lg">
      {/* 1. Barra Principal de Navegação (Fixa no Topo, 58px) */}
      <div className="bg-[#111622] text-white border-t-[3px] border-[#c8102e]">
        <div className="max-w-[1440px] w-full mx-auto px-2.5 sm:px-4 flex items-center justify-between gap-1.5 xl:gap-3 h-[58px]">
          {/* Logo */}
          <Link href="/" className="inline-flex items-center shrink-0 py-1 mr-1">
            <Image
              src={portal?.logo_url || "/logo.png"}
              alt={portal?.nome || "Empire Cidades — Portal de Notícias"}
              width={160}
              height={50}
              className="h-8 sm:h-9 w-auto object-contain"
              priority
            />
          </Link>

        {/* 2. Navegação Desktop (Estilo Magazine Exato) */}
        <nav className="hidden lg:flex items-center gap-0.5 xl:gap-1.5 2xl:gap-2 h-full flex-nowrap shrink-0">
          {/* Início */}
          <Link
            href="/"
            className={`relative flex items-center h-full px-1.5 xl:px-2 2xl:px-2.5 text-[11.5px] xl:text-[12px] 2xl:text-[12.5px] font-bold uppercase tracking-wider text-slate-100 hover:text-white transition-colors whitespace-nowrap group ${
              pathname === "/" ? "text-white" : ""
            }`}
          >
            <span>Início</span>
            <span
              className={`absolute bottom-0 left-1 right-1 h-[3px] bg-[#c8102e] transition-transform duration-200 ${
                pathname === "/" ? "scale-x-100" : "scale-x-0 group-hover:scale-x-100"
              }`}
            />
          </Link>

          {/* Notícias com Dropdown */}
          <div className="relative h-full flex items-center group">
            <Link
              href="/categoria/noticias"
              className="relative flex items-center gap-0.5 h-full px-1.5 xl:px-2 2xl:px-2.5 text-[11.5px] xl:text-[12px] 2xl:text-[12.5px] font-bold uppercase tracking-wider text-slate-100 hover:text-white transition-colors whitespace-nowrap"
            >
              <span>Notícias</span>
              <ChevronDown className="w-3 h-3 text-slate-400 group-hover:text-white group-hover:rotate-180 transition-transform duration-200" />
              <span className="absolute bottom-0 left-1 right-1 h-[3px] bg-[#c8102e] scale-x-0 group-hover:scale-x-100 transition-transform duration-200" />
            </Link>

            {/* Dropdown Notícias */}
            <div className="absolute top-full left-0 hidden group-hover:block bg-white text-slate-900 min-w-[210px] rounded-b-xl shadow-2xl border border-slate-100 py-2 z-50 animate-in fade-in slide-in-from-top-1 duration-150">
              <Link
                href="/categoria/geral"
                className="block px-4 py-2 text-[13px] font-semibold text-slate-800 hover:text-[#c8102e] hover:bg-slate-50 transition-colors"
              >
                Geral
              </Link>
              <Link
                href="/categoria/brasil"
                className="block px-4 py-2 text-[13px] font-semibold text-slate-800 hover:text-[#c8102e] hover:bg-slate-50 transition-colors"
              >
                Brasil
              </Link>
              <Link
                href="/categoria/internacional"
                className="block px-4 py-2 text-[13px] font-semibold text-slate-800 hover:text-[#c8102e] hover:bg-slate-50 transition-colors"
              >
                Internacional
              </Link>
            </div>
          </div>

          {/* Política com Dropdown */}
          <div className="relative h-full flex items-center group">
            <Link
              href="/categoria/politica"
              className="relative flex items-center gap-0.5 h-full px-1.5 xl:px-2 2xl:px-2.5 text-[11.5px] xl:text-[12px] 2xl:text-[12.5px] font-bold uppercase tracking-wider text-slate-100 hover:text-white transition-colors whitespace-nowrap"
            >
              <span>Política</span>
              <ChevronDown className="w-3 h-3 text-slate-400 group-hover:text-white group-hover:rotate-180 transition-transform duration-200" />
              <span className="absolute bottom-0 left-1 right-1 h-[3px] bg-[#c8102e] scale-x-0 group-hover:scale-x-100 transition-transform duration-200" />
            </Link>

            <div className="absolute top-full left-0 hidden group-hover:block bg-white text-slate-900 min-w-[200px] rounded-b-xl shadow-2xl border border-slate-100 py-2 z-50">
              <Link
                href="/categoria/governo"
                className="block px-4 py-2 text-[13px] font-semibold text-slate-800 hover:text-[#c8102e] hover:bg-slate-50 transition-colors"
              >
                Governo & Gestão
              </Link>
              <Link
                href="/categoria/politica"
                className="block px-4 py-2 text-[13px] font-semibold text-slate-800 hover:text-[#c8102e] hover:bg-slate-50 transition-colors"
              >
                Eleições & Bastidores
              </Link>
            </div>
          </div>

          {/* Economia com Dropdown Expandido (Negócios, Empreendedorismo, Agro) */}
          <div className="relative h-full flex items-center group">
            <Link
              href="/categoria/economia"
              className="relative flex items-center gap-0.5 h-full px-1.5 xl:px-2 2xl:px-2.5 text-[11.5px] xl:text-[12px] 2xl:text-[12.5px] font-bold uppercase tracking-wider text-slate-100 hover:text-white transition-colors whitespace-nowrap"
            >
              <span>Economia</span>
              <ChevronDown className="w-3 h-3 text-slate-400 group-hover:text-white group-hover:rotate-180 transition-transform duration-200" />
              <span className="absolute bottom-0 left-1 right-1 h-[3px] bg-[#c8102e] scale-x-0 group-hover:scale-x-100 transition-transform duration-200" />
            </Link>

            <div className="absolute top-full left-0 hidden group-hover:block bg-white text-slate-900 min-w-[210px] rounded-b-xl shadow-2xl border border-slate-100 py-2 z-50">
              <Link
                href="/categoria/economia"
                className="block px-4 py-2 text-[13px] font-semibold text-slate-800 hover:text-[#c8102e] hover:bg-slate-50 transition-colors"
              >
                Economia Geral
              </Link>
              <Link
                href="/categoria/negocios"
                className="block px-4 py-2 text-[13px] font-semibold text-slate-800 hover:text-[#c8102e] hover:bg-slate-50 transition-colors"
              >
                Negócios & Mercado
              </Link>
              <Link
                href="/categoria/empreendedorismo"
                className="block px-4 py-2 text-[13px] font-semibold text-slate-800 hover:text-[#c8102e] hover:bg-slate-50 transition-colors"
              >
                Empreendedorismo
              </Link>
              <Link
                href="/categoria/agronegocio"
                className="block px-4 py-2 text-[13px] font-semibold text-slate-800 hover:text-[#c8102e] hover:bg-slate-50 transition-colors"
              >
                Agronegócio
              </Link>
            </div>
          </div>

          {/* Gastronomia (2xl+) */}
          <Link
            href="/categoria/gastronomia"
            className="hidden 2xl:flex relative items-center h-full px-2 xl:px-2.5 2xl:px-3 text-[12px] xl:text-[12.5px] 2xl:text-[13px] font-bold uppercase tracking-wider text-slate-100 hover:text-white transition-colors whitespace-nowrap group"
          >
            <span>Gastronomia</span>
            <span className="absolute bottom-0 left-2 right-2 h-[3px] bg-[#c8102e] scale-x-0 group-hover:scale-x-100 transition-transform duration-200" />
          </Link>

          {/* Turismo (2xl+) */}
          <Link
            href="/categoria/turismo"
            className="hidden 2xl:flex relative items-center h-full px-2 xl:px-2.5 2xl:px-3 text-[12px] xl:text-[12.5px] 2xl:text-[13px] font-bold uppercase tracking-wider text-slate-100 hover:text-white transition-colors whitespace-nowrap group"
          >
            <span>Turismo</span>
            <span className="absolute bottom-0 left-2 right-2 h-[3px] bg-[#c8102e] scale-x-0 group-hover:scale-x-100 transition-transform duration-200" />
          </Link>

          {/* Beleza & Estética com Dropdown */}
          <div className="hidden xl:flex relative h-full items-center group">
            <Link
              href="/categoria/beleza"
              className="relative flex items-center gap-0.5 h-full px-1.5 xl:px-2 2xl:px-2.5 text-[11.5px] xl:text-[12px] 2xl:text-[12.5px] font-bold uppercase tracking-wider text-slate-100 hover:text-white transition-colors whitespace-nowrap"
            >
              <span>Beleza</span>
              <ChevronDown className="w-3 h-3 text-slate-400 group-hover:text-white group-hover:rotate-180 transition-transform duration-200" />
              <span className="absolute bottom-0 left-1 right-1 h-[3px] bg-[#c8102e] scale-x-0 group-hover:scale-x-100 transition-transform duration-200" />
            </Link>

            <div className="absolute top-full left-0 hidden group-hover:block bg-white text-slate-900 min-w-[200px] rounded-b-xl shadow-2xl border border-slate-100 py-2 z-50">
              <Link
                href="/categoria/beleza"
                className="block px-4 py-2 text-[13px] font-semibold text-slate-800 hover:text-[#c8102e] hover:bg-slate-50 transition-colors"
              >
                Beleza & Cuidados
              </Link>
              <Link
                href="/categoria/estetica"
                className="block px-4 py-2 text-[13px] font-semibold text-slate-800 hover:text-[#c8102e] hover:bg-slate-50 transition-colors"
              >
                Estética & Bem-Estar
              </Link>
            </div>
          </div>

          {/* Cidades com Dropdown */}
          <div className="relative h-full flex items-center group">
            <Link
              href="/cidades"
              className="relative flex items-center gap-0.5 h-full px-1.5 xl:px-2 2xl:px-2.5 text-[11.5px] xl:text-[12px] 2xl:text-[12.5px] font-bold uppercase tracking-wider text-slate-100 hover:text-white transition-colors whitespace-nowrap"
            >
              <span>Cidades</span>
              <ChevronDown className="w-3 h-3 text-slate-400 group-hover:text-white group-hover:rotate-180 transition-transform duration-200" />
              <span className="absolute bottom-0 left-1 right-1 h-[3px] bg-[#c8102e] scale-x-0 group-hover:scale-x-100 transition-transform duration-200" />
            </Link>

            <div className="absolute top-full left-0 hidden group-hover:block bg-white text-slate-900 min-w-[240px] rounded-b-xl shadow-2xl border border-slate-100 py-2.5 z-50">
              <div className="px-4 py-1 text-[11px] font-extrabold uppercase tracking-wider text-slate-400 border-b border-slate-100 mb-1">
                Principais Regiões
              </div>
              {cidadesDestaque.map((cid) => (
                <Link
                  key={cid.id}
                  href={`/cidade/${cid.slug}`}
                  className="block px-4 py-1.5 text-[13px] font-semibold text-slate-800 hover:text-[#c8102e] hover:bg-slate-50 transition-colors"
                >
                  {cid.nome}
                </Link>
              ))}
              <div className="border-t border-slate-100 mt-1 pt-1.5 px-4">
                <Link
                  href="/cidades"
                  className="block text-[12px] font-bold text-[#c8102e] hover:underline"
                >
                  Ver todas as cidades →
                </Link>
              </div>
            </div>
          </div>

          {/* Revistas */}
          <Link
            href="/revistas"
            className={`relative flex items-center h-full px-1.5 xl:px-2 2xl:px-2.5 text-[11.5px] xl:text-[12px] 2xl:text-[12.5px] font-bold uppercase tracking-wider text-slate-100 hover:text-white transition-colors whitespace-nowrap group ${
              pathname === "/revistas" ? "text-white" : ""
            }`}
          >
            <span className="flex items-center gap-1">
              <span>Revistas</span>
              <span className="text-[9px] font-black px-1 py-0.5 rounded bg-[#c8102e] text-white leading-none">
                NOVO
              </span>
            </span>
            <span
              className={`absolute bottom-0 left-1 right-1 h-[3px] bg-[#c8102e] transition-transform duration-200 ${
                pathname === "/revistas" ? "scale-x-100" : "scale-x-0 group-hover:scale-x-100"
              }`}
            />
          </Link>

          {/* Esportes */}
          <Link
            href="/categoria/esportes"
            className="flex relative items-center h-full px-1.5 xl:px-2 2xl:px-2.5 text-[11.5px] xl:text-[12px] 2xl:text-[12.5px] font-bold uppercase tracking-wider text-slate-100 hover:text-white transition-colors whitespace-nowrap group"
          >
            <span>Esportes</span>
            <span className="absolute bottom-0 left-1 right-1 h-[3px] bg-[#c8102e] scale-x-0 group-hover:scale-x-100 transition-transform duration-200" />
          </Link>

          {/* + Mais Dropdown */}
          <div className="relative h-full flex items-center group">
            <button className="relative flex items-center gap-0.5 h-full px-1.5 xl:px-2 2xl:px-2.5 text-[11.5px] xl:text-[12px] 2xl:text-[12.5px] font-bold uppercase tracking-wider text-slate-100 hover:text-white transition-colors cursor-pointer whitespace-nowrap">
              <span>+ Mais</span>
              <ChevronDown className="w-3 h-3 text-slate-400 group-hover:text-white group-hover:rotate-180 transition-transform duration-200" />
              <span className="absolute bottom-0 left-1 right-1 h-[3px] bg-[#c8102e] scale-x-0 group-hover:scale-x-100 transition-transform duration-200" />
            </button>

            <div className="absolute top-full right-0 hidden group-hover:block bg-white text-slate-900 w-[380px] sm:w-[420px] max-h-[calc(100vh-90px)] overflow-y-auto overscroll-contain rounded-2xl shadow-2xl border border-slate-200/90 p-3 z-50 [scrollbar-width:thin] [scrollbar-color:#cbd5e1_transparent]">
              {/* Destaques Especiais Empire: Talentos & Totens (Lado a Lado) */}
              <div className="grid grid-cols-2 gap-2 p-1.5 bg-gradient-to-br from-amber-50 via-orange-50/40 to-amber-50/60 rounded-xl border border-amber-200/70 mb-2">
                <Link
                  href="/talentos"
                  className="flex items-center gap-2 p-2 rounded-lg text-slate-950 hover:bg-white/80 hover:shadow-xs transition-all group/card"
                >
                  <div className="w-7 h-7 rounded-lg bg-amber-400 text-slate-950 flex items-center justify-center shrink-0 shadow-xs group-hover/card:scale-105 transition-transform">
                    <Star className="w-3.5 h-3.5 fill-current" />
                  </div>
                  <div className="min-w-0">
                    <span className="block leading-tight text-slate-900 font-extrabold text-[12px]">Talentos Empire</span>
                    <span className="block text-[10px] font-medium text-slate-500 truncate">
                      Celebridades & Shows
                    </span>
                  </div>
                </Link>

                <Link
                  href="/totens"
                  className="flex items-center gap-2 p-2 rounded-lg text-slate-950 hover:bg-white/80 hover:shadow-xs transition-all group/card"
                >
                  <div className="w-7 h-7 rounded-lg bg-slate-900 text-amber-400 flex items-center justify-center shrink-0 shadow-xs group-hover/card:scale-105 transition-transform">
                    <Tv className="w-3.5 h-3.5" />
                  </div>
                  <div className="min-w-0">
                    <span className="block leading-tight text-slate-900 font-extrabold text-[12px]">Empire Totens</span>
                    <span className="block text-[10px] font-medium text-slate-500 truncate">
                      Mídia por Cidade
                    </span>
                  </div>
                </Link>
              </div>

              {/* Colunistas (Lado a Lado) */}
              <div className="grid grid-cols-2 gap-2 border-b border-slate-100 pb-2 mb-2 px-1">
                <Link
                  href="/colunas"
                  className="block px-2 py-1.5 rounded-lg text-[12px] font-bold text-amber-700 bg-amber-50/60 hover:bg-amber-100/70 transition-colors"
                >
                  ★ Colunistas da Região
                </Link>
                <Link
                  href="/seja-colunista"
                  className="block px-2 py-1.5 rounded-lg text-[12px] font-extrabold text-[#c8102e] bg-red-50/60 hover:bg-red-100/70 transition-colors text-right"
                >
                  ✦ Seja um Colunista
                </Link>
              </div>

              {/* Categorias em Grid de 2 Colunas */}
              <div className="grid grid-cols-2 gap-x-2 gap-y-0.5 px-1 py-1">
                {/* Categorias Gastronomia e Turismo para telas < 2xl */}
                <div className="2xl:hidden contents">
                  <Link
                    href="/categoria/gastronomia"
                    className="block px-2 py-1 rounded-lg text-[12.5px] font-semibold text-slate-800 hover:text-[#c8102e] hover:bg-slate-100/70 transition-colors"
                  >
                    Gastronomia
                  </Link>
                  <Link
                    href="/categoria/turismo"
                    className="block px-2 py-1 rounded-lg text-[12.5px] font-semibold text-slate-800 hover:text-[#c8102e] hover:bg-slate-100/70 transition-colors"
                  >
                    Turismo
                  </Link>
                </div>

                {catMais.map((cat) => (
                  <Link
                    key={cat.id}
                    href={`/categoria/${cat.slug}`}
                    className="block px-2 py-1 rounded-lg text-[12.5px] font-semibold text-slate-800 hover:text-[#c8102e] hover:bg-slate-100/70 transition-colors truncate"
                  >
                    {cat.nome}
                  </Link>
                ))}
              </div>

              {/* Rodapé: Anuncie & Área do Redator */}
              <div className="border-t border-slate-100 mt-2 pt-2 px-2 flex items-center justify-between text-[11.5px]">
                <Link
                  href="/anuncie"
                  className="font-semibold text-slate-600 hover:text-[#c8102e] hover:underline"
                >
                  Anuncie Conosco
                </Link>
                <Link
                  href="/painel"
                  className="font-bold text-[#c8102e] hover:underline"
                >
                  Área do Redator →
                </Link>
              </div>
            </div>
          </div>
        </nav>

        {/* 3. Ações Direita (Classificados Destaque + Busca + Menu Mobile) */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0 ml-auto pl-2">
          {/* Botão de Classificados em Destaque */}
          <Link
            href="/classificados"
            className="inline-flex items-center gap-1 px-2.5 py-1 xl:px-3 xl:py-1.5 rounded-full text-[10.5px] xl:text-[11px] font-black uppercase tracking-wider bg-gradient-to-r from-amber-400 via-amber-500 to-amber-600 hover:from-amber-300 hover:to-amber-500 text-slate-950 shadow-sm border border-amber-300/60 transition-all hover:scale-105 active:scale-95 shrink-0 whitespace-nowrap"
            title="Classificados — Vendas, Imóveis, Autos e Oportunidades"
          >
            <Tag className="w-3 h-3 xl:w-3.5 xl:h-3.5 fill-current shrink-0" />
            <span>Classificados</span>
          </Link>

          {/* Botão de Busca Redondo */}
          <button
            onClick={() => setIsSearchOpen(true)}
            aria-label="Buscar"
            className="w-8 h-8 rounded-full bg-white/10 hover:bg-[#c8102e] flex items-center justify-center text-white transition-all cursor-pointer shadow-sm hover:scale-105 active:scale-95 shrink-0"
            title="Buscar notícias"
          >
            <Search className="w-3.5 h-3.5" />
          </button>

          {/* Botão Hambúrguer Mobile */}
          <button
            onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
            className="p-1.5 lg:hidden text-white hover:bg-white/10 rounded-lg transition-colors cursor-pointer shrink-0"
            aria-label="Abrir menu"
          >
            {isMobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>
    </div>

      {/* 2. Barra de Temas e Editorias em Destaque no Cabeçalho + Clima das Cidades */}
      <div className="bg-[#0b0e17] border-t border-white/5 border-b border-black/40 py-1 sm:py-1.5 px-4 shadow-inner overflow-visible relative z-30">
        <div className="max-w-[1440px] mx-auto flex items-center justify-between gap-3">
          {/* Dropdown Mobile para Temas em Alta (Menu sanduíche/dropdown no celular) */}
          <div className="relative md:hidden shrink-0" ref={temasDropdownRef}>
            <button
              type="button"
              onClick={() => setIsTemasDropdownOpen(!isTemasDropdownOpen)}
              className="flex items-center gap-1.5 px-2 py-1 rounded bg-white/10 hover:bg-white/15 text-slate-200 text-[11px] font-bold tracking-wide transition-colors cursor-pointer border border-white/10 shadow-sm"
              aria-label="Selecionar Tema em Alta"
              aria-expanded={isTemasDropdownOpen}
            >
              <Menu className="w-3.5 h-3.5 text-slate-300" />
              <span className="w-1.5 h-1.5 rounded-full bg-[#c8102e] animate-pulse shrink-0" />
              <span className="text-white font-extrabold uppercase text-[10px] tracking-wider">Temas</span>
              <ChevronDown className={`w-3 h-3 text-slate-400 transition-transform duration-200 ${isTemasDropdownOpen ? 'rotate-180' : ''}`} />
            </button>

            {isTemasDropdownOpen && (
              <div className="absolute left-0 top-full mt-1.5 w-52 bg-[#0d121f] border border-white/15 rounded-lg shadow-2xl py-1.5 z-50 backdrop-blur-md">
                <div className="px-3 py-1 border-b border-white/10 mb-1 flex items-center justify-between">
                  <span className="text-[10px] font-black uppercase tracking-wider text-[#c8102e] flex items-center gap-1.5">
                    <span className="w-1.5 h-1.5 rounded-full bg-[#c8102e]" />
                    Temas em Alta
                  </span>
                  <span className="text-[9px] text-slate-400">Selecione</span>
                </div>
                <div className="max-h-64 overflow-y-auto py-0.5">
                  {TEMAS_EDITORIAIS.map((tema) => {
                    const isActive = pathname === `/categoria/${tema.slug}`;
                    return (
                      <Link
                        key={tema.slug}
                        href={`/categoria/${tema.slug}`}
                        onClick={() => setIsTemasDropdownOpen(false)}
                        className={`flex items-center justify-between px-3 py-1.5 text-xs font-semibold transition-colors ${
                          isActive
                            ? "bg-[#c8102e] text-white"
                            : "text-slate-200 hover:bg-white/10 hover:text-white"
                        }`}
                      >
                        <span>{tema.nome}</span>
                        {isActive && <Check className="w-3.5 h-3.5 text-white" />}
                      </Link>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {/* Temas em Alta (com scroll horizontal no desktop e tablet) */}
          <div className="hidden md:flex items-center gap-1.5 sm:gap-2 overflow-x-auto scrollbar-none whitespace-nowrap min-w-0 flex-1">
            <span className="text-[#c8102e] font-black uppercase text-[10.5px] sm:text-[11px] tracking-wider shrink-0 flex items-center gap-1.5 pr-2.5 border-r border-white/10">
              <span className="w-2 h-2 rounded-full bg-[#c8102e] animate-pulse" />
              Temas em Alta:
            </span>
            {TEMAS_EDITORIAIS.map((tema) => {
              const isActive = pathname === `/categoria/${tema.slug}`;
              return (
                <Link
                  key={tema.slug}
                  href={`/categoria/${tema.slug}`}
                  className={`px-2 py-0.5 rounded text-[11.5px] font-semibold tracking-wide transition-all ${
                    isActive
                      ? "bg-[#c8102e] text-white font-bold shadow-sm"
                      : "text-slate-300 hover:text-white hover:bg-white/10"
                  }`}
                >
                  {tema.nome}
                </Link>
              );
            })}
          </div>

          {/* Links TV e Rádio Ao Vivo na Barra Secundária (PC & Tablet) */}
          <div className="hidden md:flex items-center gap-2 shrink-0 border-l border-white/10 pl-3">
            <Link
              href="/#tv-ao-vivo"
              onClick={(e) => handleScrollTo("tv-ao-vivo", e)}
              className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded text-[11px] font-extrabold uppercase tracking-wider text-red-400 hover:text-white hover:bg-red-600/20 transition-all group"
              title="Assistir TV Empire Ao Vivo"
            >
              <Tv className="w-3.5 h-3.5 text-red-500 group-hover:text-white transition-colors" />
              <span>TV Ao Vivo</span>
              <span className="w-1.5 h-1.5 rounded-full bg-red-500 animate-ping" />
            </Link>

            <span className="text-white/20 select-none">•</span>

            <Link
              href="/#radio-ao-vivo"
              onClick={(e) => handleScrollTo("radio-ao-vivo", e)}
              className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded text-[11px] font-extrabold uppercase tracking-wider text-amber-300 hover:text-white hover:bg-amber-500/20 transition-all group"
              title="Ouvir Rádio Empire Ao Vivo"
            >
              <Radio className="w-3.5 h-3.5 text-amber-400 group-hover:text-white transition-colors" />
              <span>Rádio Ao Vivo</span>
              <span className="w-1.5 h-1.5 rounded-full bg-amber-400 animate-pulse" />
            </Link>
          </div>

          {/* Widget de Clima e Tempo em Tempo Real (Cidades Aleatórias e Rotativas) */}
          <WidgetClimaHeader />
        </div>
      </div>

      {/* 4. Modal de Busca Elegante */}
      {isSearchOpen && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-start justify-center pt-24 px-4 animate-in fade-in duration-150">
          <div className="bg-[#111622] border border-white/10 rounded-2xl p-6 w-full max-w-xl shadow-2xl space-y-4">
            <div className="flex items-center justify-between pb-2 border-b border-white/10">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-400">
                Pesquisar no Empire Cidades
              </span>
              <button
                onClick={() => setIsSearchOpen(false)}
                className="text-slate-400 hover:text-white p-1 rounded"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSearchSubmit} className="relative">
              <input
                ref={searchInputRef}
                type="text"
                placeholder="Digite palavras-chave, cidades, temas..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full bg-white/5 text-white placeholder-slate-400 text-base rounded-xl pl-11 pr-4 py-3 border border-white/15 focus:outline-none focus:border-[#c8102e] focus:ring-1 focus:ring-[#c8102e]"
              />
              <Search className="w-5 h-5 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            </form>

            <div className="flex flex-wrap items-center gap-2 pt-2 text-xs text-slate-400">
              <span>Termos populares:</span>
              {["Eleições", "Manaus", "Clima", "Tempestades", "Economia"].map((termo) => (
                <button
                  key={termo}
                  type="button"
                  onClick={() => {
                    router.push(`/busca?q=${encodeURIComponent(termo)}`);
                    setIsSearchOpen(false);
                  }}
                  className="px-2.5 py-1 rounded-full bg-white/5 hover:bg-[#c8102e] hover:text-white text-slate-300 transition-colors"
                >
                  {termo}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* 5. Menu Mobile Drawer */}
      {isMobileMenuOpen && (
        <div className="lg:hidden border-t border-white/10 bg-[#111622] max-h-[85vh] overflow-y-auto px-5 py-6 space-y-5">
          <form onSubmit={handleSearchSubmit} className="relative mb-4">
            <input
              type="text"
              placeholder="Buscar notícias..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full bg-white/10 text-white placeholder-slate-400 text-sm rounded-xl pl-10 pr-4 py-2.5 border border-white/15 focus:outline-none focus:border-[#c8102e]"
            />
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          </form>

          {/* Destaque Especial Talentos Empire Mobile */}
          <Link
            href="/talentos"
            onClick={() => setIsMobileMenuOpen(false)}
            className="flex items-center justify-between p-3 rounded-xl bg-gradient-to-r from-amber-500/30 via-yellow-500/20 to-transparent border border-amber-400/50 text-amber-300 font-bold shadow-md"
          >
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-amber-400 to-yellow-500 text-slate-950 flex items-center justify-center font-black shadow">
                <Star className="w-4 h-4 fill-current" />
              </div>
              <div>
                <span className="block text-sm font-extrabold text-amber-200 uppercase tracking-wide">Talentos Empire</span>
                <span className="block text-[11px] text-amber-300/80 font-medium">Apresentadores, Influenciadores & Shows</span>
              </div>
            </div>
            <span className="text-[11px] font-black text-slate-950 bg-amber-400 px-2 py-0.5 rounded-full shadow">
              Contratar →
            </span>
          </Link>

          {/* Destaque Especial Classificados Mobile */}
          <Link
            href="/classificados"
            onClick={() => setIsMobileMenuOpen(false)}
            className="flex items-center justify-between p-3 rounded-xl bg-gradient-to-r from-amber-500/25 via-amber-600/15 to-transparent border border-amber-500/40 text-amber-300 font-bold shadow-sm"
          >
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-amber-500 text-slate-950 flex items-center justify-center font-black">
                <Tag className="w-4 h-4 fill-current" />
              </div>
              <div>
                <span className="block text-sm font-extrabold text-amber-200 uppercase tracking-wide">Classificados</span>
                <span className="block text-[11px] text-amber-300/80 font-medium">Imóveis, Veículos, Negócios & Serviços</span>
              </div>
            </div>
            <span className="text-[11px] font-black text-amber-300 bg-amber-500/20 px-2 py-0.5 rounded-full border border-amber-400/30">
              Ver →
            </span>
          </Link>

          {/* Destaque Especial Totens Empire Mobile */}
          <Link
            href="/totens"
            onClick={() => setIsMobileMenuOpen(false)}
            className="flex items-center justify-between p-3 rounded-xl bg-gradient-to-r from-slate-800 via-slate-800/80 to-transparent border border-white/10 text-white font-bold shadow-sm"
          >
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-amber-400 text-slate-950 flex items-center justify-center font-black">
                <Tv className="w-4 h-4" />
              </div>
              <div>
                <span className="block text-sm font-extrabold text-white uppercase tracking-wide">Totens Empire</span>
                <span className="block text-[11px] text-slate-400 font-medium">Mídia Digital & Painéis por Cidade</span>
              </div>
            </div>
            <span className="text-[11px] font-black text-amber-300 bg-amber-500/20 px-2 py-0.5 rounded-full border border-amber-400/30">
              Ver →
            </span>
          </Link>

          <div className="space-y-1 border-b border-white/10 pb-4">
            <Link
              href="/"
              onClick={() => setIsMobileMenuOpen(false)}
              className="block px-3 py-2 text-sm font-bold uppercase rounded-lg hover:bg-white/5 text-white"
            >
              Início
            </Link>
            <Link
              href="/categoria/noticias"
              onClick={() => setIsMobileMenuOpen(false)}
              className="block px-3 py-2 text-sm font-bold uppercase rounded-lg hover:bg-white/5 text-white"
            >
              Notícias
            </Link>
            <Link
              href="/categoria/politica"
              onClick={() => setIsMobileMenuOpen(false)}
              className="block px-3 py-2 text-sm font-bold uppercase rounded-lg hover:bg-white/5 text-white"
            >
              Política
            </Link>
            <Link
              href="/categoria/economia"
              onClick={() => setIsMobileMenuOpen(false)}
              className="block px-3 py-2 text-sm font-bold uppercase rounded-lg hover:bg-white/5 text-white"
            >
              Economia
            </Link>
            <Link
              href="/categoria/policia"
              onClick={() => setIsMobileMenuOpen(false)}
              className="block px-3 py-2 text-sm font-bold uppercase rounded-lg hover:bg-white/5 text-white"
            >
              Polícia
            </Link>
            <Link
              href="/categoria/esportes"
              onClick={() => setIsMobileMenuOpen(false)}
              className="block px-3 py-2 text-sm font-bold uppercase rounded-lg hover:bg-white/5 text-white"
            >
              Esportes
            </Link>
            <Link
              href="/revistas"
              onClick={() => setIsMobileMenuOpen(false)}
              className="flex items-center justify-between px-3 py-2 text-sm font-bold uppercase rounded-lg hover:bg-white/5 text-amber-400"
            >
              <span className="flex items-center gap-2">
                <BookOpen className="w-4 h-4 text-amber-400" />
                <span>Revistas Empire</span>
              </span>
              <span className="text-[10px] font-black px-1.5 py-0.5 rounded bg-[#c8102e] text-white">
                NOVO
              </span>
            </Link>
            <Link
              href="/#tv-ao-vivo"
              onClick={(e) => {
                setIsMobileMenuOpen(false);
                if (pathname === "/") {
                  e.preventDefault();
                  setTimeout(() => {
                    document
                      .getElementById("tv-ao-vivo")
                      ?.scrollIntoView({ behavior: "smooth", block: "start" });
                  }, 100);
                }
              }}
              className="flex items-center justify-between px-3 py-2 text-sm font-bold uppercase rounded-lg hover:bg-white/5 text-white"
            >
              <span className="flex items-center gap-2">
                <Tv className="w-4 h-4 text-[#c8102e]" />
                <span>TV Ao Vivo</span>
              </span>
              <span className="inline-flex items-center gap-1 text-[10px] font-black px-1.5 py-0.5 rounded bg-red-600/20 text-red-400 border border-red-500/30">
                <span className="w-1.5 h-1.5 rounded-full bg-red-500 animate-pulse" />
                AO VIVO
              </span>
            </Link>
            <Link
              href="/#radio-ao-vivo"
              onClick={(e) => {
                setIsMobileMenuOpen(false);
                if (pathname === "/") {
                  e.preventDefault();
                  setTimeout(() => {
                    document
                      .getElementById("radio-ao-vivo")
                      ?.scrollIntoView({ behavior: "smooth", block: "start" });
                  }, 100);
                }
              }}
              className="flex items-center justify-between px-3 py-2 text-sm font-bold uppercase rounded-lg hover:bg-white/5 text-white"
            >
              <span className="flex items-center gap-2">
                <Radio className="w-4 h-4 text-[#c8102e]" />
                <span>Rádio Ao Vivo</span>
              </span>
              <span className="inline-flex items-center gap-1 text-[10px] font-black px-1.5 py-0.5 rounded bg-red-600/20 text-red-400 border border-red-500/30">
                <span className="w-1.5 h-1.5 rounded-full bg-red-500 animate-pulse" />
                NO AR
              </span>
            </Link>
          </div>

          {/* Temas e Editorias no Mobile */}
          <div className="space-y-2 border-b border-white/10 pb-4">
            <span className="text-[11px] font-extrabold uppercase tracking-wider text-slate-400 block px-3">
              Temas & Editorias
            </span>
            <div className="grid grid-cols-2 gap-1 px-1">
              {TEMAS_EDITORIAIS.map((tema) => (
                <Link
                  key={tema.slug}
                  href={`/categoria/${tema.slug}`}
                  onClick={() => setIsMobileMenuOpen(false)}
                  className="px-2.5 py-1.5 text-xs font-semibold text-slate-300 hover:text-white hover:bg-white/5 rounded flex items-center justify-between"
                >
                  <span>{tema.nome}</span>
                  <span className="w-1.5 h-1.5 rounded-full bg-[#c8102e]" />
                </Link>
              ))}
            </div>
          </div>

          {/* Cidades no Mobile */}
          <div className="space-y-2 border-b border-white/10 pb-4">
            <span className="text-[11px] font-extrabold uppercase tracking-wider text-slate-400 block px-3">
              Cidades
            </span>
            <div className="grid grid-cols-2 gap-1 px-1">
              {cidadesDestaque.map((cid) => (
                <Link
                  key={cid.id}
                  href={`/cidade/${cid.slug}`}
                  onClick={() => setIsMobileMenuOpen(false)}
                  className="px-2.5 py-1.5 text-xs text-slate-300 hover:text-white hover:bg-white/5 rounded"
                >
                  {cid.nome}
                </Link>
              ))}
            </div>
            <Link
              href="/cidades"
              onClick={() => setIsMobileMenuOpen(false)}
              className="block px-3 pt-1 text-xs text-[#c8102e] font-bold"
            >
              Ver todas as cidades →
            </Link>
          </div>

          {/* Colunas e Mais */}
          <div className="space-y-1">
            <Link
              href="/colunas"
              onClick={() => setIsMobileMenuOpen(false)}
              className="block px-3 py-2 text-sm font-bold text-amber-400 hover:bg-white/5 rounded-lg"
            >
              ★ Colunistas da Região
            </Link>
            <Link
              href="/seja-colunista"
              onClick={() => setIsMobileMenuOpen(false)}
              className="flex items-center justify-between px-3 py-2 text-sm font-bold text-amber-300 bg-amber-500/10 border border-amber-500/25 hover:bg-amber-500/20 rounded-lg"
            >
              <span>✦ Seja um Colunista</span>
              <span className="text-[10px] font-black px-1.5 py-0.5 rounded bg-amber-400 text-slate-950">
                VAGAS
              </span>
            </Link>
            <Link
              href="/anuncie"
              onClick={() => setIsMobileMenuOpen(false)}
              className="block px-3 py-2 text-sm font-semibold text-slate-300 hover:bg-white/5 rounded-lg"
            >
              Anuncie no Portal
            </Link>
            <Link
              href="/painel"
              onClick={() => setIsMobileMenuOpen(false)}
              className="block px-3 py-2 text-sm font-bold text-[#c8102e] hover:bg-white/5 rounded-lg"
            >
              Área do Redator / Painel
            </Link>
          </div>
        </div>
      )}
    </header>
  );
}
