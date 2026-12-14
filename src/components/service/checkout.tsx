"use client";
import { useRef } from "react";
import { Command, Field, values } from "./command";
import type { ServiceOrder, ServiceItem } from "@/lib/service";
export function Checkout({
  order,
  items,
}: {
  order: ServiceOrder;
  items: ServiceItem[];
}) {
  const canvas = useRef<HTMLCanvasElement>(null),
    points = useRef<number[][]>([]),
    down = useRef(false);
  function draw(e: React.PointerEvent<HTMLCanvasElement>, start: boolean) {
    if (!start && !down.current) return;
    const c = e.currentTarget,
      r = c.getBoundingClientRect(),
      x = Math.max(
        0,
        Math.min(1000, Math.round(((e.clientX - r.left) * 1000) / r.width)),
      ),
      y = Math.max(
        0,
        Math.min(400, Math.round(((e.clientY - r.top) * 400) / r.height)),
      );
    if (points.current.length >= 2500) return;
    const ctx = c.getContext("2d");
    if (!ctx) return;
    if (start) {
      down.current = true;
      c.setPointerCapture(e.pointerId);
      ctx.beginPath();
      ctx.moveTo(x, y);
    } else {
      ctx.lineWidth = 3;
      ctx.lineTo(x, y);
      ctx.stroke();
    }
    points.current.push([x, y, start ? 1 : 0]);
  }
  return (
    <section className="card">
      <h2>Retirada da ordem</h2>
      <Command
        action="retirar"
        order={order}
        label="Confirmar retirada e emitir comprovante"
        prepare={(f) => {
          const d = values(f);
          return {
            d: {
              recebedor: d.recebedor,
              identificacao: d.identificacao,
              pago: d.pago === "on",
              aceite: d.aceite === "on",
              assinatura: points.current,
              finais: Object.fromEntries(
                items.map((i) => [
                  i.id,
                  { estado: d["estado-" + i.id], peso: d["peso-" + i.id] },
                ]),
              ),
            },
          };
        }}
      >
        {items.map((i) => (
          <fieldset key={i.id}>
            <legend>
              {i.ordinal} · {i.description}
            </legend>
            <div className="os-fields">
              <Field name={"estado-" + i.id} label="Estado final da peça" />
              <Field
                name={"peso-" + i.id}
                label="Peso final (g)"
                type="number"
                required={i.initial_weight !== null && !order.exception_note}
              />
            </div>
          </fieldset>
        ))}
        <div className="os-fields">
          <Field name="recebedor" label="Nome de quem recebe" />
          <Field
            name="identificacao"
            label="Identificação conferida na retirada"
          />
        </div>
        {order.delegate_name && (
          <p>Terceiro autorizado no recebimento: {order.delegate_name}.</p>
        )}
        <label>
          <input type="checkbox" name="pago" /> Pagamento conferido
        </label>
        <p>Assinatura de quem recebe</p>
        <canvas
          className="os-signature"
          aria-label="Área de assinatura do recebedor"
          ref={canvas}
          width={1000}
          height={400}
          onPointerDown={(e) => draw(e, true)}
          onPointerMove={(e) => draw(e, false)}
          onPointerUp={() => {
            down.current = false;
          }}
          onPointerCancel={() => {
            down.current = false;
          }}
        />
        <div>
          <button
            type="button"
            className="secondary"
            onClick={() => {
              points.current = [];
              canvas.current?.getContext("2d")?.clearRect(0, 0, 1000, 400);
            }}
          >
            Limpar assinatura
          </button>
        </div>
        <label>
          <input type="checkbox" name="aceite" required /> Confirmo o
          recebimento das peças descritas neste comprovante.
        </label>
      </Command>
    </section>
  );
}
