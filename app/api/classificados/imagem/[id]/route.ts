import { NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import { obterClassificadosLocais } from "@/lib/portal/classificados-storage";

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
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const { searchParams } = new URL(request.url);
  const fotoIdxParam = searchParams.get("foto");

  let imagemPrincipal: string | null = null;
  let galeriaFotos: string[] = [];

  try {
    const supabase = getSupabaseAdmin();
    const { data } = await supabase
      .from("classificados")
      .select("imagem_principal, galeria_fotos")
      .eq("id", id)
      .maybeSingle();

    if (data) {
      imagemPrincipal = data.imagem_principal || null;
      galeriaFotos = Array.isArray(data.galeria_fotos) ? data.galeria_fotos : [];
    }
  } catch {
    // Fallback para storage local
  }

  if (!imagemPrincipal) {
    const local = obterClassificadosLocais().find((c) => c.id === id);
    if (local) {
      imagemPrincipal = local.imagem_principal || null;
      galeriaFotos = Array.isArray(local.galeria_fotos) ? local.galeria_fotos : [];
    }
  }

  const alvo =
    fotoIdxParam !== null
      ? galeriaFotos[Number(fotoIdxParam)] || null
      : imagemPrincipal;

  if (!alvo) {
    return new NextResponse("Imagem não encontrada", { status: 404 });
  }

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
}
