import { AuthShell } from "@/components/auth-shell";
import { AuthForm } from "@/components/forms";
import { login } from "./actions";
export default async function Login({
  searchParams,
}: {
  searchParams: Promise<{ senha?: string }>;
}) {
  const { senha } = await searchParams;
  return (
    <AuthShell>
      <div className="eyebrow">
        <i /> PORTAL DA EQUIPE
      </div>
      <h1>Acesso interno</h1>
      <p className="lede">
        Entre com sua conta individual para acessar o painel da joalheria.
      </p>
      {senha === "alterada" && (
        <p role="status">Senha atualizada. Entre novamente.</p>
      )}
      <AuthForm action={login} mode="login" />
    </AuthShell>
  );
}
