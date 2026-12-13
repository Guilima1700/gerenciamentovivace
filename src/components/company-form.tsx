"use client";
import { useActionState } from "react";
import { useForm } from "react-hook-form";
import { saveSettings } from "@/app/painel/actions";
import { Notice, Submit } from "./forms";
import { zones } from "@/lib/catalog";
export function CompanyForm({
  name,
  timezone,
  version,
  request,
  writable,
}: {
  name: string;
  timezone: string;
  version: number;
  request: string;
  writable: boolean;
}) {
  const [state, submit, pending] = useActionState(saveSettings, {});
  const { register } = useForm({ defaultValues: { name, timezone } });
  return (
    <form action={submit} className="card form-stack">
      <h2>Dados da joalheria</h2>
      <label>
        Nome da empresa
        <input
          {...register("name")}
          required
          minLength={2}
          maxLength={100}
          readOnly={!writable}
        />
      </label>
      <label>
        Fuso horário
        <select {...register("timezone")} disabled={!writable}>
          {zones.map((z) => (
            <option key={z}>{z}</option>
          ))}
        </select>
      </label>
      <input type="hidden" name="version" value={version} />
      <input type="hidden" name="request" value={request} />
      <Notice state={state} />
      {writable && <Submit pending={pending} label="Salvar alterações" />}
    </form>
  );
}
