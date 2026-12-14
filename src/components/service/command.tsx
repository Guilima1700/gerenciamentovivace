"use client";
import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { servicePath, type ServiceOrder } from "@/lib/service";
export type FormFields = Record<string, unknown>;
export function values(f: FormData): FormFields {
  return Object.fromEntries(
    Array.from(f.entries()).filter(([, v]) => typeof v === "string"),
  );
}
export function Command({
  action,
  order,
  label,
  children,
  prepare,
  disabled = false,
}: {
  action: string;
  order?: ServiceOrder;
  label: string;
  children?: React.ReactNode;
  disabled?: boolean;
  prepare?: (
    f: FormData,
  ) =>
    | Promise<{ d: FormFields; files?: { foto: Blob; miniatura: Blob } }>
    | { d: FormFields; files?: { foto: Blob; miniatura: Blob } };
}) {
  const router = useRouter(),
    busy = useRef(false),
    last = useRef({ key: "", content: "" });
  const [pending, setPending] = useState(false),
    [message, setMessage] = useState("");
  return (
    <form
      className="form-stack"
      onSubmit={async (e) => {
        e.preventDefault();
        if (busy.current) return;
        const form = e.currentTarget;
        busy.current = true;
        setPending(true);
        setMessage("");
        try {
          const f = new FormData(form),
            { d, files } = prepare
              ? await prepare(f)
              : { d: values(f), files: undefined };
          const cmd = {
            action,
            oid: order?.id ?? null,
            expected: order?.version ?? null,
            d,
          };
          const content =
            JSON.stringify(cmd) +
            (files
              ? Array.from(
                  new Uint8Array(
                    await crypto.subtle.digest(
                      "SHA-256",
                      await files.foto.arrayBuffer(),
                    ),
                  ),
                ).join(".")
              : "");
          if (last.current.content !== content)
            last.current = { content, key: crypto.randomUUID() };
          const payload = JSON.stringify({ ...cmd, req: last.current.key });
          let body: FormData | string = payload;
          if (files) {
            body = new FormData();
            body.set("comando", payload);
            body.set("foto", files.foto);
            body.set("miniatura", files.miniatura);
          }
          const res = await fetch("/api/ordens", {
            method: "POST",
            body,
            headers: files ? {} : { "Content-Type": "application/json" },
          });
          const result = await res.json();
          if (!res.ok) throw new Error(result.erro || "Pedido recusado.");
          setMessage("Registro confirmado.");
          if (action === "criar")
            router.push(servicePath + "?ordem=" + result.id);
          router.refresh();
        } catch (err) {
          setMessage(
            err instanceof TypeError
              ? "Conexão interrompida. Confira a linha do tempo antes de repetir."
              : err instanceof Error
                ? err.message
                : "Não foi possível confirmar o pedido.",
          );
        } finally {
          busy.current = false;
          setPending(false);
        }
      }}
    >
      {children}
      <div>
        <button className="primary" disabled={pending || disabled}>
          {pending ? "Registrando…" : label}
        </button>
      </div>
      {message && <p role="status">{message}</p>}
    </form>
  );
}
export function Field({
  name,
  label,
  type = "text",
  required = true,
  defaultValue,
  maxLength = 500,
}: {
  name: string;
  label: string;
  type?: string;
  required?: boolean;
  defaultValue?: string | number;
  maxLength?: number;
}) {
  return (
    <label>
      {label}
      <input
        name={name}
        type={type}
        required={required}
        defaultValue={defaultValue}
        maxLength={maxLength}
        min={type === "number" ? 0 : undefined}
        step={type === "number" ? "any" : undefined}
      />
    </label>
  );
}
export function Choice({
  name,
  label,
  options,
}: {
  name: string;
  label: string;
  options: { id: string; nome: string }[];
}) {
  return (
    <label>
      {label}
      <select name={name} required defaultValue="">
        <option value="" disabled>
          Selecione
        </option>
        {options.map((o) => (
          <option value={o.id} key={o.id}>
            {o.nome}
          </option>
        ))}
      </select>
    </label>
  );
}
