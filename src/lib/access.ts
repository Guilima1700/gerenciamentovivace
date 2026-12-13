import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { database } from "./supabase";

export const identity = cache(async () => {
  if (!process.env.SUPABASE_PUBLISHABLE_KEY) redirect("/acesso");
  const db = await database();
  const {
    data: { user },
  } = await db.auth.getUser();
  if (!user) redirect("/acesso");
  const { data: profile } = await db
    .from("profiles")
    .select("id,role,display_name,active")
    .eq("id", user.id)
    .maybeSingle();
  if (!profile?.active) redirect("/acesso/bloqueado");
  return { db, user, profile };
});
export const authorized = cache(async () => {
  const ctx = await identity();
  const { data: level, error } =
    await ctx.db.auth.mfa.getAuthenticatorAssuranceLevel();
  if (error) redirect("/acesso/bloqueado");
  if (
    ["proprietaria", "administrador"].includes(ctx.profile.role) &&
    level?.currentLevel !== "aal2"
  )
    redirect("/acesso/verificar");
  const grants = await ctx.db.rpc("my_permissions");
  if (grants.error) throw new Error("Falha ao verificar permissões.");
  return { ...ctx, permissions: (grants.data || []) as string[] };
});
