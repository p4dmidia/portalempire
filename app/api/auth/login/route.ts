import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => ({}));
    const email = typeof body?.email === "string" ? body.email.trim().toLowerCase() : "";
    const password = typeof body?.password === "string" ? body.password : "";
    const adminOnly = Boolean(body?.adminOnly);

    if (!email || !password) {
      return NextResponse.json(
        { error: "Informe e-mail e senha." },
        { status: 400 }
      );
    }

    const supabase = await createClient();
    const { data: authData, error: authError } =
      await supabase.auth.signInWithPassword({
        email,
        password,
      });

    if (authError) {
      const msg =
        authError.message === "Invalid login credentials"
          ? adminOnly
            ? "Credenciais administrativas inválidas. Verifique seu e-mail e senha."
            : "E-mail ou senha incorretos."
          : authError.message;
      return NextResponse.json({ error: msg }, { status: 401 });
    }

    if (!authData.user) {
      return NextResponse.json(
        { error: "Não foi possível iniciar a sessão." },
        { status: 401 }
      );
    }

    if (adminOnly) {
      const { data: profile, error: profileError } = await supabase
        .from("profiles")
        .select("id, role, status, nome")
        .eq("id", authData.user.id)
        .single();

      if (profileError || !profile) {
        await supabase.auth.signOut().catch(() => undefined);
        return NextResponse.json(
          { error: "Perfil não encontrado no sistema." },
          { status: 403 }
        );
      }

      if (profile.role !== "admin") {
        await supabase.auth.signOut().catch(() => undefined);
        return NextResponse.json(
          {
            error:
              "Acesso negado: esta conta não possui privilégios de Administrador. Se você é colunista ou anunciante, utilize o Login Geral.",
          },
          { status: 403 }
        );
      }

      if (profile.status === "bloqueado") {
        await supabase.auth.signOut().catch(() => undefined);
        return NextResponse.json(
          { error: "Este usuário administrativo está bloqueado." },
          { status: 403 }
        );
      }
    }

    return NextResponse.json({
      success: true,
      userId: authData.user.id,
    });
  } catch (error: unknown) {
    const message =
      error instanceof Error ? error.message : "Erro ao autenticar usuário.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
