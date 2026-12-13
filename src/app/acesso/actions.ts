"use server";
import { redirect } from "next/navigation";
import { database } from "@/lib/supabase";
import { identity } from "@/lib/access";
import { signIn, emailField, newPassword } from "@/lib/validation";
import { z } from "zod";

export type Feedback = {
  error?: string;
  message?: string;
  factor?: string;
  qr?: string;
  secret?: string;
};
export async function login(_: Feedback, form: FormData): Promise<Feedback> {
  const values = signIn.safeParse(Object.fromEntries(form));
  if (!values.success)
    return { error: "Informe um e-mail válido e sua senha." };
  if (!process.env.SUPABASE_PUBLISHABLE_KEY)
    return { error: "O ambiente de acesso ainda precisa ser configurado." };
  const db = await database();
  const { error } = await db.auth.signInWithPassword(values.data);
  if (error)
    return {
      error: "Não foi possível entrar. Confira os dados e tente novamente.",
    };
  redirect("/");
}
export async function recover(_: Feedback, form: FormData): Promise<Feedback> {
  const email = emailField.safeParse(form.get("email"));
  if (!email.success) return { error: "Informe um e-mail válido." };
  if (!process.env.SUPABASE_PUBLISHABLE_KEY)
    return { error: "Recuperação indisponível neste ambiente." };
  const db = await database();
  const result = await db.auth.resetPasswordForEmail(email.data, {
    redirectTo: process.env.APP_ORIGIN + "/auth/confirmar",
  });
  if (result.error && (!result.error.status || result.error.status >= 500))
    return { error: "Serviço de e-mail indisponível. Tente novamente." };
  return {
    message:
      "Se houver uma conta com este e-mail, você receberá as instruções de recuperação.",
  };
}
export async function confirmRecovery(
  _: Feedback,
  form: FormData,
): Promise<Feedback> {
  const token = z.string().min(16).max(512).safeParse(form.get("token"));
  if (!token.success) return { error: "Link de recuperação inválido." };
  const db = await database();
  const { error } = await db.auth.verifyOtp({
    type: "recovery",
    token_hash: token.data,
  });
  if (error)
    return {
      error: "O link expirou ou já foi usado. Solicite um novo e-mail.",
    };
  redirect("/acesso/nova-senha");
}
export async function resetPassword(
  _: Feedback,
  form: FormData,
): Promise<Feedback> {
  const { db } = await identity();
  const password = newPassword.safeParse(form.get("password"));
  if (!password.success || password.data !== form.get("confirm"))
    return { error: "Use entre 12 e 128 caracteres e confirme a mesma senha." };
  const { data: levels, error: levelError } =
    await db.auth.mfa.getAuthenticatorAssuranceLevel();
  if (levelError)
    return { error: "Não foi possível verificar o nível da sessão." };
  if (levels?.nextLevel === "aal2" && levels.currentLevel !== "aal2")
    redirect("/acesso/verificar?retorno=senha");
  const { error } = await db.auth.updateUser({ password: password.data });
  if (error)
    return {
      error:
        "Não foi possível atualizar a senha. Solicite uma nova recuperação.",
    };
  const end = await db.auth.signOut({ scope: "global" });
  if (end.error)
    return {
      error: "Senha alterada. Encerre as sessões na área de segurança.",
    };
  redirect("/acesso?senha=alterada");
}
export async function enroll(): Promise<Feedback> {
  const { db } = await identity();
  const factors = await db.auth.mfa.listFactors();
  if (factors.error || factors.data?.totp.length)
    return { error: "Consulte o autenticador já vinculado." };
  for (const f of factors.data.all.filter(
    (f) => f.factor_type === "totp" && f.status === "unverified",
  ))
    await db.auth.mfa.unenroll({ factorId: f.id });
  const { data, error } = await db.auth.mfa.enroll({
    factorType: "totp",
    issuer: "Vivace",
    friendlyName: "Vivace interno",
  });
  if (error)
    return { error: "Não foi possível iniciar o cadastro do autenticador." };
  return { factor: data.id, qr: data.totp.qr_code, secret: data.totp.secret };
}
export async function verify(_: Feedback, form: FormData): Promise<Feedback> {
  const { db } = await identity();
  const values = z
    .object({ factor: z.uuid(), code: z.string().regex(/^\d{6}$/) })
    .safeParse(Object.fromEntries(form));
  if (!values.success) return { error: "Informe o código de seis dígitos." };
  const { error } = await db.auth.mfa.challengeAndVerify({
    factorId: values.data.factor,
    code: values.data.code,
  });
  if (error)
    return { error: "Código inválido ou expirado. Tente o próximo código." };
  redirect(form.get("retorno") === "senha" ? "/acesso/nova-senha" : "/");
}
export async function logout() {
  const db = await database();
  const { error } = await db.auth.signOut({ scope: "local" });
  if (error) throw new Error("Não foi possível encerrar a sessão.");
  redirect("/acesso");
}
export async function endOthers(): Promise<Feedback> {
  const { authorized } = await import("@/lib/access");
  const { db, permissions } = await authorized();
  if (!permissions.includes("seguranca.ler"))
    return { error: "Acesso negado." };
  const { error } = await db.auth.signOut({ scope: "others" });
  if (error) return { error: "Não foi possível encerrar as outras sessões." };
  const { revalidatePath } = await import("next/cache");
  revalidatePath("/painel/seguranca");
  return { message: "Outras sessões encerradas." };
}
