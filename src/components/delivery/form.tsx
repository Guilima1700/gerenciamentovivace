"use client";
import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { deliveryAction } from "@/app/painel/delivery-actions";

async function photo(file: File) {
  if (!file.size || file.size > 24 * 1024 * 1024)
    throw new Error("Selecione uma foto de até 24 MiB.");
  const bitmap = await createImageBitmap(file);
  try {
    const canvas = document.createElement("canvas");
    let size = Math.min(1, 2400 / Math.max(bitmap.width, bitmap.height));
    for (let n = 0; n < 5; n++, size *= 0.78) {
      canvas.width = Math.max(1, Math.round(bitmap.width * size));
      canvas.height = Math.max(1, Math.round(bitmap.height * size));
      const ctx = canvas.getContext("2d");
      if (!ctx) break;
      ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      const blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob(resolve, "image/jpeg", 0.9),
      );
      if (blob && blob.size <= 700000) return blob;
    }
    throw new Error("A fotografia excede o limite mesmo após compressão.");
  } finally {
    bitmap.close();
  }
}
export function DeliveryForm({
  action,
  label,
  id,
  version,
  position,
  children,
}: {
  action: string;
  label: string;
  id?: string;
  version?: number;
  position?: boolean;
  children?: React.ReactNode;
}) {
  const router = useRouter(),
    key = useRef(""),
    busy = useRef(false);
  const [pending, setPending] = useState(false),
    [msg, setMsg] = useState("");
  const [coords, setCoords] = useState<GeolocationCoordinates | null>(null);
  return (
    <form
      className="form-stack"
      onChange={() => {
        key.current = "";
      }}
      onSubmit={async (e) => {
        e.preventDefault();
        if (busy.current) return;
        const f = new FormData(e.currentTarget);
        busy.current = true;
        setPending(true);
        setMsg("");
        try {
          if (!key.current) key.current = crypto.randomUUID();
          f.set("req", key.current);
          f.set("action", action);
          if (id) f.set("oid", id);
          if (version !== undefined) f.set("expected", String(version));
          if (coords) {
            f.set("latitude", String(coords.latitude));
            f.set("longitude", String(coords.longitude));
          }
          if (f.has("previsao"))
            f.set(
              "previsao",
              new Date(String(f.get("previsao"))).toISOString(),
            );
          if (action === "foto") {
            const raw = f.get("foto");
            if (!(raw instanceof File))
              throw new Error("Selecione uma fotografia.");
            f.set("foto", await photo(raw), "evidencia.jpg");
          }
          const r = await deliveryAction(f);
          if (r.error) throw new Error(r.error);
          setMsg("Registro confirmado.");
          key.current = "";
          if (action === "solicitar")
            router.push("/painel/entregas?id=" + r.id);
          router.refresh();
        } catch (err) {
          setMsg(
            err instanceof Error
              ? err.message
              : "Operação sem confirmação. Consulte o histórico.",
          );
        } finally {
          setPending(false);
          busy.current = false;
        }
      }}
    >
      {children}
      {position && (
        <button
          type="button"
          className="secondary"
          onClick={() => {
            if (!navigator.geolocation) {
              setMsg("Localização indisponível neste dispositivo.");
              return;
            }
            navigator.geolocation.getCurrentPosition(
              (p) => {
                setCoords(p.coords);
                key.current = "";
                setMsg("Localização anexada a este registro.");
              },
              () => setMsg("Localização indisponível. Você pode continuar."),
              { maximumAge: 0, timeout: 8000 },
            );
          }}
        >
          Anexar localização atual (opcional)
        </button>
      )}
      <div>
        <button className="primary" disabled={pending}>
          {pending ? "Registrando…" : label}
        </button>
      </div>
      {msg && <p role="status">{msg}</p>}
    </form>
  );
}
export function PrintReceipt() {
  return (
    <button className="secondary" onClick={() => window.print()}>
      Imprimir comprovante
    </button>
  );
}
