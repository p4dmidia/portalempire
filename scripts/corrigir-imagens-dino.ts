import { createClient } from "@supabase/supabase-js";
import * as dotenv from "dotenv";
import { buscarImagemRealNaPagina, isUrlImagemValida } from "../lib/captacao/normalizar";
import { otimizarUrlImagem } from "../lib/portal/image-utils";

dotenv.config({ path: ".env.local" });
dotenv.config();

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
const ANON_KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;

async function getAdminSupabase() {
  if (SERVICE_KEY && !SERVICE_KEY.includes("dummy")) {
    return createClient(SUPABASE_URL, SERVICE_KEY, {
      auth: { autoRefreshToken: false, persistSession: false },
    });
  }
  const authClient = createClient(SUPABASE_URL, ANON_KEY, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
  const { data, error } = await authClient.auth.signInWithPassword({
    email: "admin@empirecidades.com.br",
    password: "admin123",
  });
  if (error || !data?.session) {
    throw new Error(`Falha ao autenticar admin: ${error?.message || "sem sessão"}`);
  }
  return createClient(SUPABASE_URL, ANON_KEY, {
    global: { headers: { Authorization: `Bearer ${data.session.access_token}` } },
  });
}

async function main() {
  const aplicar = process.argv.includes("--apply");
  console.log(
    aplicar
      ? "=== MODO APLICAÇÃO: GRAVANDO CORREÇÕES NO SUPABASE ==="
      : "=== MODO SIMULAÇÃO (DRY-RUN): NENHUMA ALTERAÇÃO SERÁ GRAVADA ==="
  );

  const supabase = await getAdminSupabase();

  // Busca matérias cujo imagem_url é pixel/rastreamento (excluindo imagens base64 data:image/)
  const { data: materias, error } = await supabase
    .from("materias")
    .select("id, titulo, slug, imagem_url, url_original, status")
    .not("imagem_url", "like", "data:image/%")
    .or(
      "imagem_url.ilike.%api.dino.com.br%,imagem_url.ilike.%/tr/%,imagem_url.ilike.%pixel%,imagem_url.ilike.%tracking%,imagem_url.ilike.%beacon%"
    )
    .order("created_at", { ascending: false })
    .limit(1000);

  if (error) {
    console.error("Erro ao consultar matérias:", error.message);
    process.exit(1);
  }

  const candidatas = (materias || []).filter((m) => !isUrlImagemValida(m.imagem_url));
  console.log(`Total de matérias encontradas com pixel/rastreamento: ${candidatas.length}\n`);

  let comFotoReal = 0;
  let semFotoVazio = 0;
  let gravadas = 0;
  let erros = 0;

  for (const m of candidatas) {
    const fotoReal = m.url_original ? await buscarImagemRealNaPagina(m.url_original) : null;
    const novaImagemUrl = fotoReal ? otimizarUrlImagem(fotoReal, m.titulo) : "";

    if (fotoReal) {
      comFotoReal++;
      console.log(`✔ [FOTO REAL] (${m.status}) ${m.titulo.slice(0, 60)}`);
      console.log(`   De:   ${m.imagem_url}`);
      console.log(`   Para: ${novaImagemUrl}`);
    } else {
      semFotoVazio++;
      console.log(`○ [VAZIO / RESERVA] (${m.status}) ${m.titulo.slice(0, 60)}`);
      console.log(`   De:   ${m.imagem_url}`);
      console.log(`   Para: "" (usará imagem de reserva na exibição)`);
    }

    if (aplicar) {
      const { error: upErr } = await supabase
        .from("materias")
        .update({ imagem_url: novaImagemUrl || null })
        .eq("id", m.id);
      if (upErr) {
        erros++;
        console.error(`   ERRO ao atualizar ${m.id}:`, upErr.message);
      } else {
        gravadas++;
      }
    }
  }

  // Testar também que otimizarUrlImagem rejeita o pixel informado
  const fallbackTeste = otimizarUrlImagem(
    "https://api.dino.com.br/v2/news/tr/333929?partnerId=3250",
    "Zenvia é top 4 no Prêmio Reclame Aqui 2026"
  );

  console.log("\n=== RESUMO ===");
  console.log(`Total de matérias para corrigir: ${candidatas.length}`);
  console.log(`- Com foto real recuperada da página de origem: ${comFotoReal}`);
  console.log(`- Sem foto real encontrada (ficará vazia para imagem de reserva): ${semFotoVazio}`);
  console.log(`Teste otimizarUrlImagem(pixel Dino) -> ${fallbackTeste}`);
  if (aplicar) {
    console.log(`Gravadas no banco: ${gravadas} | Erros: ${erros}`);
  }
}

main();
