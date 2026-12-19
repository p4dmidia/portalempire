import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { getProfile } from "@/lib/auth";
import { getSupabaseAdmin } from "@/lib/supabase/admin";

export const maxDuration = 30;

export async function POST(request: Request) {
  try {
    const profile = await getProfile();
    if (!profile) {
      return NextResponse.json({ error: "Sessão expirada. Faça login novamente." }, { status: 401 });
    }
    if (!["admin", "colunista"].includes(profile.role)) {
      return NextResponse.json({ error: "Acesso não autorizado." }, { status: 403 });
    }
    const formData = await request.formData();
    const file = formData.get("file") as File | null;
    const tipoRaw = String(formData.get("tipo") || "capa");
    const tipo = tipoRaw === "perfil" ? "perfil" : "capa";
    const targetUserIdRaw = String(formData.get("targetUserId") || "").trim();
    const saveProfile = String(formData.get("saveProfile") || "") === "1";

    if (!file) {
      return NextResponse.json({ error: "Nenhum arquivo enviado." }, { status: 400 });
    }

    if (file.size > 5 * 1024 * 1024) {
      return NextResponse.json(
        { error: "A imagem não pode ultrapassar 5MB." },
        { status: 400 }
      );
    }

    const isImageMime = Boolean(file.type && file.type.startsWith("image/"));
    const isImageExt = /\.(jpe?g|png|webp|heic|heif|gif|avif)$/i.test(file.name || "");

    if (!isImageMime && !isImageExt) {
      return NextResponse.json(
        { error: "Apenas arquivos de imagem são permitidos (JPG, PNG, WEBP)." },
        { status: 400 }
      );
    }

    const isUuid =
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
        targetUserIdRaw
      );
    const ownerId =
      profile.role === "admin" && isUuid ? targetUserIdRaw : profile.id;

    const extRaw = (file.name || "imagem.jpg").split(".").pop()?.toLowerCase() || "jpg";
    const ext = ["jpeg", "jpg", "png", "webp", "gif"].includes(extRaw) ? extRaw : "jpg";
    const prefix = tipo === "perfil" ? "avatar" : "capa";
    const fileName = `${ownerId}/${prefix}-${Date.now()}-${Math.random()
      .toString(36)
      .substring(2, 7)}.${ext}`;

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

    const adminSupabase = getSupabaseAdmin();
    const primaryBucket = tipo === "perfil" ? "perfis" : "colunas";
    let publicUrl = "";
    let lastError = "";

    let uploadRes = await adminSupabase.storage
      .from(primaryBucket)
      .upload(fileName, bytes, { contentType, upsert: true });

    if (uploadRes.error) {
      lastError = uploadRes.error.message;
      try {
        await adminSupabase.storage.createBucket(primaryBucket, { public: true });
        uploadRes = await adminSupabase.storage
          .from(primaryBucket)
          .upload(fileName, bytes, { contentType, upsert: true });
      } catch {
        // Ignora erro caso já exista ou falte permissão para criar bucket
      }
    }

    if (!uploadRes.error) {
      const { data: pub } = adminSupabase.storage
        .from(primaryBucket)
        .getPublicUrl(fileName);
      publicUrl = pub.publicUrl;
    } else {
      lastError = uploadRes.error.message;
      const fallbacks = ["colunas", "perfis", "materias", "talentos"].filter(
        (b) => b !== primaryBucket
      );
      for (const altBucket of fallbacks) {
        const altPath = `${primaryBucket}/${fileName}`;
        const resAlt = await adminSupabase.storage
          .from(altBucket)
          .upload(altPath, bytes, { contentType, upsert: true });
        if (!resAlt.error) {
          const { data: pubAlt } = adminSupabase.storage
            .from(altBucket)
            .getPublicUrl(altPath);
          publicUrl = pubAlt.publicUrl;
          break;
        }
        lastError = resAlt.error.message;
      }
    }

    if (!publicUrl) {
      return NextResponse.json(
        { error: `Erro no upload da imagem: ${lastError || "falha no storage"}` },
        { status: 500 }
      );
    }

    if (tipo === "perfil" && saveProfile) {
      const { error: upProfErr } = await adminSupabase
        .from("profiles")
        .update({ foto_url: publicUrl })
        .eq("id", ownerId);

      if (upProfErr) {
        return NextResponse.json(
          { error: `Upload feito, mas falhou ao atualizar perfil: ${upProfErr.message}` },
          { status: 500 }
        );
      }

      try {
        revalidatePath("/");
        revalidatePath("/colunas");
        revalidatePath("/painel/perfil");
      } catch {
        // ignore dev
      }
    }

    return NextResponse.json({ success: true, url: publicUrl });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "Erro interno no upload.";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
