import fs from "fs";
import path from "path";
import type { RevistaData } from "./revistas-types";
import { REVISTAS_DEMO } from "./revistas-demo";
import revistasSeedJson from "../../data/revistas-store.json";

const STORE_PATH = path.join(process.cwd(), "data", "revistas-store.json");

function getInitialSeed(): RevistaData[] {
  const seed = Array.isArray(revistasSeedJson) && revistasSeedJson.length > 0
    ? (revistasSeedJson as unknown as RevistaData[])
    : REVISTAS_DEMO;

  return [...seed].sort((a, b) => {
    if ((a.ordem || 0) !== (b.ordem || 0)) {
      return (a.ordem || 0) - (b.ordem || 0);
    }
    return new Date(b.created_at || 0).getTime() - new Date(a.created_at || 0).getTime();
  });
}

export function obterRevistasLocais(): RevistaData[] {
  try {
    if (fs.existsSync(STORE_PATH)) {
      const conteudo = fs.readFileSync(STORE_PATH, "utf-8");
      const parsed = JSON.parse(conteudo);
      if (Array.isArray(parsed) && parsed.length > 0) {
        return parsed.sort((a, b) => {
          if ((a.ordem || 0) !== (b.ordem || 0)) {
            return (a.ordem || 0) - (b.ordem || 0);
          }
          return new Date(b.created_at || 0).getTime() - new Date(a.created_at || 0).getTime();
        });
      }
    }
  } catch (err) {
    console.warn("[Portal Empire] Erro ao ler revistas locais:", err);
  }

  // Fallback estático com as revistas reais cadastradas (compatível com Cloudflare Workers sem fs)
  return getInitialSeed();
}

export function salvarRevistasLocais(itens: RevistaData[]): void {
  try {
    const dir = path.dirname(STORE_PATH);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    fs.writeFileSync(STORE_PATH, JSON.stringify(itens, null, 2), "utf-8");
  } catch (err) {
    console.warn("[Portal Empire] Storage local em disco indisponível (Cloudflare/serverless):", err);
  }
}

export function adicionarOuAtualizarRevistaLocal(nova: RevistaData): void {
  const atuais = obterRevistasLocais();
  const index = atuais.findIndex((r) => r.id === nova.id || r.slug === nova.slug);

  if (index >= 0) {
    atuais[index] = { ...atuais[index], ...nova };
  } else {
    atuais.unshift(nova);
  }

  salvarRevistasLocais(atuais);
}

export function excluirRevistaLocal(id: string): void {
  const atuais = obterRevistasLocais();
  const filtradas = atuais.filter((r) => r.id !== id);
  salvarRevistasLocais(filtradas);
}
