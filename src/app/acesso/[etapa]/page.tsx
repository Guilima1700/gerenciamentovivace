import { notFound } from "next/navigation";
import Link from "next/link";
import { AuthShell } from "@/components/auth-shell";
import { AuthForm } from "@/components/forms";
import { Factor } from "@/components/factor";
import { recover, resetPassword, logout } from "../actions";
import { identity } from "@/lib/access";
export default async function Step({
  params,
  searchParams,
}: {
  params: Promise<{ etapa: string }>;
  searchParams: Promise<{ retorno?: string }>;
}) {
  const { etapa } = await params;
  const titles: Record<string, [string, string]> = {
    recuperar: [
      "Recuperar acesso",
      "Informe o e-mail da sua conta para receber as instruções.",
    ],
    "nova-senha": [
      "Nova senha",
      "Escolha uma senha individual de pelo menos 12 caracteres.",
    ],
    verificar: [
      "Verificar identidade",
      "Use um aplicativo autenticador para confirmar o acesso.",
    ],
    bloqueado: [
      "Acesso indisponível",
      "Seu perfil precisa ser habilitado pela administração da joalheria.",
    ],
  };
  if (!titles[etapa]) notFound();
  let existing: string | undefined;
  if (etapa === "verificar" || etapa === "nova-senha") {
    const { db } = await identity();
    if (etapa === "verificar") {
      const { data, error } = await db.auth.mfa.listFactors();
      if (error) throw new Error("Falha ao consultar fatores.");
      existing = data.totp[0]?.id;
    }
  }
  return (
    <AuthShell>
      <div className="eyebrow">
        <i /> SEGURANÇA DA CONTA
      </div>
      <h1>{titles[etapa][0]}</h1>
      <p className="lede">{titles[etapa][1]}</p>
      {etapa === "recuperar" && <AuthForm action={recover} mode="recover" />}
      {etapa === "nova-senha" && (
        <AuthForm action={resetPassword} mode="reset" />
      )}
      {etapa === "verificar" && (
        <Factor
          existing={existing}
          retorno={(await searchParams).retorno === "senha" ? "senha" : ""}
        />
      )}
      {["verificar", "bloqueado"].includes(etapa) ? (
        <form action={logout}>
          <button className="text-link">Sair da conta</button>
        </form>
      ) : (
        <Link className="text-link" href="/acesso">
          Voltar ao acesso
        </Link>
      )}
    </AuthShell>
  );
}
