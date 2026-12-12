import { NextResponse } from "next/server";
import { getPublicSupabase } from "@/lib/supabase/public";

export const dynamic = "force-dynamic";

function decodeDataUrl(dataUrl: string): { bytes: Uint8Array; mime: string } | null {
  const match = dataUrl.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/);
  if (!match) return null;
  const mime = match[1];
  const base64 = match[2];
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return { bytes, mime };
}

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;

  try {
    const supabase = getPublicSupabase();
    const { data, error } = await supabase
      .from("materias")
      .select("imagem_url")
      .eq("id", id)
      .maybeSingle();

    if (error || !data?.imagem_url) {
      return new NextResponse("Imagem não encontrada", { status: 404 });
    }

    const alvo = data.imagem_url.trim();
    if (alvo.startsWith("http://") || alvo.startsWith("https://")) {
      return NextResponse.redirect(alvo, 302);
    }

    const decoded = decodeDataUrl(alvo);
    if (!decoded) {
      return new NextResponse("Formato de imagem inválido", { status: 400 });
    }

    return new NextResponse(decoded.bytes.buffer as ArrayBuffer, {
      status: 200,
      headers: {
        "Content-Type": decoded.mime,
        "Cache-Control": "public, max-age=86400, s-maxage=86400",
      },
    });
  } catch {
    return new NextResponse("Erro ao carregar imagem", { status: 500 });
  }
}
