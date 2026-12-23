import { ExternalLink, Globe, Sparkles } from "lucide-react";

interface SiteParceiro {
  nome: string;
  subtitulo: string;
  href: string;
  imagem: string;
}

const SITES_PARCEIROS: SiteParceiro[] = [
  {
    nome: "Empire Mais",
    subtitulo: "Clube de Benefícios",
    href: "https://share.google/XbSVpg17ehen0hjrR",
    imagem: "/images/parceiros/empire-mais.png",
  },
  {
    nome: "Empire Saúde",
    subtitulo: "Saúde & Bem-Estar",
    href: "https://share.google/GhOtwxUuI3XlAqsg3",
    imagem: "/images/parceiros/empire-mais.png",
  },
  {
    nome: "Serviços Agenda",
    subtitulo: "Agendamentos Online",
    href: "https://servicosagenda.com.br/",
    imagem: "/images/parceiros/servicos-agenda.jpg",
  },
  {
    nome: "Axpet",
    subtitulo: "Ecossistema Pet",
    href: "https://axpet.com.br/",
    imagem: "/images/parceiros/axpet.jpg",
  },
  {
    nome: "Academ",
    subtitulo: "Gestão & Academias",
    href: "https://www.academ.com.br/",
    imagem: "/images/parceiros/academ.jpg",
  },
];

export function SitesParceirosFaixa() {
  return (
    <section
      aria-label="Sites Parceiros do Portal Empire"
      className="my-6 rounded-3xl overflow-hidden bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-md p-6 sm:p-8"
    >
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-6">
        <div className="space-y-2">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-amber-100/90 dark:bg-amber-950/60 border border-amber-300 dark:border-amber-700 text-amber-900 dark:text-amber-200 text-xs font-bold uppercase tracking-wider">
            <Sparkles className="w-3.5 h-3.5 text-amber-600" />
            <span>Ecossistema &amp; Sites Parceiros</span>
          </div>

          <h2 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white tracking-tight">
            Conheça as Plataformas Parceiras do Grupo Empire
          </h2>

          <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 max-w-2xl">
            Acesse soluções exclusivas em benefícios, saúde, agendamentos, universo pet e tecnologia conectados ao nosso portal.
          </p>
        </div>

        <div className="hidden md:flex items-center gap-1.5 text-xs font-semibold text-slate-500 dark:text-slate-400 shrink-0">
          <Globe className="w-4 h-4 text-amber-500" />
          <span>{SITES_PARCEIROS.length} parceiros oficiais</span>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        {SITES_PARCEIROS.map((parceiro) => (
          <a
            key={parceiro.nome}
            href={parceiro.href}
            target="_blank"
            rel="noopener noreferrer"
            className="group flex flex-col justify-between rounded-2xl bg-white border border-slate-200/90 shadow-xs hover:shadow-lg hover:border-amber-400/80 hover:-translate-y-1 transition-all duration-200 overflow-hidden"
          >
            {/* Área da logo sempre com fundo branco limpo */}
            <div className="aspect-[16/10] w-full bg-white p-3.5 flex items-center justify-center border-b border-slate-100">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={parceiro.imagem}
                alt={parceiro.nome}
                loading="lazy"
                className="max-h-full max-w-full object-contain transition-transform duration-300 group-hover:scale-105"
              />
            </div>

            <div className="p-4 bg-white flex flex-col justify-between flex-1 gap-3">
              <div>
                <span className="text-[10px] font-bold uppercase tracking-wider text-amber-600 block">
                  {parceiro.subtitulo}
                </span>
                <h3 className="text-sm font-black text-slate-900 mt-0.5 group-hover:text-amber-600 transition-colors">
                  {parceiro.nome}
                </h3>
              </div>

              <span className="inline-flex items-center justify-center gap-1.5 w-full py-2 px-3 rounded-xl bg-slate-50 group-hover:bg-gradient-to-r group-hover:from-amber-400 group-hover:to-amber-500 text-slate-800 group-hover:text-slate-950 font-bold text-xs border border-slate-200 group-hover:border-amber-400 transition-all">
                <span>Acessar Site</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </span>
            </div>
          </a>
        ))}
      </div>
    </section>
  );
}
