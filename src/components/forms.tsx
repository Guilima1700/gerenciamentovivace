"use client";
import { useActionState, useState } from "react";
import Link from "next/link";
import { ArrowRight, Eye, EyeOff, Mail, KeyRound } from "lucide-react";
import type { Feedback } from "@/app/acesso/actions";
type Action = (state: Feedback, data: FormData) => Promise<Feedback>;
export function Notice({ state }: { state: Feedback }) {
  return state.error ? (
    <p role="alert" className="notice error">
      {state.error}
    </p>
  ) : state.message ? (
    <p role="status" className="notice">
      {state.message}
    </p>
  ) : null;
}
export function Submit({
  pending,
  label,
}: {
  pending: boolean;
  label: string;
}) {
  return (
    <button className="primary" disabled={pending}>
      {pending ? "Aguarde…" : label}
      <ArrowRight size={17} />
    </button>
  );
}
export function AuthForm({
  action,
  mode,
  token,
}: {
  action: Action;
  mode: "login" | "recover" | "reset" | "confirm";
  token?: string;
}) {
  const [state, submit, pending] = useActionState(action, {});
  const [visible, setVisible] = useState(false);
  return (
    <form action={submit} className="form-stack">
      {(mode === "login" || mode === "recover") && (
        <label>
          E-mail corporativo
          <div className="field">
            <Mail size={17} />
            <input
              name="email"
              placeholder="seu.nome@joalheria.com.br"
              type="email"
              autoComplete="username"
              required
              maxLength={254}
            />
          </div>
        </label>
      )}
      {(mode === "login" || mode === "reset") && (
        <label>
          {mode === "reset" ? "Nova senha" : "Senha"}
          <div className="field">
            <KeyRound size={17} />
            <input
              name="password"
              type={visible ? "text" : "password"}
              placeholder={
                mode === "reset"
                  ? "Pelo menos 12 caracteres"
                  : "Digite sua senha"
              }
              autoComplete={
                mode === "login" ? "current-password" : "new-password"
              }
              required
              minLength={mode === "reset" ? 12 : 1}
            />
            <button
              type="button"
              aria-label={visible ? "Ocultar senha" : "Mostrar senha"}
              onClick={() => setVisible(!visible)}
            >
              {visible ? <EyeOff size={16} /> : <Eye size={16} />}
            </button>
          </div>
        </label>
      )}
      {mode === "reset" && (
        <label>
          Confirmar nova senha
          <input
            name="confirm"
            type="password"
            autoComplete="new-password"
            required
          />
        </label>
      )}
      {mode === "confirm" && <input type="hidden" name="token" value={token} />}
      {mode === "login" && (
        <Link className="forgot" href="/acesso/recuperar">
          Esqueci minha senha
        </Link>
      )}
      <Notice state={state} />
      <Submit
        pending={pending}
        label={
          {
            login: "Entrar no painel",
            recover: "Enviar instruções",
            reset: "Salvar nova senha",
            confirm: "Continuar recuperação",
          }[mode]
        }
      />
    </form>
  );
}
export function ActionButton({
  action,
  label,
}: {
  action: Action;
  label: string;
}) {
  const [state, submit, pending] = useActionState(action, {});
  return (
    <form action={submit}>
      <button className="secondary" disabled={pending}>
        {label}
      </button>
      <Notice state={state} />
    </form>
  );
}
