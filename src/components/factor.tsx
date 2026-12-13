"use client";
import { useActionState } from "react";
import Image from "next/image";
import { enroll, verify, type Feedback } from "@/app/acesso/actions";
import { Notice, Submit } from "./forms";
export function Factor({
  existing,
  retorno,
}: {
  existing?: string;
  retorno: string;
}) {
  const [setup, begin, enrolling] = useActionState<Feedback, FormData>(
    enroll,
    {},
  );
  const [state, submit, pending] = useActionState(verify, {});
  const id = existing || setup.factor;
  return (
    <div className="form-stack">
      {!id && (
        <form action={begin}>
          <Submit pending={enrolling} label="Vincular autenticador" />
        </form>
      )}
      <Notice state={setup} />
      {setup.qr && (
        <div className="qr">
          <Image
            unoptimized
            src={setup.qr}
            alt="QR para vincular o aplicativo autenticador"
            width={160}
            height={160}
          />
          <details>
            <summary>Inserir chave manualmente</summary>
            <code>{setup.secret}</code>
          </details>
        </div>
      )}
      {id && (
        <form className="form-stack" action={submit}>
          <input type="hidden" name="factor" value={id} />
          <input type="hidden" name="retorno" value={retorno} />
          <label>
            Código do autenticador
            <input
              name="code"
              autoComplete="one-time-code"
              inputMode="numeric"
              pattern="[0-9]{6}"
              maxLength={6}
              placeholder="000000"
              required
            />
          </label>
          <Notice state={state} />
          <Submit pending={pending} label="Verificar código" />
        </form>
      )}
    </div>
  );
}
