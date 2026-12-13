import { authorized } from "@/lib/access";
import { notFound } from "next/navigation";
import Link from "next/link";
import { z } from "zod";
import { StaffAccess } from "@/components/staff-access";
import { roleNames } from "@/lib/catalog";
export default async function Staff({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const { db, permissions } = await authorized();
  if (
    !permissions.includes("equipe.permissoes") ||
    !permissions.includes("equipe.ler") ||
    !z.uuid().safeParse(id).success
  )
    notFound();
  const [profile, settings] = await Promise.all([
    db.from("profiles").select("display_name,role").eq("id", id).maybeSingle(),
    db.rpc("staff_access", { p_user: id }),
  ]);
  if (profile.error || settings.error)
    throw new Error("Falha ao carregar permissões.");
  if (!profile.data || !settings.data?.length) notFound();
  return (
    <>
      <header className="crumb">
        <Link href="/painel/funcionarios">Funcionários</Link> / Permissões
      </header>
      <h1>{profile.data.display_name}</h1>
      <section className="card">
        <h2>Permissões individuais</h2>
        <p>Perfil de origem · {roleNames[profile.data.role]}</p>
        {(
          settings.data as {
            code: string;
            inherited: boolean;
            override_value: boolean | null;
          }[]
        ).map((p) => (
          <StaffAccess
            key={p.code}
            user={id}
            code={p.code}
            inherited={p.inherited}
            override={p.override_value}
            request={crypto.randomUUID()}
          />
        ))}
      </section>
    </>
  );
}
