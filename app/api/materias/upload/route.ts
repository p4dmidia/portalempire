import { NextResponse } from "next/server";
import { requireRole } from "@/lib/auth";
import { getSupabaseAdmin } from "@/lib/supabase/admin";

export const maxDuration = 30;

export async function POST(request: Request) {
  try {
    const profile = await requireRole(["admin", "editor", "colunista"]);
    const formData = await request.formData();
    const file = formData.get("file") as File | null;

    if (!file) {
      return NextResponse.json({ error: "Nenhum arquivo enviado." }, { status: 400 });
    }

    const isImageMime = Boolean(file.type && file.type.startsWith("image/"));
    const isImageExt = /\.(jpe?g|png|webp|heic|heif|gif|avif)$/i.test(file.name || "");

    if (!isImageMime && !isImageExt) {
      return NextResponse.json(
        { error: "Apenas arquivos de imagem são permitidos (JPG, PNG, WEBP)." },
        { status: 400 }
      );
    }

    const adminSupabase = getSupabaseAdmin();
    const extRaw = (file.name || "capa.jpg").split(".").pop()?.toLowerCase() || "jpg";
    const ext = ["jpeg", "jpg", "png", "webp", "gif"].includes(extRaw) ? extRaw : "jpg";
    const fileName = `${profile.id}/destaque-${Date.now()}-${Math.random().toString(36).substring(2, 7)}.${ext}`;

    const contentType =
      file.type && file.type.startsWith("image/")
        ? file.type
        : ext === "png"
        ? "image/png"
        : ext === "webp"
        ? "image/webp"
        : "image/jpeg";

    const arrayBuffer = await file.arrayBuffer();
    const bytes = new Uint8Array(arrayBuffer);

    let bucketUsado = "materias";
    let uploadRes = await adminSupabase.storage
      .from("materias")
      .upload(fileName, bytes, { contentType, upsert: true });

    // Tenta criar o bucket 'materias' caso não exista e refaz o upload
    if (uploadRes.error) {
      try {
        await adminSupabase.storage.createBucket("materias", { public: true });
        uploadRes = await adminSupabase.storage
          .from("materias")
          .upload(fileName, bytes, { contentType, upsert: true });
      } catch {
        // Ignora erro caso já exista ou falte permissão
      }
    }

    // Fallback para buckets alternativos existentes
    if (uploadRes.error) {
      for (const altBucket of ["perfis", "talentos", "colunas"]) {
        const resAlt = await adminSupabase.storage
          .from(altBucket)
          .upload(`materias/${fileName}`, bytes, { contentType, upsert: true });
        if (!resAlt.error) {
          bucketUsado = altBucket;
          uploadRes = resAlt;
          const { data: pubAlt } = adminSupabase.storage
            .from(altBucket)
            .getPublicUrl(`materias/${fileName}`);
          return NextResponse.json({ success: true, url: pubAlt.publicUrl });
        }
      }

      return NextResponse.json(
        { error: `Erro no upload da imagem: ${uploadRes.error.message}` },
        { status: 500 }
      );
    }

    const { data: publicData } = adminSupabase.storage
      .from(bucketUsado)
      .getPublicUrl(fileName);

    return NextResponse.json({
      success: true,
      url: publicData.publicUrl,
    });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "Erro interno no upload.";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
