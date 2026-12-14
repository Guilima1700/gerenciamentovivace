"use client";
/* eslint-disable @next/next/no-img-element -- A evidência privada exige o cookie da sessão em cada leitura. */
import { useState } from "react";
import { dateTime, type Photo, type ServiceItem } from "@/lib/service";
export function Gallery({
  photos,
  items,
}: {
  photos: Photo[];
  items: ServiceItem[];
}) {
  const [zoom, setZoom] = useState<Photo | null>(null);
  return (
    <section className="card">
      <h2>Evidências por peça</h2>
      {items.map((item) => (
        <div key={item.id}>
          <h3>
            {item.ordinal} · {item.description}
          </h3>
          <p>
            {item.material} · {item.initial_weight ?? "—"} g · {item.condition}{" "}
            · {item.damage}
          </p>
          {item.final_condition && (
            <p>
              Na retirada · {item.final_condition} · {item.final_weight ?? "—"}{" "}
              g
            </p>
          )}
          <div className="os-compare">
            {["recebimento", "devolucao"].map((phase) => {
              const group = photos.filter(
                (p) =>
                  p.peca === item.id &&
                  p.fase === phase &&
                  p.variante === "foto",
              );
              return (
                <div key={phase}>
                  <h4>{phase === "recebimento" ? "Entrada" : "Devolução"}</h4>
                  {!group.length && <small>Sem fotografia registrada.</small>}
                  {group.map((p) => {
                    const thumb = photos.find(
                      (t) => t.grupo === p.grupo && t.variante === "miniatura",
                    );
                    return (
                      <figure key={p.id}>
                        {p.expurgo ? (
                          <p>Expurgada em {dateTime(p.expurgo)}</p>
                        ) : (
                          <button
                            className="os-photo"
                            aria-label={"Ampliar fotografia de " + phase}
                            onClick={() => setZoom(p)}
                          >
                            <img
                              src={"/api/evidencias/" + (thumb?.id || p.id)}
                              alt={"Peça " + item.ordinal + " no " + phase}
                              loading="lazy"
                            />
                          </button>
                        )}
                        <figcaption>
                          {p.autor} · {dateTime(p.instante)}
                        </figcaption>
                      </figure>
                    );
                  })}
                </div>
              );
            })}
          </div>
        </div>
      ))}
      {zoom && (
        <dialog
          ref={(el) => {
            if (el && !el.open) el.showModal();
          }}
          onCancel={() => setZoom(null)}
          className="os-dialog"
        >
          <button className="secondary" autoFocus onClick={() => setZoom(null)}>
            Fechar ampliação
          </button>
          <img src={"/api/evidencias/" + zoom.id} alt="Evidência ampliada" />
          <p>
            {zoom.autor} · {dateTime(zoom.instante)}
          </p>
          <small>SHA-256 · {zoom.hash}</small>
        </dialog>
      )}
    </section>
  );
}
