"use client";
import { useActionState, useEffect, useRef, useState } from "react";
import { stockAction } from "@/app/painel/stock-actions";
import { Notice, Submit } from "./forms";
import type { IScannerControls } from "@zxing/browser";
export function Command({
  op,
  label,
  children,
}: {
  op: string;
  label: string;
  children?: React.ReactNode;
}) {
  const [state, submit, pending] = useActionState(stockAction, {});
  const request = useRef("");
  const previousPayload = useRef("");
  return (
    <form
      className="form-stack"
      action={(form) => {
        const payload = JSON.stringify(
          Array.from(form.entries(), ([key, value]) => [
            key,
            typeof value === "string"
              ? value
              : [value.name, value.size, value.lastModified],
          ]),
        );
        if (!request.current || payload !== previousPayload.current)
          request.current = crypto.randomUUID();
        previousPayload.current = payload;
        form.set("req", request.current);
        submit(form);
      }}
      onChange={() => {
        request.current = "";
      }}
    >
      <input type="hidden" name="op" value={op} />
      {children}
      <Notice state={state} />
      <Submit pending={pending} label={label} />
    </form>
  );
}
export function Scan() {
  const input = useRef<HTMLInputElement>(null),
    video = useRef<HTMLVideoElement>(null),
    controls = useRef<IScannerControls | null>(null),
    generation = useRef(0);
  const [active, setActive] = useState(false),
    [error, setError] = useState("");
  function stop() {
    generation.current++;
    controls.current?.stop();
    controls.current = null;
    setActive(false);
  }
  useEffect(
    () => () => {
      generation.current++;
      controls.current?.stop();
    },
    [],
  );
  async function start() {
    const epoch = ++generation.current;
    setError("");
    setActive(true);
    try {
      const { BrowserMultiFormatReader } = await import("@zxing/browser");
      const reader = new BrowserMultiFormatReader();
      const session = await reader.decodeFromVideoDevice(
        undefined,
        video.current!,
        (result, _, stream) => {
          if (!result || epoch !== generation.current) return;
          if (input.current) {
            input.current.value = result.getText();
            input.current.dispatchEvent(new Event("input", { bubbles: true }));
          }
          stream.stop();
          stop();
        },
      );
      if (epoch !== generation.current) session.stop();
      else controls.current = session;
    } catch {
      stop();
      setError(
        "Câmera indisponível. Verifique a permissão ou use o leitor físico.",
      );
    }
  }
  return (
    <>
      <label>
        Código da etiqueta
        <input name="codigo" ref={input} required autoComplete="off" />
      </label>
      <button
        type="button"
        className="secondary"
        onClick={active ? stop : start}
      >
        {active ? "Fechar câmera" : "Ler pela câmera"}
      </button>
      <video ref={video} hidden={!active} muted playsInline />
      {error && <p role="alert">{error}</p>}
    </>
  );
}
export function Print() {
  return (
    <button className="secondary" onClick={() => window.print()}>
      Imprimir etiqueta
    </button>
  );
}
