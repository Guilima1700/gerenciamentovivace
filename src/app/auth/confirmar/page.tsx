import { AuthShell } from "@/components/auth-shell";
import { AuthForm } from "@/components/forms";
import { confirmRecovery } from "@/app/acesso/actions";
export default async function Confirm({
  searchParams,
}: {
  searchParams: Promise<{ token_hash?: string }>;
}) {
  return (
    <AuthShell>
      <h1>Recuperação de conta</h1>
      <p className="lede">
        Confirme para usar o link de recuperação recebido por e-mail.
      </p>
      <AuthForm
        action={confirmRecovery}
        mode="confirm"
        token={(await searchParams).token_hash}
      />
    </AuthShell>
  );
}
