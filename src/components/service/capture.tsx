"use client";
/* eslint-disable @next/next/no-img-element -- A prévia usa um URL de objeto criado no navegador. */
import { useEffect, useRef, useState } from "react";
import { Command, Choice } from "./command";
import type { ServiceItem, ServiceOrder } from "@/lib/service";
function encode(canvas: HTMLCanvasElement, type: string, quality: number) {
  return new Promise<Blob>((resolve, reject) =>
    canvas.toBlob(
      (blob) =>
        blob
          ? resolve(blob)
          : reject(new Error("Não foi possível preparar a imagem.")),
      type,
      quality,
    ),
  );
}
async function prepareImage(source: Blob) {
  if (source.size > 24 * 1024 * 1024)
    throw new Error("Selecione uma imagem de até 24 MB.");
  const bitmap = await createImageBitmap(source).catch(() => {
    throw new Error("Arquivo não reconhecido como imagem.");
  });
  try {
    const render = async (limit: number, maxBytes: number) => {
      const scale = Math.min(1, limit / Math.max(bitmap.width, bitmap.height)),
        canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(bitmap.width * scale));
      canvas.height = Math.max(1, Math.round(bitmap.height * scale));
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("Conversão de imagem indisponível.");
      ctx.fillStyle = "white";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      for (const quality of [0.95, 0.9, 0.85]) {
        let image = await encode(canvas, "image/webp", quality);
        if (image.type !== "image/webp")
          image = await encode(canvas, "image/jpeg", quality);
        if (image.size <= maxBytes) return image;
      }
      throw new Error(
        "A imagem excede o limite. Faça uma foto de detalhe mais próxima.",
      );
    };
    return {
      foto: await render(4096, 4194304),
      miniatura: await render(320, 131072),
    };
  } finally {
    bitmap.close();
  }
}
export function Capture({
  order,
  items,
  phase,
}: {
  order: ServiceOrder;
  items: ServiceItem[];
  phase: string;
}) {
  const video = useRef<HTMLVideoElement>(null),
    stream = useRef<MediaStream | null>(null),
    alive = useRef(true),
    [active, show] = useState(false),
    [shot, setShot] = useState<Blob | null>(null),
    [hint, setHint] = useState("");
  const preview = useRef(""),
    [src, setSrc] = useState("");
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      stream.current?.getTracks().forEach((t) => t.stop());
      if (preview.current) URL.revokeObjectURL(preview.current);
    };
  }, []);
  function select(b: Blob | null) {
    if (preview.current) URL.revokeObjectURL(preview.current);
    preview.current = b ? URL.createObjectURL(b) : "";
    setSrc(preview.current);
    setShot(b);
  }
  function stop() {
    stream.current?.getTracks().forEach((t) => t.stop());
    stream.current = null;
    show(false);
  }
  async function open() {
    try {
      stop();
      const s = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: "environment" }, width: { ideal: 4096 } },
        audio: false,
      });
      if (!alive.current) {
        s.getTracks().forEach((t) => t.stop());
        return;
      }
      stream.current = s;
      show(true);
      if (video.current) {
        video.current.srcObject = s;
        await video.current.play();
      }
      setHint("");
    } catch {
      stop();
      setHint(
        "Câmera indisponível. Verifique a permissão ou selecione um arquivo.",
      );
    }
  }
  async function snap() {
    const v = video.current;
    if (!v?.videoWidth) return;
    const c = document.createElement("canvas");
    c.width = v.videoWidth;
    c.height = v.videoHeight;
    c.getContext("2d")?.drawImage(v, 0, 0);
    select(await encode(c, "image/jpeg", 0.98));
    stop();
  }
  return (
    <section className="card">
      <h2>
        {phase === "recebimento"
          ? "Fotografias de entrada"
          : "Fotografias de devolução"}
      </h2>
      <Command
        action="foto"
        order={order}
        label="Registrar fotografia"
        disabled={!shot}
        prepare={async (f) => {
          if (!shot) throw new Error("Selecione uma fotografia.");
          return {
            d: { item: f.get("item"), fase: phase },
            files: await prepareImage(shot),
          };
        }}
      >
        <Choice
          name="item"
          label="Peça fotografada"
          options={items.map((i) => ({
            id: i.id,
            nome: i.ordinal + " · " + i.description,
          }))}
        />
        <label>
          Selecionar imagem
          <input
            type="file"
            accept="image/*"
            onChange={(e) => select(e.currentTarget.files?.[0] ?? null)}
          />
        </label>
        <div className="os-tools">
          <button
            type="button"
            className="secondary"
            onClick={open}
            disabled={active}
          >
            Abrir câmera
          </button>
          {active && (
            <>
              <button type="button" onClick={snap}>
                Fotografar
              </button>
              <button type="button" className="secondary" onClick={stop}>
                Fechar câmera
              </button>
            </>
          )}
        </div>
        <video
          ref={video}
          hidden={!active}
          muted
          playsInline
          className="os-camera"
        />
        {hint && <p role="status">{hint}</p>}
        {src && (
          <img
            src={src}
            className="os-preview"
            alt="Prévia da fotografia selecionada"
          />
        )}
      </Command>
    </section>
  );
}
